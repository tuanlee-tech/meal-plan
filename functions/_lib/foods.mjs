import { generateId } from './crypto.mjs';
import { loadPersonalWorkspace } from './workspace.mjs';

export const VALID_MACRO_ROLES = new Set(['protein', 'carb', 'fat', 'dairy', 'fixed']);
const ALLOWED_IMG_RE = /^(\.\.?\/)?assets\/images\/[a-zA-Z0-9_/-]+\.webp$/;

function normalizeImagePath(rawImg) {
  if (rawImg === undefined || rawImg === null || rawImg === '') return '';
  if (typeof rawImg !== 'string') return null;
  const trimmed = rawImg.trim();
  if (!trimmed) return '';
  if (!ALLOWED_IMG_RE.test(trimmed)) return null;
  return trimmed.replace(/^\.\.\//, './');
}

function toFiniteNumber(val) {
  if (val === '' || val === null || val === undefined) return NaN;
  const n = Number(val);
  return Number.isFinite(n) ? n : NaN;
}

export function validateFoodItemPayload(raw, { validStoreIds = [], existing = null, partial = false } = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const merged = partial && existing ? { ...existing, ...src } : src;
  const fieldErrors = {};

  const name = typeof merged.name === 'string' ? merged.name.trim() : '';
  if (!name || name.length > 100) {
    fieldErrors.name = 'Tên thực phẩm phải từ 1 đến 100 ký tự.';
  }

  const cat = typeof merged.cat === 'string' ? merged.cat.trim() : '';
  if (!cat || cat.length > 60) {
    fieldErrors.cat = 'Vui lòng chọn nhóm thực phẩm hợp lệ.';
  }

  const macroRole = typeof merged.macroRole === 'string' ? merged.macroRole.trim() : '';
  if (!VALID_MACRO_ROLES.has(macroRole)) {
    fieldErrors.macroRole = 'Vai trò macro phải là protein, carb, fat, dairy hoặc fixed.';
  }

  const baseQty = toFiniteNumber(merged.baseQty);
  if (!Number.isFinite(baseQty) || baseQty <= 0) {
    fieldErrors.baseQty = 'Định lượng chuẩn phải lớn hơn 0.';
  }

  const baseUnit = typeof merged.baseUnit === 'string' ? merged.baseUnit.trim() : '';
  if (!baseUnit || baseUnit.length > 20) {
    fieldErrors.baseUnit = 'Vui lòng nhập đơn vị dinh dưỡng.';
  }

  const kcal = toFiniteNumber(merged.kcal);
  if (!Number.isFinite(kcal) || kcal < 0) {
    fieldErrors.kcal = 'Kcal không được âm.';
  }
  const p = toFiniteNumber(merged.p);
  if (!Number.isFinite(p) || p < 0) {
    fieldErrors.p = 'Đạm (P) không được âm.';
  }
  const c = toFiniteNumber(merged.c);
  if (!Number.isFinite(c) || c < 0) {
    fieldErrors.c = 'Carb (C) không được âm.';
  }
  const f = toFiniteNumber(merged.f);
  if (!Number.isFinite(f) || f < 0) {
    fieldErrors.f = 'Fat (F) không được âm.';
  }

  const packSize = toFiniteNumber(merged.packSize);
  if (!Number.isFinite(packSize) || packSize <= 0) {
    fieldErrors.packSize = 'Kích cỡ pack phải lớn hơn 0.';
  }

  const packUnit = typeof merged.packUnit === 'string' ? merged.packUnit.trim() : '';
  if (!packUnit || packUnit.length > 20) {
    fieldErrors.packUnit = 'Vui lòng nhập đơn vị pack.';
  }

  const packLabel = typeof merged.packLabel === 'string' ? merged.packLabel.trim() : '';
  if (!packLabel || packLabel.length > 80) {
    fieldErrors.packLabel = 'Vui lòng nhập quy cách hiển thị (tối đa 80 ký tự).';
  }

  const packPrice = toFiniteNumber(merged.packPrice);
  if (!Number.isFinite(packPrice) || packPrice < 0) {
    fieldErrors.packPrice = 'Giá pack không được âm.';
  }

  const isPantry = Boolean(merged.isPantry);
  const isArchived = Boolean(merged.isArchived);
  const estimated = Boolean(merged.estimated);

  const storeSet = new Set(validStoreIds);
  const store = typeof merged.store === 'string' ? merged.store.trim() : '';
  if (isPantry) {
    if (store !== 'pantry' && !storeSet.has(store)) {
      fieldErrors.store = 'Cửa hàng không hợp lệ.';
    }
  } else if (!store || store === 'pantry' || !storeSet.has(store)) {
    fieldErrors.store = 'Vui lòng chọn nơi mua hợp lệ cho thực phẩm đi chợ.';
  }

  let buyRatio = null;
  if (merged.buyRatio !== undefined && merged.buyRatio !== null && merged.buyRatio !== '') {
    const parsedRatio = toFiniteNumber(merged.buyRatio);
    if (!Number.isFinite(parsedRatio) || parsedRatio <= 0) {
      fieldErrors.buyRatio = 'Tỷ lệ mua phải lớn hơn 0.';
    } else {
      buyRatio = parsedRatio;
    }
  }

  const img = normalizeImagePath(merged.img);
  if (img === null) {
    fieldErrors.img = 'Ảnh thực phẩm phải chọn từ thư viện có sẵn hoặc để trống.';
  }

  const keys = Object.keys(fieldErrors);
  if (keys.length > 0) {
    return { ok: false, error: fieldErrors[keys[0]], fieldErrors };
  }

  return {
    ok: true,
    value: {
      name,
      cat,
      macroRole,
      baseQty: +baseQty.toFixed(2),
      baseUnit,
      kcal: +kcal.toFixed(1),
      p: +p.toFixed(1),
      c: +c.toFixed(1),
      f: +f.toFixed(1),
      packSize: +packSize.toFixed(2),
      packUnit,
      packLabel,
      packPrice: Math.round(packPrice),
      store,
      buyRatio,
      isPantry,
      isArchived,
      estimated,
      img
    }
  };
}

async function getValidStoreIds(db, workspaceId) {
  const res = await db
    .prepare('SELECT id FROM workspace_stores WHERE workspace_id = ? ORDER BY sort_order ASC, id ASC')
    .bind(workspaceId)
    .all();
  return (res.results || []).map((r) => r.id);
}

function mapFoodRow(r) {
  const item = {
    id: r.id,
    sourceTemplateId: r.source_template_id || null,
    name: r.name,
    cat: r.cat,
    macroRole: r.macro_role,
    baseQty: r.base_qty,
    baseUnit: r.base_unit,
    kcal: r.kcal,
    p: r.p,
    c: r.c,
    f: r.f,
    shopId: r.shop_id ?? null,
    store: r.store_id,
    packSize: r.pack_size,
    packUnit: r.pack_unit,
    packLabel: r.pack_label,
    packPrice: r.pack_price,
    isPantry: Boolean(r.is_pantry),
    isArchived: Boolean(r.is_archived),
    estimated: Boolean(r.estimated),
    img: r.img ?? ''
  };
  if (r.buy_ratio != null) {
    item.buyRatio = r.buy_ratio;
  }
  return item;
}

async function pruneCatalogOverride(db, workspaceId, foodId, updatedAt) {
  const row = await db
    .prepare('SELECT state_json FROM workspaces WHERE id = ?')
    .bind(workspaceId)
    .first();
  if (!row) return;
  let state;
  try {
    state = JSON.parse(row.state_json);
  } catch {
    state = {};
  }
  if (state?.catalogOverrides && Object.prototype.hasOwnProperty.call(state.catalogOverrides, foodId)) {
    delete state.catalogOverrides[foodId];
    await db
      .prepare('UPDATE workspaces SET state_json = ?, updated_at = ? WHERE id = ?')
      .bind(JSON.stringify(state), updatedAt, workspaceId)
      .run();
  } else {
    await db
      .prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?')
      .bind(updatedAt, workspaceId)
      .run();
  }
}

export async function listWorkspaceFoods(db, workspaceId) {
  const res = await db
    .prepare('SELECT id, source_template_id, name, cat, macro_role, base_qty, base_unit, kcal, p, c, f, shop_id, store_id, pack_size, pack_unit, pack_label, pack_price, buy_ratio, is_pantry, is_archived, estimated, img, sort_order FROM workspace_food_items WHERE workspace_id = ? ORDER BY sort_order ASC, id ASC')
    .bind(workspaceId)
    .all();
  return (res.results || []).map(mapFoodRow);
}

export async function getWorkspaceFoodReferences(db, workspaceId, foodId) {
  const res = await db
    .prepare(
      `SELECT
         mp.id AS menu_plan_id,
         mp.name AS menu_plan_name,
         m.day_id,
         m.id AS meal_id,
         m.meal_type,
         m.title AS meal_title,
         COUNT(me.id) AS entry_count
       FROM workspace_meal_entries me
       INNER JOIN workspace_meals m
         ON m.workspace_id = me.workspace_id AND m.id = me.meal_id
       INNER JOIN workspace_menu_plans mp
         ON mp.workspace_id = m.workspace_id AND mp.id = m.menu_plan_id
       WHERE me.workspace_id = ? AND me.food_id = ?
       GROUP BY mp.id, mp.name, m.day_id, m.id, m.meal_type, m.title
       ORDER BY mp.sort_order ASC, m.day_id ASC, m.sort_order ASC`
    )
    .bind(workspaceId, foodId)
    .all();

  const references = (res.results || []).map((r) => ({
    menuPlanId: r.menu_plan_id,
    menuPlanName: r.menu_plan_name,
    dayId: r.day_id,
    mealId: r.meal_id,
    mealType: r.meal_type,
    mealTitle: r.meal_title,
    entryCount: Number(r.entry_count || 0)
  }));

  const totalEntries = references.reduce((sum, ref) => sum + ref.entryCount, 0);
  return { totalEntries, references };
}

export async function createWorkspaceFood(db, workspaceId, payload) {
  const validStoreIds = await getValidStoreIds(db, workspaceId);
  const checked = validateFoodItemPayload(payload, { validStoreIds, partial: false });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const v = checked.value;
  const foodId = generateId('food');
  const maxRow = await db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM workspace_food_items WHERE workspace_id = ?')
    .bind(workspaceId)
    .first();
  const sortOrder = Number(maxRow?.max_order || 0) + 1;
  const updatedAt = new Date().toISOString();

  await db.batch([
    db
      .prepare(
        `INSERT INTO workspace_food_items (
           workspace_id, id, source_template_id, name, cat, macro_role,
           base_qty, base_unit, kcal, p, c, f,
           shop_id, store_id, pack_size, pack_unit, pack_label, pack_price,
           buy_ratio, has_shell_ratio, is_pantry, is_archived, estimated, img, sort_order
         ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        workspaceId, foodId, v.name, v.cat, v.macroRole,
        v.baseQty, v.baseUnit, v.kcal, v.p, v.c, v.f,
        foodId, v.store, v.packSize, v.packUnit, v.packLabel, v.packPrice,
        v.buyRatio, v.buyRatio && v.buyRatio > 1.01 ? 1 : 0,
        v.isPantry ? 1 : 0, v.isArchived ? 1 : 0, v.estimated ? 1 : 0,
        v.img, sortOrder
      ),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const food = workspace.data.foodItems.find((f) => f.id === foodId);
  return { ok: true, food, workspace };
}

export async function updateWorkspaceFood(db, workspaceId, foodId, payload, { partial = false } = {}) {
  const existingRow = await db
    .prepare('SELECT id, source_template_id, name, cat, macro_role, base_qty, base_unit, kcal, p, c, f, shop_id, store_id, pack_size, pack_unit, pack_label, pack_price, buy_ratio, is_pantry, is_archived, estimated, img FROM workspace_food_items WHERE workspace_id = ? AND id = ?')
    .bind(workspaceId, foodId)
    .first();

  if (!existingRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy thực phẩm trong Personal Workspace.' };
  }

  const existing = mapFoodRow(existingRow);
  const validStoreIds = await getValidStoreIds(db, workspaceId);
  const checked = validateFoodItemPayload(payload, { validStoreIds, existing, partial });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const v = checked.value;
  const shopId = existing.shopId || foodId;
  const updatedAt = new Date().toISOString();

  await db
    .prepare(
      `UPDATE workspace_food_items
       SET name = ?, cat = ?, macro_role = ?,
           base_qty = ?, base_unit = ?, kcal = ?, p = ?, c = ?, f = ?,
           shop_id = ?, store_id = ?, pack_size = ?, pack_unit = ?, pack_label = ?, pack_price = ?,
           buy_ratio = ?, has_shell_ratio = ?, is_pantry = ?, is_archived = ?, estimated = ?, img = ?
       WHERE workspace_id = ? AND id = ?`
    )
    .bind(
      v.name, v.cat, v.macroRole,
      v.baseQty, v.baseUnit, v.kcal, v.p, v.c, v.f,
      shopId, v.store, v.packSize, v.packUnit, v.packLabel, v.packPrice,
      v.buyRatio, v.buyRatio && v.buyRatio > 1.01 ? 1 : 0,
      v.isPantry ? 1 : 0, v.isArchived ? 1 : 0, v.estimated ? 1 : 0, v.img,
      workspaceId, foodId
    )
    .run();

  await pruneCatalogOverride(db, workspaceId, foodId, updatedAt);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const food = workspace.data.foodItems.find((f) => f.id === foodId);
  return { ok: true, food, workspace };
}

export async function deleteWorkspaceFood(db, workspaceId, foodId, { replaceWithFoodId = null } = {}) {
  const existingRow = await db
    .prepare('SELECT id FROM workspace_food_items WHERE workspace_id = ? AND id = ?')
    .bind(workspaceId, foodId)
    .first();

  if (!existingRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy thực phẩm trong Personal Workspace.' };
  }

  const { totalEntries, references } = await getWorkspaceFoodReferences(db, workspaceId, foodId);
  if (totalEntries > 0 && !replaceWithFoodId) {
    return {
      ok: false,
      status: 409,
      code: 'FOOD_ITEM_REFERENCED',
      error: `Thực phẩm đang được dùng trong ${totalEntries} bữa ăn. Hãy lưu trữ hoặc chọn thực phẩm thay thế trước khi xóa.`,
      totalEntries,
      references
    };
  }

  const updatedAt = new Date().toISOString();
  const statements = [];

  if (totalEntries > 0 && replaceWithFoodId) {
    if (replaceWithFoodId === foodId) {
      return { ok: false, status: 400, code: 'INVALID_REPLACEMENT', error: 'Không thể chọn chính thực phẩm đang xóa để thay thế.' };
    }
    const replacement = await db
      .prepare('SELECT id, is_archived FROM workspace_food_items WHERE workspace_id = ? AND id = ?')
      .bind(workspaceId, replaceWithFoodId)
      .first();
    if (!replacement || replacement.is_archived) {
      return { ok: false, status: 400, code: 'INVALID_REPLACEMENT', error: 'Thực phẩm thay thế không tồn tại hoặc đã được lưu trữ.' };
    }
    statements.push(
      db
        .prepare('UPDATE workspace_meal_entries SET food_id = ? WHERE workspace_id = ? AND food_id = ?')
        .bind(replaceWithFoodId, workspaceId, foodId)
    );
  }

  statements.push(
    db.prepare('DELETE FROM workspace_food_items WHERE workspace_id = ? AND id = ?').bind(workspaceId, foodId)
  );
  await db.batch(statements);
  await pruneCatalogOverride(db, workspaceId, foodId, updatedAt);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return {
    ok: true,
    deletedId: foodId,
    replacedWithFoodId: totalEntries > 0 ? replaceWithFoodId : null,
    workspace
  };
}
