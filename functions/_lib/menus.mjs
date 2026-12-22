import { generateId } from './crypto.mjs';
import { MacroEngine, SYSTEM_TEMPLATE } from './template.mjs';
import { loadPersonalWorkspace } from './workspace.mjs';

export const VALID_MENU_TONES = Object.freeze(['emerald', 'sky', 'amber', 'orange', 'rose', 'purple', 'neutral']);
const MENU_TONE_SET = new Set(VALID_MENU_TONES);

export const VALID_MEAL_IMG_KEYS = Object.freeze(Object.keys(SYSTEM_TEMPLATE.media?.mealImages || {}));
const MEAL_IMG_KEY_SET = new Set(VALID_MEAL_IMG_KEYS);

const WEEK_DAY_IDS = SYSTEM_TEMPLATE.days.map((d) => d.id);
const WEEK_DAY_SET = new Set(WEEK_DAY_IDS);
const ALLOWED_IMG_RE = /^(\.\.?\/)?assets\/images\/[a-zA-Z0-9_/-]+\.webp$/;

function normalizeHeroImg(rawImg) {
  if (rawImg === undefined || rawImg === null || rawImg === '') return '';
  if (typeof rawImg !== 'string') return null;
  const trimmed = rawImg.trim();
  if (!trimmed) return '';
  if (!ALLOWED_IMG_RE.test(trimmed)) return null;
  return trimmed.replace(/^\.\.\//, './');
}

function safeJsonParse(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function chunkedInsertStatements(db, table, columns, rows) {
  if (!rows.length) return [];
  const maxRowsPerStmt = Math.max(1, Math.floor(90 / columns.length));
  const rowPlaceholder = `(${columns.map(() => '?').join(', ')})`;
  const colList = columns.join(', ');
  const statements = [];

  for (let i = 0; i < rows.length; i += maxRowsPerStmt) {
    const slice = rows.slice(i, i + maxRowsPerStmt);
    const placeholders = slice.map(() => rowPlaceholder).join(', ');
    const bindings = [];
    for (const row of slice) {
      for (const val of row) {
        bindings.push(val === undefined ? null : val);
      }
    }
    statements.push(
      db.prepare(`INSERT INTO ${table} (${colList}) VALUES ${placeholders}`).bind(...bindings)
    );
  }
  return statements;
}

async function readWorkspaceStateObject(db, workspaceId) {
  const row = await db
    .prepare('SELECT state_json FROM workspaces WHERE id = ?')
    .bind(workspaceId)
    .first();
  if (!row) return {};
  const parsed = safeJsonParse(row.state_json, {});
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
}

export function formatEntryDisplayName(food, qty) {
  const unitSpacer = food.baseUnit === 'g' || food.baseUnit === 'ml' ? '' : ' ';
  return `${food.name} (${qty}${unitSpacer}${food.baseUnit})`;
}

export function validateMenuPlanPayload(raw, { existing = null, partial = false } = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const merged = partial && existing ? { ...existing, ...src } : src;
  const fieldErrors = {};

  const name = typeof merged.name === 'string' ? merged.name.trim() : '';
  if (!name || name.length > 40) {
    fieldErrors.name = 'Tên ngắn thực đơn phải từ 1 đến 40 ký tự.';
  }

  const rawFull = typeof merged.fullName === 'string' ? merged.fullName.trim() : '';
  const fullName = rawFull || name;
  if (!fullName || fullName.length > 80) {
    fieldErrors.fullName = 'Tên đầy đủ thực đơn phải từ 1 đến 80 ký tự.';
  }

  const subtitle = typeof merged.subtitle === 'string' ? merged.subtitle.trim().slice(0, 160) : '';
  const tone = merged.tone === undefined || merged.tone === '' ? 'emerald' : String(merged.tone).trim();
  if (!MENU_TONE_SET.has(tone)) {
    fieldErrors.tone = `Màu hiển thị không hợp lệ (${VALID_MENU_TONES.join(', ')}).`;
  }

  const heroImg = normalizeHeroImg(merged.heroImg);
  if (heroImg === null) {
    fieldErrors.heroImg = 'Ảnh bìa thực đơn phải chọn từ thư viện có sẵn hoặc để trống.';
  }

  let highlights = [];
  if (Array.isArray(merged.highlights)) {
    highlights = merged.highlights
      .map((h) => (typeof h === 'string' ? h.trim() : ''))
      .filter(Boolean)
      .slice(0, 6)
      .map((h) => h.slice(0, 40));
  }

  const keys = Object.keys(fieldErrors);
  if (keys.length > 0) {
    return { ok: false, error: fieldErrors[keys[0]], fieldErrors };
  }
  return { ok: true, value: { name, fullName, subtitle, tone, heroImg, highlights } };
}

export function validateMealPayload(raw, { existing = null, partial = false } = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const merged = partial && existing ? { ...existing, ...src } : src;
  const fieldErrors = {};

  const dayId = typeof merged.dayId === 'string' ? merged.dayId.trim() : '';
  if (!WEEK_DAY_SET.has(dayId)) {
    fieldErrors.dayId = 'Ngày áp dụng không hợp lệ.';
  }

  const type = typeof merged.type === 'string' ? merged.type.trim() : '';
  if (!type || type.length > 24) {
    fieldErrors.type = 'Loại bữa (vd: Sáng, Trưa, Tối) phải từ 1 đến 24 ký tự.';
  }

  const title = typeof merged.title === 'string' ? merged.title.trim() : '';
  if (!title || title.length > 100) {
    fieldErrors.title = 'Tên bữa ăn phải từ 1 đến 100 ký tự.';
  }

  const method = typeof merged.method === 'string' ? merged.method.trim().slice(0, 80) : '';
  const rawImgKey = merged.imgKey === undefined || merged.imgKey === null ? '' : String(merged.imgKey).trim();
  if (rawImgKey && !MEAL_IMG_KEY_SET.has(rawImgKey)) {
    fieldErrors.imgKey = 'Ảnh minh họa bữa ăn không hợp lệ.';
  }

  const keys = Object.keys(fieldErrors);
  if (keys.length > 0) {
    return { ok: false, error: fieldErrors[keys[0]], fieldErrors };
  }
  return { ok: true, value: { dayId, type, title, method, imgKey: rawImgKey } };
}

export function validateMealEntryPayload(raw, { existing = null, partial = false } = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const merged = partial && existing ? { ...existing, ...src } : src;
  const fieldErrors = {};

  const foodId = typeof merged.foodId === 'string' ? merged.foodId.trim() : '';
  if (!foodId) {
    fieldErrors.foodId = 'Vui lòng chọn thực phẩm.';
  }

  const qty = Number(merged.qty);
  if (!Number.isFinite(qty) || qty <= 0) {
    fieldErrors.qty = 'Khối lượng / số lượng phải lớn hơn 0.';
  }

  const explicitName = typeof src.name === 'string' ? src.name.trim().slice(0, 120) : null;

  const keys = Object.keys(fieldErrors);
  if (keys.length > 0) {
    return { ok: false, error: fieldErrors[keys[0]], fieldErrors };
  }
  return { ok: true, value: { foodId, qty: +qty.toFixed(2), explicitName } };
}

export async function listWorkspaceMenuPlans(db, workspaceId) {
  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return workspace ? workspace.data.menuPlans : [];
}

export async function createWorkspaceMenuPlan(db, workspaceId, payload) {
  const checked = validateMenuPlanPayload(payload, { partial: false });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const v = checked.value;
  const planId = generateId('plan');
  const maxRow = await db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM workspace_menu_plans WHERE workspace_id = ?')
    .bind(workspaceId)
    .first();
  const sortOrder = Number(maxRow?.max_order || 0) + 1;
  const daysMeta = SYSTEM_TEMPLATE.days.map((d) => ({ id: d.id, short: d.short, label: d.label, tag: '' }));
  const updatedAt = new Date().toISOString();

  await db.batch([
    db
      .prepare(
        `INSERT INTO workspace_menu_plans (
           workspace_id, id, source_template_id, name, full_name, subtitle,
           tone, hero_img, highlights_json, days_meta_json, sort_order
         ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        workspaceId,
        planId,
        v.name,
        v.fullName,
        v.subtitle,
        v.tone,
        v.heroImg,
        JSON.stringify(v.highlights),
        JSON.stringify(daysMeta),
        sortOrder
      ),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const menuPlan = workspace.data.menuPlans.find((m) => m.id === planId);
  return { ok: true, menuPlan, workspace };
}

export async function duplicateWorkspaceMenuPlan(db, workspaceId, sourcePlanId, payload = {}) {
  const sourceRow = await db
    .prepare('SELECT id, name, full_name, subtitle, tone, hero_img, highlights_json, days_meta_json FROM workspace_menu_plans WHERE workspace_id = ? AND id = ?')
    .bind(workspaceId, sourcePlanId)
    .first();
  if (!sourceRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn cần nhân bản.' };
  }

  const newPlanId = generateId('plan');
  const maxRow = await db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM workspace_menu_plans WHERE workspace_id = ?')
    .bind(workspaceId)
    .first();
  const sortOrder = Number(maxRow?.max_order || 0) + 1;

  const nextName = typeof payload.name === 'string' && payload.name.trim()
    ? payload.name.trim().slice(0, 40)
    : `${sourceRow.name} (bản sao)`.slice(0, 40);
  const nextFullName = typeof payload.fullName === 'string' && payload.fullName.trim()
    ? payload.fullName.trim().slice(0, 80)
    : `${sourceRow.full_name} (bản sao)`.slice(0, 80);

  const [mealsRes, entriesRes, prepRes] = await Promise.all([
    db.prepare('SELECT id, day_id, meal_type, title, method, img_key, sort_order FROM workspace_meals WHERE workspace_id = ? AND menu_plan_id = ? ORDER BY day_id ASC, sort_order ASC, id ASC')
      .bind(workspaceId, sourcePlanId)
      .all(),
    db.prepare(
      `SELECT me.id, me.meal_id, me.food_id, me.qty, me.display_name, me.sort_order
       FROM workspace_meal_entries me
       INNER JOIN workspace_meals m ON m.workspace_id = me.workspace_id AND m.id = me.meal_id
       WHERE me.workspace_id = ? AND m.menu_plan_id = ?
       ORDER BY me.meal_id ASC, me.sort_order ASC, me.id ASC`
    )
      .bind(workspaceId, sourcePlanId)
      .all(),
    db.prepare('SELECT id, time_window, title, bullets_json, tip, sort_order FROM workspace_prep_steps WHERE workspace_id = ? AND menu_plan_id = ? ORDER BY sort_order ASC, id ASC')
      .bind(workspaceId, sourcePlanId)
      .all()
  ]);

  const mealIdMap = new Map();
  const newMealRows = (mealsRes.results || []).map((m, idx) => {
    const newMealId = generateId(`meal_${idx}`);
    mealIdMap.set(m.id, newMealId);
    return [workspaceId, newMealId, newPlanId, m.day_id, m.meal_type, m.title, m.method || '', m.img_key || '', m.sort_order];
  });

  const newEntryRows = [];
  (entriesRes.results || []).forEach((e, idx) => {
    const mappedMealId = mealIdMap.get(e.meal_id);
    if (!mappedMealId) return;
    newEntryRows.push([workspaceId, generateId(`ent_${idx}`), mappedMealId, e.food_id, e.qty, e.display_name, e.sort_order]);
  });

  const newPrepRows = (prepRes.results || []).map((p, idx) => (
    [workspaceId, `${newPlanId}__prep_${idx + 1}`, newPlanId, p.time_window, p.title, p.bullets_json || '[]', p.tip || '', p.sort_order]
  ));

  const updatedAt = new Date().toISOString();
  const statements = [
    db
      .prepare(
        `INSERT INTO workspace_menu_plans (
           workspace_id, id, source_template_id, name, full_name, subtitle,
           tone, hero_img, highlights_json, days_meta_json, sort_order
         ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        workspaceId,
        newPlanId,
        nextName,
        nextFullName,
        sourceRow.subtitle || '',
        sourceRow.tone || 'emerald',
        sourceRow.hero_img || '',
        sourceRow.highlights_json || '[]',
        sourceRow.days_meta_json || '[]',
        sortOrder
      ),
    ...chunkedInsertStatements(
      db,
      'workspace_meals',
      ['workspace_id', 'id', 'menu_plan_id', 'day_id', 'meal_type', 'title', 'method', 'img_key', 'sort_order'],
      newMealRows
    ),
    ...chunkedInsertStatements(
      db,
      'workspace_meal_entries',
      ['workspace_id', 'id', 'meal_id', 'food_id', 'qty', 'display_name', 'sort_order'],
      newEntryRows
    ),
    ...chunkedInsertStatements(
      db,
      'workspace_prep_steps',
      ['workspace_id', 'id', 'menu_plan_id', 'time_window', 'title', 'bullets_json', 'tip', 'sort_order'],
      newPrepRows
    ),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ];

  await db.batch(statements);
  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const menuPlan = workspace.data.menuPlans.find((m) => m.id === newPlanId);
  return { ok: true, menuPlan, workspace };
}

export async function updateWorkspaceMenuPlan(db, workspaceId, planId, payload, { partial = false } = {}) {
  const existingRow = await db
    .prepare('SELECT id, name, full_name, subtitle, tone, hero_img, highlights_json FROM workspace_menu_plans WHERE workspace_id = ? AND id = ?')
    .bind(workspaceId, planId)
    .first();
  if (!existingRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn trong Personal Workspace.' };
  }

  const existing = {
    name: existingRow.name,
    fullName: existingRow.full_name,
    subtitle: existingRow.subtitle || '',
    tone: existingRow.tone || 'emerald',
    heroImg: existingRow.hero_img || '',
    highlights: safeJsonParse(existingRow.highlights_json, [])
  };

  const checked = validateMenuPlanPayload(payload, { existing, partial });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const v = checked.value;
  const updatedAt = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `UPDATE workspace_menu_plans
         SET name = ?, full_name = ?, subtitle = ?, tone = ?, hero_img = ?, highlights_json = ?
         WHERE workspace_id = ? AND id = ?`
      )
      .bind(v.name, v.fullName, v.subtitle, v.tone, v.heroImg, JSON.stringify(v.highlights), workspaceId, planId),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const menuPlan = workspace.data.menuPlans.find((m) => m.id === planId);
  return { ok: true, menuPlan, workspace };
}

export async function deleteWorkspaceMenuPlan(db, workspaceId, planId) {
  const listRes = await db
    .prepare('SELECT id FROM workspace_menu_plans WHERE workspace_id = ? ORDER BY sort_order ASC, id ASC')
    .bind(workspaceId)
    .all();
  const ids = (listRes.results || []).map((r) => r.id);
  if (!ids.includes(planId)) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn trong Personal Workspace.' };
  }
  if (ids.length <= 1) {
    return {
      ok: false,
      status: 409,
      code: 'LAST_MENU_PLAN_BLOCKED',
      error: 'Không thể xóa bộ thực đơn cuối cùng. Personal Workspace cần ít nhất một bộ thực đơn.'
    };
  }

  const oldDefaultId = ids[0];
  const remaining = ids.filter((id) => id !== planId);
  const newDefaultId = remaining[0];
  const updatedAt = new Date().toISOString();
  const state = await readWorkspaceStateObject(db, workspaceId);
  if (state.activeMenuId === planId) {
    state.activeMenuId = newDefaultId;
  }
  if (state.lastScaleUndo && state.lastScaleUndo.menuPlanId === planId) {
    state.lastScaleUndo = null;
  }
  if (state.checkedPrep && typeof state.checkedPrep === 'object' && !Array.isArray(state.checkedPrep)) {
    const nextCheckedPrep = {};
    if (planId !== oldDefaultId) {
      const deletedPrefix = `${planId}__`;
      for (const [k, v] of Object.entries(state.checkedPrep)) {
        if (!k.startsWith(deletedPrefix) && v) nextCheckedPrep[k] = true;
      }
    } else {
      const remainingPrefixes = remaining.map((id) => `${id}__`);
      const newDefaultPrefix = `${newDefaultId}__`;
      for (const [k, v] of Object.entries(state.checkedPrep)) {
        if (!v) continue;
        if (k.startsWith(newDefaultPrefix)) {
          nextCheckedPrep[k.slice(newDefaultPrefix.length)] = true;
        } else if (remainingPrefixes.some((pfx) => k.startsWith(pfx))) {
          nextCheckedPrep[k] = true;
        }
      }
    }
    state.checkedPrep = nextCheckedPrep;
  }

  const statements = [
    db.prepare('DELETE FROM workspace_menu_plans WHERE workspace_id = ? AND id = ?').bind(workspaceId, planId),
    ...remaining.map((id, idx) => (
      db.prepare('UPDATE workspace_menu_plans SET sort_order = ? WHERE workspace_id = ? AND id = ?').bind(idx + 1, workspaceId, id)
    )),
    db.prepare('UPDATE workspaces SET state_json = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(state), updatedAt, workspaceId)
  ];

  await db.batch(statements);
  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return { ok: true, deletedId: planId, workspace };
}

export async function createWorkspaceMeal(db, workspaceId, planId, payload) {
  const planExists = await db
    .prepare('SELECT id FROM workspace_menu_plans WHERE workspace_id = ? AND id = ?')
    .bind(workspaceId, planId)
    .first();
  if (!planExists) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
  }

  const checked = validateMealPayload(payload, { partial: false });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const v = checked.value;
  const maxRow = await db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM workspace_meals WHERE workspace_id = ? AND menu_plan_id = ? AND day_id = ?')
    .bind(workspaceId, planId, v.dayId)
    .first();
  const sortOrder = Number(maxRow?.max_order || 0) + 1;
  const mealId = generateId('meal');
  const updatedAt = new Date().toISOString();

  await db.batch([
    db
      .prepare(
        'INSERT INTO workspace_meals (workspace_id, id, menu_plan_id, day_id, meal_type, title, method, img_key, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .bind(workspaceId, mealId, planId, v.dayId, v.type, v.title, v.method, v.imgKey, sortOrder),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const plan = workspace.data.menuPlans.find((m) => m.id === planId);
  const meal = plan?.mealPlan.find((d) => d.id === v.dayId)?.meals.find((m) => m.id === mealId);
  return { ok: true, meal, workspace };
}

export async function updateWorkspaceMeal(db, workspaceId, planId, mealId, payload, { partial = false } = {}) {
  const existingRow = await db
    .prepare('SELECT id, day_id, meal_type, title, method, img_key, sort_order FROM workspace_meals WHERE workspace_id = ? AND menu_plan_id = ? AND id = ?')
    .bind(workspaceId, planId, mealId)
    .first();
  if (!existingRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy bữa ăn trong bộ thực đơn.' };
  }

  const existing = {
    dayId: existingRow.day_id,
    type: existingRow.meal_type,
    title: existingRow.title,
    method: existingRow.method || '',
    imgKey: existingRow.img_key || ''
  };

  const checked = validateMealPayload(payload, { existing, partial });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const v = checked.value;
  let nextSortOrder = existingRow.sort_order;
  if (v.dayId !== existingRow.day_id) {
    const maxRow = await db
      .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM workspace_meals WHERE workspace_id = ? AND menu_plan_id = ? AND day_id = ?')
      .bind(workspaceId, planId, v.dayId)
      .first();
    nextSortOrder = Number(maxRow?.max_order || 0) + 1;
  }

  const updatedAt = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        'UPDATE workspace_meals SET day_id = ?, meal_type = ?, title = ?, method = ?, img_key = ?, sort_order = ? WHERE workspace_id = ? AND menu_plan_id = ? AND id = ?'
      )
      .bind(v.dayId, v.type, v.title, v.method, v.imgKey, nextSortOrder, workspaceId, planId, mealId),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const plan = workspace.data.menuPlans.find((m) => m.id === planId);
  const meal = plan?.mealPlan.find((d) => d.id === v.dayId)?.meals.find((m) => m.id === mealId);
  return { ok: true, meal, workspace };
}

export async function deleteWorkspaceMeal(db, workspaceId, planId, mealId) {
  const existingRow = await db
    .prepare('SELECT id, day_id FROM workspace_meals WHERE workspace_id = ? AND menu_plan_id = ? AND id = ?')
    .bind(workspaceId, planId, mealId)
    .first();
  if (!existingRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy bữa ăn trong bộ thực đơn.' };
  }

  const remainRes = await db
    .prepare('SELECT id FROM workspace_meals WHERE workspace_id = ? AND menu_plan_id = ? AND day_id = ? AND id != ? ORDER BY sort_order ASC, id ASC')
    .bind(workspaceId, planId, existingRow.day_id, mealId)
    .all();
  const updatedAt = new Date().toISOString();
  const statements = [
    db.prepare('DELETE FROM workspace_meals WHERE workspace_id = ? AND menu_plan_id = ? AND id = ?').bind(workspaceId, planId, mealId),
    ...(remainRes.results || []).map((r, idx) => (
      db.prepare('UPDATE workspace_meals SET sort_order = ? WHERE workspace_id = ? AND id = ?').bind(idx + 1, workspaceId, r.id)
    )),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ];
  await db.batch(statements);
  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return { ok: true, deletedId: mealId, workspace };
}

export async function reorderWorkspaceDayMeals(db, workspaceId, planId, dayId, mealIds) {
  if (!WEEK_DAY_SET.has(dayId)) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Ngày không hợp lệ.' };
  }
  if (!Array.isArray(mealIds)) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Danh sách thứ tự bữa ăn không hợp lệ.' };
  }

  const existingRes = await db
    .prepare('SELECT id FROM workspace_meals WHERE workspace_id = ? AND menu_plan_id = ? AND day_id = ? ORDER BY sort_order ASC, id ASC')
    .bind(workspaceId, planId, dayId)
    .all();
  const existingIds = (existingRes.results || []).map((r) => r.id);
  const existingSet = new Set(existingIds);
  const incomingIds = mealIds.map((id) => (typeof id === 'string' ? id.trim() : ''));
  const incomingSet = new Set(incomingIds);

  if (
    incomingIds.length !== existingIds.length ||
    incomingSet.size !== existingIds.length ||
    incomingIds.some((id) => !existingSet.has(id))
  ) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      error: 'Thứ tự bữa ăn phải chứa đầy đủ và không trùng lặp các bữa trong ngày.'
    };
  }

  const updatedAt = new Date().toISOString();
  await db.batch([
    ...incomingIds.map((id, idx) => (
      db.prepare('UPDATE workspace_meals SET sort_order = ? WHERE workspace_id = ? AND menu_plan_id = ? AND id = ?').bind(idx + 1, workspaceId, planId, id)
    )),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return { ok: true, workspace };
}

export async function swapWorkspaceMeals(db, workspaceId, planId, mealIdA, mealIdB) {
  if (!mealIdA || !mealIdB || mealIdA === mealIdB) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Vui lòng chọn hai bữa ăn khác nhau để hoán đổi.' };
  }

  const [a, b] = await Promise.all([
    db.prepare('SELECT id, day_id, sort_order FROM workspace_meals WHERE workspace_id = ? AND menu_plan_id = ? AND id = ?').bind(workspaceId, planId, mealIdA).first(),
    db.prepare('SELECT id, day_id, sort_order FROM workspace_meals WHERE workspace_id = ? AND menu_plan_id = ? AND id = ?').bind(workspaceId, planId, mealIdB).first()
  ]);

  if (!a || !b) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy một hoặc cả hai bữa ăn để hoán đổi.' };
  }

  const updatedAt = new Date().toISOString();
  await db.batch([
    db.prepare('UPDATE workspace_meals SET day_id = ?, sort_order = ? WHERE workspace_id = ? AND id = ?').bind(b.day_id, b.sort_order, workspaceId, a.id),
    db.prepare('UPDATE workspace_meals SET day_id = ?, sort_order = ? WHERE workspace_id = ? AND id = ?').bind(a.day_id, a.sort_order, workspaceId, b.id),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return { ok: true, workspace };
}

export async function createWorkspaceMealEntry(db, workspaceId, planId, mealId, payload) {
  const mealRow = await db
    .prepare('SELECT id, day_id FROM workspace_meals WHERE workspace_id = ? AND menu_plan_id = ? AND id = ?')
    .bind(workspaceId, planId, mealId)
    .first();
  if (!mealRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy bữa ăn.' };
  }

  const checked = validateMealEntryPayload(payload, { partial: false });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const foodRow = await db
    .prepare('SELECT id, name, base_qty, base_unit, kcal, p, c, f, is_archived FROM workspace_food_items WHERE workspace_id = ? AND id = ?')
    .bind(workspaceId, checked.value.foodId)
    .first();
  if (!foodRow || foodRow.is_archived) {
    return { ok: false, status: 400, code: 'INVALID_FOOD', error: 'Thực phẩm không tồn tại hoặc đã được lưu trữ.' };
  }

  const food = {
    id: foodRow.id,
    name: foodRow.name,
    baseQty: foodRow.base_qty,
    baseUnit: foodRow.base_unit
  };
  const displayName = checked.value.explicitName || formatEntryDisplayName(food, checked.value.qty);
  const maxRow = await db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM workspace_meal_entries WHERE workspace_id = ? AND meal_id = ?')
    .bind(workspaceId, mealId)
    .first();
  const sortOrder = Number(maxRow?.max_order || 0) + 1;
  const entryId = generateId('ent');
  const updatedAt = new Date().toISOString();

  await db.batch([
    db
      .prepare('INSERT INTO workspace_meal_entries (workspace_id, id, meal_id, food_id, qty, display_name, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(workspaceId, entryId, mealId, food.id, checked.value.qty, displayName, sortOrder),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const plan = workspace.data.menuPlans.find((m) => m.id === planId);
  const meal = plan?.mealPlan.find((d) => d.id === mealRow.day_id)?.meals.find((m) => m.id === mealId);
  const entry = meal?.items.find((it) => it.id === entryId);
  return { ok: true, entry, workspace };
}

export async function updateWorkspaceMealEntry(db, workspaceId, planId, mealId, entryId, payload, { partial = false } = {}) {
  const existingRow = await db
    .prepare(
      `SELECT me.id, me.meal_id, me.food_id, me.qty, me.display_name, m.day_id
       FROM workspace_meal_entries me
       INNER JOIN workspace_meals m ON m.workspace_id = me.workspace_id AND m.id = me.meal_id
       WHERE me.workspace_id = ? AND m.menu_plan_id = ? AND me.meal_id = ? AND me.id = ?`
    )
    .bind(workspaceId, planId, mealId, entryId)
    .first();
  if (!existingRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy nguyên liệu trong bữa ăn.' };
  }

  const existing = { foodId: existingRow.food_id, qty: existingRow.qty };
  const checked = validateMealEntryPayload(payload, { existing, partial });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const foodRow = await db
    .prepare('SELECT id, name, base_qty, base_unit, buy_ratio, pack_unit, pack_label, pack_size, is_archived FROM workspace_food_items WHERE workspace_id = ? AND id = ?')
    .bind(workspaceId, checked.value.foodId)
    .first();
  if (!foodRow || (foodRow.is_archived && checked.value.foodId !== existingRow.food_id)) {
    return { ok: false, status: 400, code: 'INVALID_FOOD', error: 'Thực phẩm không tồn tại hoặc đã được lưu trữ.' };
  }

  const food = {
    id: foodRow.id,
    name: foodRow.name,
    baseQty: foodRow.base_qty,
    baseUnit: foodRow.base_unit,
    buyRatio: foodRow.buy_ratio,
    packUnit: foodRow.pack_unit,
    packLabel: foodRow.pack_label,
    packSize: foodRow.pack_size
  };

  let nextDisplayName = existingRow.display_name;
  if (checked.value.explicitName) {
    nextDisplayName = checked.value.explicitName;
  } else if (checked.value.foodId !== existingRow.food_id) {
    nextDisplayName = formatEntryDisplayName(food, checked.value.qty);
  } else if (checked.value.qty !== existingRow.qty) {
    nextDisplayName = MacroEngine.formatScaledItemName(existingRow.display_name, existingRow.qty, checked.value.qty, food);
  }

  const updatedAt = new Date().toISOString();
  await db.batch([
    db
      .prepare('UPDATE workspace_meal_entries SET food_id = ?, qty = ?, display_name = ? WHERE workspace_id = ? AND meal_id = ? AND id = ?')
      .bind(food.id, checked.value.qty, nextDisplayName, workspaceId, mealId, entryId),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const plan = workspace.data.menuPlans.find((m) => m.id === planId);
  const meal = plan?.mealPlan.find((d) => d.id === existingRow.day_id)?.meals.find((m) => m.id === mealId);
  const entry = meal?.items.find((it) => it.id === entryId);
  return { ok: true, entry, workspace };
}

export async function deleteWorkspaceMealEntry(db, workspaceId, planId, mealId, entryId) {
  const existingRow = await db
    .prepare(
      `SELECT me.id
       FROM workspace_meal_entries me
       INNER JOIN workspace_meals m ON m.workspace_id = me.workspace_id AND m.id = me.meal_id
       WHERE me.workspace_id = ? AND m.menu_plan_id = ? AND me.meal_id = ? AND me.id = ?`
    )
    .bind(workspaceId, planId, mealId, entryId)
    .first();
  if (!existingRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy nguyên liệu trong bữa ăn.' };
  }

  const updatedAt = new Date().toISOString();
  await db.batch([
    db.prepare('DELETE FROM workspace_meal_entries WHERE workspace_id = ? AND meal_id = ? AND id = ?').bind(workspaceId, mealId, entryId),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return { ok: true, deletedId: entryId, workspace };
}

export async function scaleWorkspaceMenuPlan(db, workspaceId, planId, payload = {}) {
  const currentWs = await loadPersonalWorkspace(db, workspaceId);
  if (!currentWs) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy Personal Workspace.' };
  }
  const plan = currentWs.data.menuPlans.find((m) => m.id === planId);
  if (!plan) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
  }

  const rawKcal = payload.kcal ?? currentWs.state.customTargets?.kcal ?? currentWs.data.defaultTargets.kcal;
  const rawP = payload.p ?? currentWs.state.customTargets?.p ?? currentWs.data.defaultTargets.p;
  const target = MacroEngine.computeAutoMacroTargets(rawKcal, rawP);
  if (!target.valid) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: target.error };
  }

  const foodMap = Object.fromEntries(currentWs.data.foodItems.map((f) => [f.id, f]));
  const scaled = MacroEngine.scaleMealPlan(plan.mealPlan, target, foodMap);

  const undoEntries = [];
  const updateStatements = [];
  for (let dIdx = 0; dIdx < plan.mealPlan.length; dIdx++) {
    const origDay = plan.mealPlan[dIdx];
    const nextDay = scaled.mealPlan[dIdx];
    for (let mIdx = 0; mIdx < origDay.meals.length; mIdx++) {
      const origMeal = origDay.meals[mIdx];
      const nextMeal = nextDay.meals[mIdx];
      for (let eIdx = 0; eIdx < origMeal.items.length; eIdx++) {
        const origIt = origMeal.items[eIdx];
        const nextIt = nextMeal.items[eIdx];
        if (!origIt.id) continue;
        if (nextIt.qty !== origIt.qty || nextIt.name !== origIt.name) {
          undoEntries.push({ id: origIt.id, qty: origIt.qty, name: origIt.name });
          updateStatements.push(
            db
              .prepare('UPDATE workspace_meal_entries SET qty = ?, display_name = ? WHERE workspace_id = ? AND id = ?')
              .bind(nextIt.qty, nextIt.name, workspaceId, origIt.id)
          );
        }
      }
    }
  }

  const state = await readWorkspaceStateObject(db, workspaceId);
  if (payload.saveTarget !== false) {
    const def = currentWs.data.defaultTargets;
    state.customTargets = (target.kcal === def.kcal && target.p === def.p) ? null : { kcal: target.kcal, p: target.p };
  }
  if (undoEntries.length > 0) {
    state.lastScaleUndo = {
      menuPlanId: planId,
      appliedAt: new Date().toISOString(),
      target: { kcal: target.kcal, p: target.p, c: target.c, f: target.f },
      entries: undoEntries
    };
  }

  const updatedAt = new Date().toISOString();
  await db.batch([
    ...updateStatements,
    db.prepare('UPDATE workspaces SET state_json = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(state), updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return {
    ok: true,
    changedCount: undoEntries.length,
    actualAvg: scaled.actualAvg,
    isConstrained: scaled.isConstrained,
    canUndo: Boolean(state.lastScaleUndo && state.lastScaleUndo.menuPlanId === planId),
    workspace
  };
}

export async function undoWorkspaceMenuPlanScale(db, workspaceId, planId) {
  const state = await readWorkspaceStateObject(db, workspaceId);
  const undo = state.lastScaleUndo;
  if (!undo || undo.menuPlanId !== planId || !Array.isArray(undo.entries) || undo.entries.length === 0) {
    return { ok: false, status: 404, code: 'NO_UNDO_AVAILABLE', error: 'Không có lần cân chỉnh nào gần đây để hoàn tác.' };
  }

  const updateStatements = undo.entries
    .filter((e) => e && typeof e.id === 'string' && Number.isFinite(Number(e.qty)) && Number(e.qty) > 0)
    .map((e) => (
      db
        .prepare('UPDATE workspace_meal_entries SET qty = ?, display_name = ? WHERE workspace_id = ? AND id = ?')
        .bind(Number(e.qty), typeof e.name === 'string' ? e.name : '', workspaceId, e.id)
    ));

  state.lastScaleUndo = null;
  const updatedAt = new Date().toISOString();
  await db.batch([
    ...updateStatements,
    db.prepare('UPDATE workspaces SET state_json = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(state), updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return { ok: true, restoredCount: updateStatements.length, workspace };
}
