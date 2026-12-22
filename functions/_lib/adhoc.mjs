import { generateId } from './crypto.mjs';
import { SYSTEM_TEMPLATE } from './template.mjs';
import { loadPersonalWorkspace } from './workspace.mjs';

const RESERVED_STORE_IDS = new Set(['all', 'pantry']);
const WEEK_DAY_IDS = Object.freeze(SYSTEM_TEMPLATE.days.map((d) => d.id));
const WEEK_DAY_SET = new Set(WEEK_DAY_IDS);

function safeJsonParse(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function getAdhocCheckKey(id) {
  return `adhoc_${id}`;
}

export function mapAdhocRow(r) {
  return {
    id: r.id,
    name: r.name,
    cat: r.cat,
    qtyLabel: r.qty_label,
    estimatedPrice: Number(r.estimated_price || 0),
    actualPrice: r.actual_price == null ? null : Number(r.actual_price),
    store: r.store_id,
    scopeType: r.scope_type,
    tripId: r.trip_id ?? null,
    dayId: r.day_id ?? null,
    note: r.note || '',
    isChecked: Boolean(r.is_checked),
    sortOrder: Number(r.sort_order || 0),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

function parseNonNegativeInt(raw) {
  if (typeof raw === 'string' && raw.trim() === '') return NaN;
  if (raw === null || raw === undefined || typeof raw === 'boolean') return NaN;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return NaN;
  return Math.round(n);
}

export function validateAdhocItemPayload(raw, {
  existing = null,
  partial = false,
  validStoreIds = new Set(),
  validTripIds = new Set(),
  validDayIds = WEEK_DAY_SET
} = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const merged = partial && existing ? { ...existing, ...src } : src;
  const fieldErrors = {};

  const name = typeof merged.name === 'string' ? merged.name.trim() : '';
  if (!name || name.length > 100) {
    fieldErrors.name = 'Tên món phải từ 1 đến 100 ký tự.';
  }

  const cat = typeof merged.cat === 'string' ? merged.cat.trim() : '';
  if (!cat || cat.length > 60) {
    fieldErrors.cat = 'Vui lòng chọn hoặc nhập nhóm hợp lệ (1–60 ký tự).';
  }

  const qtyLabel = typeof merged.qtyLabel === 'string' ? merged.qtyLabel.trim() : '';
  if (!qtyLabel || qtyLabel.length > 60) {
    fieldErrors.qtyLabel = 'Vui lòng nhập số lượng / đơn vị (1–60 ký tự).';
  }

  const rawEstimated = merged.estimatedPrice === undefined ? 0 : merged.estimatedPrice;
  const estimatedPrice = parseNonNegativeInt(rawEstimated);
  if (!Number.isFinite(estimatedPrice)) {
    fieldErrors.estimatedPrice = 'Giá dự kiến phải là số không âm.';
  }

  let actualPrice = null;
  if (merged.actualPrice !== undefined && merged.actualPrice !== null && !(typeof merged.actualPrice === 'string' && merged.actualPrice.trim() === '')) {
    const parsedActual = parseNonNegativeInt(merged.actualPrice);
    if (!Number.isFinite(parsedActual)) {
      fieldErrors.actualPrice = 'Giá thực tế phải là số không âm.';
    } else {
      actualPrice = parsedActual;
    }
  }

  const store = typeof merged.store === 'string' ? merged.store.trim() : '';
  if (!store || RESERVED_STORE_IDS.has(store) || !validStoreIds.has(store)) {
    fieldErrors.store = 'Vui lòng chọn nơi mua hợp lệ.';
  }

  const scopeType = typeof merged.scopeType === 'string' ? merged.scopeType.trim() : '';
  let tripId = null;
  let dayId = null;
  if (scopeType === 'trip') {
    const candidateTrip = typeof merged.tripId === 'string' ? merged.tripId.trim() : '';
    if (!candidateTrip || !validTripIds.has(candidateTrip)) {
      fieldErrors.tripId = 'Vui lòng chọn đợt đi chợ hợp lệ.';
    } else {
      tripId = candidateTrip;
    }
  } else if (scopeType === 'day') {
    const candidateDay = typeof merged.dayId === 'string' ? merged.dayId.trim() : '';
    if (!candidateDay || !validDayIds.has(candidateDay)) {
      fieldErrors.dayId = 'Vui lòng chọn ngày đi chợ hợp lệ.';
    } else {
      dayId = candidateDay;
    }
  } else {
    fieldErrors.scopeType = 'Phạm vi phải là đợt đi chợ (trip) hoặc theo ngày (day).';
  }

  const note = typeof merged.note === 'string' ? merged.note.trim().slice(0, 160) : '';
  const isChecked = src.isChecked !== undefined
    ? Boolean(src.isChecked)
    : (existing ? Boolean(existing.isChecked) : false);

  const errKeys = Object.keys(fieldErrors);
  if (errKeys.length > 0) {
    return { ok: false, error: fieldErrors[errKeys[0]], fieldErrors };
  }

  return {
    ok: true,
    value: {
      name,
      cat,
      qtyLabel,
      estimatedPrice,
      actualPrice,
      store,
      scopeType,
      tripId,
      dayId,
      note,
      isChecked
    }
  };
}

async function loadWorkspaceValidRefs(db, workspaceId) {
  const [storeRes, tripRes, wsRow] = await Promise.all([
    db.prepare('SELECT id FROM workspace_stores WHERE workspace_id = ?').bind(workspaceId).all(),
    db.prepare('SELECT id FROM workspace_shopping_trips WHERE workspace_id = ?').bind(workspaceId).all(),
    db.prepare('SELECT state_json FROM workspaces WHERE id = ?').bind(workspaceId).first()
  ]);
  const parsedState = safeJsonParse(wsRow?.state_json || '{}', {});
  const state = parsedState && typeof parsedState === 'object' && !Array.isArray(parsedState) ? parsedState : {};
  if (!state.checkedShop || typeof state.checkedShop !== 'object' || Array.isArray(state.checkedShop)) {
    state.checkedShop = {};
  }
  return {
    validStoreIds: new Set((storeRes.results || []).map((r) => r.id)),
    validTripIds: new Set((tripRes.results || []).map((r) => r.id)),
    state
  };
}

export async function listWorkspaceAdhocItems(db, workspaceId) {
  const res = await db
    .prepare(
      `SELECT id, name, cat, qty_label, estimated_price, actual_price, store_id, scope_type, trip_id, day_id, note, is_checked, sort_order, created_at, updated_at
       FROM workspace_adhoc_items
       WHERE workspace_id = ?
       ORDER BY sort_order ASC, created_at ASC, id ASC`
    )
    .bind(workspaceId)
    .all();
  return (res.results || []).map(mapAdhocRow);
}

export async function createWorkspaceAdhocItem(db, workspaceId, payload) {
  const { validStoreIds, validTripIds, state } = await loadWorkspaceValidRefs(db, workspaceId);
  const checked = validateAdhocItemPayload(payload, {
    partial: false,
    validStoreIds,
    validTripIds,
    validDayIds: WEEK_DAY_SET
  });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const v = checked.value;
  const id = generateId('adhoc');
  const maxRow = await db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM workspace_adhoc_items WHERE workspace_id = ?')
    .bind(workspaceId)
    .first();
  const sortOrder = Number(maxRow?.max_order || 0) + 1;
  const now = new Date().toISOString();

  const statements = [
    db
      .prepare(
        `INSERT INTO workspace_adhoc_items (
          workspace_id, id, name, cat, qty_label, estimated_price, actual_price,
          store_id, scope_type, trip_id, day_id, note, is_checked, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        workspaceId,
        id,
        v.name,
        v.cat,
        v.qtyLabel,
        v.estimatedPrice,
        v.actualPrice,
        v.store,
        v.scopeType,
        v.tripId,
        v.dayId,
        v.note,
        v.isChecked ? 1 : 0,
        sortOrder,
        now,
        now
      )
  ];

  if (v.isChecked) {
    state.checkedShop[getAdhocCheckKey(id)] = true;
    statements.push(
      db
        .prepare('UPDATE workspaces SET state_json = ?, updated_at = ? WHERE id = ?')
        .bind(JSON.stringify(state), now, workspaceId)
    );
  } else {
    statements.push(
      db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(now, workspaceId)
    );
  }

  await db.batch(statements);
  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const adhocItem = workspace.data.adhocItems.find((a) => a.id === id);
  return { ok: true, adhocItem, workspace };
}

export async function updateWorkspaceAdhocItem(db, workspaceId, adhocId, payload, { partial = false } = {}) {
  const existingRow = await db
    .prepare(
      `SELECT id, name, cat, qty_label, estimated_price, actual_price, store_id, scope_type, trip_id, day_id, note, is_checked, sort_order, created_at, updated_at
       FROM workspace_adhoc_items
       WHERE workspace_id = ? AND id = ?`
    )
    .bind(workspaceId, adhocId)
    .first();

  if (!existingRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy món mua thêm trong Personal Workspace.' };
  }

  const existing = mapAdhocRow(existingRow);
  const { validStoreIds, validTripIds, state } = await loadWorkspaceValidRefs(db, workspaceId);
  const checked = validateAdhocItemPayload(payload, {
    existing,
    partial,
    validStoreIds,
    validTripIds,
    validDayIds: WEEK_DAY_SET
  });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const v = checked.value;
  const now = new Date().toISOString();
  const checkKey = getAdhocCheckKey(adhocId);
  if (v.isChecked) {
    state.checkedShop[checkKey] = true;
  } else {
    delete state.checkedShop[checkKey];
  }

  await db.batch([
    db
      .prepare(
        `UPDATE workspace_adhoc_items
         SET name = ?, cat = ?, qty_label = ?, estimated_price = ?, actual_price = ?,
             store_id = ?, scope_type = ?, trip_id = ?, day_id = ?, note = ?, is_checked = ?, updated_at = ?
         WHERE workspace_id = ? AND id = ?`
      )
      .bind(
        v.name,
        v.cat,
        v.qtyLabel,
        v.estimatedPrice,
        v.actualPrice,
        v.store,
        v.scopeType,
        v.tripId,
        v.dayId,
        v.note,
        v.isChecked ? 1 : 0,
        now,
        workspaceId,
        adhocId
      ),
    db
      .prepare('UPDATE workspaces SET state_json = ?, updated_at = ? WHERE id = ?')
      .bind(JSON.stringify(state), now, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const adhocItem = workspace.data.adhocItems.find((a) => a.id === adhocId);
  return { ok: true, adhocItem, workspace };
}

export async function deleteWorkspaceAdhocItem(db, workspaceId, adhocId) {
  const existingRow = await db
    .prepare('SELECT id FROM workspace_adhoc_items WHERE workspace_id = ? AND id = ?')
    .bind(workspaceId, adhocId)
    .first();

  if (!existingRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy món mua thêm trong Personal Workspace.' };
  }

  const wsRow = await db
    .prepare('SELECT state_json FROM workspaces WHERE id = ?')
    .bind(workspaceId)
    .first();
  const parsedState = safeJsonParse(wsRow?.state_json || '{}', {});
  const state = parsedState && typeof parsedState === 'object' && !Array.isArray(parsedState) ? parsedState : {};
  const checkKey = getAdhocCheckKey(adhocId);
  let stateChanged = false;
  if (state.checkedShop && typeof state.checkedShop === 'object' && Object.prototype.hasOwnProperty.call(state.checkedShop, checkKey)) {
    delete state.checkedShop[checkKey];
    stateChanged = true;
  }

  const now = new Date().toISOString();
  const statements = [
    db.prepare('DELETE FROM workspace_adhoc_items WHERE workspace_id = ? AND id = ?').bind(workspaceId, adhocId)
  ];
  if (stateChanged) {
    statements.push(
      db.prepare('UPDATE workspaces SET state_json = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(state), now, workspaceId)
    );
  } else {
    statements.push(
      db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(now, workspaceId)
    );
  }

  await db.batch(statements);
  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return { ok: true, deletedId: adhocId, workspace };
}
