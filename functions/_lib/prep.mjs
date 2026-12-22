import { generateId } from './crypto.mjs';
import { loadPersonalWorkspace } from './workspace.mjs';

function safeJsonParse(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function stripPlanPrefix(planId, rawId) {
  const prefix = `${planId}__`;
  return rawId.startsWith(prefix) ? rawId.slice(prefix.length) : rawId;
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

function normalizeBullets(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((b) => (typeof b === 'string' ? b.trim().slice(0, 240) : ''))
    .filter(Boolean)
    .slice(0, 20);
}

export function validatePrepStepPayload(raw, { existing = null, partial = false } = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const merged = partial && existing ? { ...existing, ...src } : src;
  const fieldErrors = {};

  const time = typeof merged.time === 'string' ? merged.time.trim() : '';
  if (!time || time.length > 40) {
    fieldErrors.time = 'Mốc thời gian phải từ 1 đến 40 ký tự.';
  }

  const title = typeof merged.title === 'string' ? merged.title.trim() : '';
  if (!title || title.length > 120) {
    fieldErrors.title = 'Tiêu đề bước sơ chế phải từ 1 đến 120 ký tự.';
  }

  const bullets = normalizeBullets(merged.bullets);
  if (!bullets.length) {
    fieldErrors.bullets = 'Vui lòng nhập ít nhất 1 hướng dẫn chi tiết.';
  }

  const tip = typeof merged.tip === 'string' ? merged.tip.trim().slice(0, 240) : '';

  const errKeys = Object.keys(fieldErrors);
  if (errKeys.length > 0) {
    return { ok: false, error: fieldErrors[errKeys[0]], fieldErrors };
  }

  return { ok: true, value: { time, title, bullets, tip } };
}

export function validateTimerPresetPayload(raw, { existing = null, partial = false } = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const merged = partial && existing ? { ...existing, ...src } : src;
  const fieldErrors = {};

  const short = typeof merged.short === 'string' ? merged.short.trim() : '';
  if (!short || short.length > 20) {
    fieldErrors.short = 'Nhãn ngắn phải từ 1 đến 20 ký tự.';
  }

  const label = typeof merged.label === 'string' ? merged.label.trim() : '';
  if (!label || label.length > 80) {
    fieldErrors.label = 'Tên đầy đủ phải từ 1 đến 80 ký tự.';
  }

  const rawSeconds = merged.seconds;
  const seconds = typeof rawSeconds === 'boolean' || rawSeconds === null || rawSeconds === undefined || (typeof rawSeconds === 'string' && rawSeconds.trim() === '')
    ? NaN
    : Number(rawSeconds);
  if (!Number.isFinite(seconds) || !Number.isInteger(seconds) || seconds < 1 || seconds > 86400) {
    fieldErrors.seconds = 'Thời lượng phải là số nguyên từ 1 đến 86400 giây.';
  }

  const errKeys = Object.keys(fieldErrors);
  if (errKeys.length > 0) {
    return { ok: false, error: fieldErrors[errKeys[0]], fieldErrors };
  }

  return { ok: true, value: { short, label, seconds } };
}

function mapPrepRow(planId, r) {
  return {
    id: stripPlanPrefix(planId, r.id),
    time: r.time_window,
    title: r.title,
    bullets: safeJsonParse(r.bullets_json, []),
    tip: r.tip || ''
  };
}

function mapTimerRow(r) {
  return {
    id: r.id,
    seconds: Number(r.seconds),
    short: r.short,
    label: r.label,
    sortOrder: Number(r.sort_order || 0)
  };
}

async function ensurePlanExists(db, workspaceId, planId) {
  return db
    .prepare('SELECT id FROM workspace_menu_plans WHERE workspace_id = ? AND id = ?')
    .bind(workspaceId, planId)
    .first();
}

async function resolvePrepStepRow(db, workspaceId, planId, stepId) {
  const fullCandidate = stepId.startsWith(`${planId}__`) ? stepId : `${planId}__${stepId}`;
  return db
    .prepare(
      `SELECT id, menu_plan_id, time_window, title, bullets_json, tip, sort_order
       FROM workspace_prep_steps
       WHERE workspace_id = ? AND menu_plan_id = ? AND (id = ? OR id = ?)`
    )
    .bind(workspaceId, planId, fullCandidate, stepId)
    .first();
}

export async function listWorkspacePrepSteps(db, workspaceId, planId) {
  if (!(await ensurePlanExists(db, workspaceId, planId))) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn trong Personal Workspace.' };
  }
  const res = await db
    .prepare(
      `SELECT id, menu_plan_id, time_window, title, bullets_json, tip, sort_order
       FROM workspace_prep_steps
       WHERE workspace_id = ? AND menu_plan_id = ?
       ORDER BY sort_order ASC, id ASC`
    )
    .bind(workspaceId, planId)
    .all();
  return { ok: true, prepSteps: (res.results || []).map((r) => mapPrepRow(planId, r)) };
}

export async function createWorkspacePrepStep(db, workspaceId, planId, payload) {
  if (!(await ensurePlanExists(db, workspaceId, planId))) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn trong Personal Workspace.' };
  }
  const checked = validatePrepStepPayload(payload, { partial: false });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const v = checked.value;
  const localId = generateId('prep');
  const fullId = `${planId}__${localId}`;
  const maxRow = await db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM workspace_prep_steps WHERE workspace_id = ? AND menu_plan_id = ?')
    .bind(workspaceId, planId)
    .first();
  const sortOrder = Number(maxRow?.max_order || 0) + 1;
  const updatedAt = new Date().toISOString();

  await db.batch([
    db
      .prepare(
        `INSERT INTO workspace_prep_steps (workspace_id, id, menu_plan_id, time_window, title, bullets_json, tip, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(workspaceId, fullId, planId, v.time, v.title, JSON.stringify(v.bullets), v.tip, sortOrder),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const plan = workspace.data.menuPlans.find((m) => m.id === planId);
  const prepStep = plan?.prepSteps.find((s) => s.id === localId);
  return { ok: true, prepStep, workspace };
}

export async function updateWorkspacePrepStep(db, workspaceId, planId, stepId, payload, { partial = false } = {}) {
  const existingRow = await resolvePrepStepRow(db, workspaceId, planId, stepId);
  if (!existingRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy bước sơ chế trong bộ thực đơn.' };
  }

  const existing = mapPrepRow(planId, existingRow);
  const checked = validatePrepStepPayload(payload, { existing, partial });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const v = checked.value;
  const updatedAt = new Date().toISOString();

  await db.batch([
    db
      .prepare(
        `UPDATE workspace_prep_steps
         SET time_window = ?, title = ?, bullets_json = ?, tip = ?
         WHERE workspace_id = ? AND menu_plan_id = ? AND id = ?`
      )
      .bind(v.time, v.title, JSON.stringify(v.bullets), v.tip, workspaceId, planId, existingRow.id),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const plan = workspace.data.menuPlans.find((m) => m.id === planId);
  const prepStep = plan?.prepSteps.find((s) => s.id === existing.id);
  return { ok: true, prepStep, workspace };
}

export async function reorderWorkspacePrepSteps(db, workspaceId, planId, stepIds) {
  if (!(await ensurePlanExists(db, workspaceId, planId))) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn trong Personal Workspace.' };
  }
  if (!Array.isArray(stepIds) || stepIds.length === 0) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Danh sách thứ tự bước sơ chế không hợp lệ.' };
  }

  const res = await db
    .prepare('SELECT id FROM workspace_prep_steps WHERE workspace_id = ? AND menu_plan_id = ? ORDER BY sort_order ASC, id ASC')
    .bind(workspaceId, planId)
    .all();
  const existingRows = res.results || [];
  const byLocalId = new Map();
  const byFullId = new Map();
  for (const r of existingRows) {
    byFullId.set(r.id, r.id);
    byLocalId.set(stripPlanPrefix(planId, r.id), r.id);
  }

  const resolved = [];
  const seen = new Set();
  for (const rawId of stepIds) {
    const clean = typeof rawId === 'string' ? rawId.trim() : '';
    const fullId = byFullId.get(clean) || byLocalId.get(clean);
    if (!fullId || seen.has(fullId)) {
      return {
        ok: false,
        status: 400,
        code: 'VALIDATION_ERROR',
        error: 'Thứ tự bước sơ chế phải chứa đầy đủ và không trùng lặp tất cả các bước hiện có.'
      };
    }
    seen.add(fullId);
    resolved.push(fullId);
  }

  if (resolved.length !== existingRows.length) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      error: 'Thứ tự bước sơ chế phải chứa đầy đủ tất cả các bước hiện có.'
    };
  }

  const updatedAt = new Date().toISOString();
  const statements = resolved.map((fullId, idx) => (
    db
      .prepare('UPDATE workspace_prep_steps SET sort_order = ? WHERE workspace_id = ? AND menu_plan_id = ? AND id = ?')
      .bind(idx + 1, workspaceId, planId, fullId)
  ));
  statements.push(db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId));
  await db.batch(statements);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const plan = workspace.data.menuPlans.find((m) => m.id === planId);
  return { ok: true, prepSteps: plan?.prepSteps || [], workspace };
}

export async function deleteWorkspacePrepStep(db, workspaceId, planId, stepId) {
  const existingRow = await resolvePrepStepRow(db, workspaceId, planId, stepId);
  if (!existingRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy bước sơ chế trong bộ thực đơn.' };
  }

  const localId = stripPlanPrefix(planId, existingRow.id);
  const [remRes, plansRes, state] = await Promise.all([
    db
      .prepare('SELECT id FROM workspace_prep_steps WHERE workspace_id = ? AND menu_plan_id = ? AND id != ? ORDER BY sort_order ASC, id ASC')
      .bind(workspaceId, planId, existingRow.id)
      .all(),
    db
      .prepare('SELECT id FROM workspace_menu_plans WHERE workspace_id = ? ORDER BY sort_order ASC, id ASC')
      .bind(workspaceId)
      .all(),
    readWorkspaceStateObject(db, workspaceId)
  ]);

  const defaultPlanId = plansRes.results?.[0]?.id || null;
  let stateChanged = false;
  if (state.checkedPrep && typeof state.checkedPrep === 'object' && !Array.isArray(state.checkedPrep)) {
    const prefixedKey = `${planId}__${localId}`;
    if (Object.prototype.hasOwnProperty.call(state.checkedPrep, prefixedKey)) {
      delete state.checkedPrep[prefixedKey];
      stateChanged = true;
    }
    if (planId === defaultPlanId && Object.prototype.hasOwnProperty.call(state.checkedPrep, localId)) {
      delete state.checkedPrep[localId];
      stateChanged = true;
    }
  }

  const updatedAt = new Date().toISOString();
  const statements = [
    db.prepare('DELETE FROM workspace_prep_steps WHERE workspace_id = ? AND menu_plan_id = ? AND id = ?').bind(workspaceId, planId, existingRow.id),
    ...(remRes.results || []).map((r, idx) => (
      db.prepare('UPDATE workspace_prep_steps SET sort_order = ? WHERE workspace_id = ? AND menu_plan_id = ? AND id = ?').bind(idx + 1, workspaceId, planId, r.id)
    ))
  ];
  if (stateChanged) {
    statements.push(
      db.prepare('UPDATE workspaces SET state_json = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(state), updatedAt, workspaceId)
    );
  } else {
    statements.push(db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId));
  }

  await db.batch(statements);
  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return { ok: true, deletedId: localId, workspace };
}

export async function listWorkspaceTimerPresets(db, workspaceId) {
  const res = await db
    .prepare('SELECT id, seconds, short, label, sort_order FROM workspace_timer_presets WHERE workspace_id = ? ORDER BY sort_order ASC, id ASC')
    .bind(workspaceId)
    .all();
  return (res.results || []).map(mapTimerRow);
}

export async function createWorkspaceTimerPreset(db, workspaceId, payload) {
  const checked = validateTimerPresetPayload(payload, { partial: false });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const v = checked.value;
  const presetId = generateId('timer');
  const maxRow = await db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM workspace_timer_presets WHERE workspace_id = ?')
    .bind(workspaceId)
    .first();
  const sortOrder = Number(maxRow?.max_order || 0) + 1;
  const updatedAt = new Date().toISOString();

  await db.batch([
    db
      .prepare('INSERT INTO workspace_timer_presets (workspace_id, id, seconds, short, label, sort_order) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(workspaceId, presetId, v.seconds, v.short, v.label, sortOrder),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const timerPreset = workspace.data.kitchenTimerPresets.find((p) => p.id === presetId);
  return { ok: true, timerPreset, workspace };
}

export async function updateWorkspaceTimerPreset(db, workspaceId, presetId, payload, { partial = false } = {}) {
  const existingRow = await db
    .prepare('SELECT id, seconds, short, label, sort_order FROM workspace_timer_presets WHERE workspace_id = ? AND id = ?')
    .bind(workspaceId, presetId)
    .first();
  if (!existingRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy mốc đồng hồ trong Personal Workspace.' };
  }

  const existing = mapTimerRow(existingRow);
  const checked = validateTimerPresetPayload(payload, { existing, partial });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const v = checked.value;
  const updatedAt = new Date().toISOString();

  await db.batch([
    db
      .prepare('UPDATE workspace_timer_presets SET seconds = ?, short = ?, label = ? WHERE workspace_id = ? AND id = ?')
      .bind(v.seconds, v.short, v.label, workspaceId, presetId),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const timerPreset = workspace.data.kitchenTimerPresets.find((p) => p.id === presetId);
  return { ok: true, timerPreset, workspace };
}

export async function reorderWorkspaceTimerPresets(db, workspaceId, presetIds) {
  if (!Array.isArray(presetIds) || presetIds.length === 0) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Danh sách thứ tự mốc đồng hồ không hợp lệ.' };
  }

  const existing = await listWorkspaceTimerPresets(db, workspaceId);
  const existingIds = new Set(existing.map((p) => p.id));
  const incomingIds = presetIds.map((id) => (typeof id === 'string' ? id.trim() : ''));
  const incomingSet = new Set(incomingIds);

  if (
    incomingIds.length !== existing.length ||
    incomingSet.size !== existing.length ||
    incomingIds.some((id) => !existingIds.has(id))
  ) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      error: 'Thứ tự mốc đồng hồ phải chứa đầy đủ và không trùng lặp tất cả các mốc hiện có.'
    };
  }

  const updatedAt = new Date().toISOString();
  const statements = incomingIds.map((id, idx) => (
    db
      .prepare('UPDATE workspace_timer_presets SET sort_order = ? WHERE workspace_id = ? AND id = ?')
      .bind(idx + 1, workspaceId, id)
  ));
  statements.push(db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId));
  await db.batch(statements);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return { ok: true, timerPresets: workspace.data.kitchenTimerPresets, workspace };
}

export async function deleteWorkspaceTimerPreset(db, workspaceId, presetId) {
  const existingRow = await db
    .prepare('SELECT id FROM workspace_timer_presets WHERE workspace_id = ? AND id = ?')
    .bind(workspaceId, presetId)
    .first();
  if (!existingRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy mốc đồng hồ trong Personal Workspace.' };
  }

  const remRes = await db
    .prepare('SELECT id FROM workspace_timer_presets WHERE workspace_id = ? AND id != ? ORDER BY sort_order ASC, id ASC')
    .bind(workspaceId, presetId)
    .all();
  const updatedAt = new Date().toISOString();

  await db.batch([
    db.prepare('DELETE FROM workspace_timer_presets WHERE workspace_id = ? AND id = ?').bind(workspaceId, presetId),
    ...(remRes.results || []).map((r, idx) => (
      db.prepare('UPDATE workspace_timer_presets SET sort_order = ? WHERE workspace_id = ? AND id = ?').bind(idx + 1, workspaceId, r.id)
    )),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return { ok: true, deletedId: presetId, workspace };
}
