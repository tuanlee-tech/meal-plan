import { generateId } from './crypto.mjs';
import { SYSTEM_TEMPLATE } from './template.mjs';
import { loadPersonalWorkspace } from './workspace.mjs';

export const VALID_STORE_TONES = Object.freeze(['orange', 'emerald', 'sky', 'amber', 'rose', 'purple', 'neutral']);
const STORE_TONE_SET = new Set(VALID_STORE_TONES);
const RESERVED_STORE_IDS = new Set(['all', 'pantry']);
const RESERVED_TRIP_IDS = new Set(['week', 'day']);

export const WEEK_DAY_IDS = Object.freeze(SYSTEM_TEMPLATE.days.map((d) => d.id));
const WEEK_DAY_INDEX = new Map(WEEK_DAY_IDS.map((id, idx) => [id, idx]));

export function formatTripFullLabel(label, days) {
  const cleanLabel = typeof label === 'string' ? label.trim() : '';
  const ordered = [...(Array.isArray(days) ? days : [])]
    .filter((d) => WEEK_DAY_INDEX.has(d))
    .sort((a, b) => WEEK_DAY_INDEX.get(a) - WEEK_DAY_INDEX.get(b));
  if (!ordered.length) return cleanLabel;
  if (ordered.length === 1) return `${cleanLabel} (${ordered[0]})`;

  let isContiguous = true;
  for (let i = 1; i < ordered.length; i++) {
    if (WEEK_DAY_INDEX.get(ordered[i]) !== WEEK_DAY_INDEX.get(ordered[i - 1]) + 1) {
      isContiguous = false;
      break;
    }
  }
  const rangeText = isContiguous
    ? `${ordered[0]} – ${ordered[ordered.length - 1]}`
    : ordered.join(', ');
  return `${cleanLabel} (${rangeText})`;
}

export function validateStorePayload(raw, { existing = null, partial = false } = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const merged = partial && existing ? { ...existing, ...src } : src;
  const fieldErrors = {};

  const label = typeof merged.label === 'string' ? merged.label.trim() : '';
  if (!label || label.length > 80) {
    fieldErrors.label = 'Tên cửa hàng phải từ 1 đến 80 ký tự.';
  }

  const short = typeof merged.short === 'string' ? merged.short.trim() : '';
  if (!short || short.length > 30) {
    fieldErrors.short = 'Tên ngắn gọn phải từ 1 đến 30 ký tự.';
  }

  const tone = typeof merged.tone === 'string' ? merged.tone.trim() : '';
  if (!STORE_TONE_SET.has(tone)) {
    fieldErrors.tone = `Màu hiển thị không hợp lệ (${VALID_STORE_TONES.join(', ')}).`;
  }

  const isLooseWeight = Boolean(merged.isLooseWeight);

  const keys = Object.keys(fieldErrors);
  if (keys.length > 0) {
    return { ok: false, error: fieldErrors[keys[0]], fieldErrors };
  }

  return {
    ok: true,
    value: { label, short, tone, isLooseWeight }
  };
}

function mapStoreRow(r) {
  return {
    id: r.id,
    label: r.label,
    short: r.short,
    tone: r.tone,
    isLooseWeight: Boolean(r.is_loose_weight),
    sortOrder: r.sort_order
  };
}

function safeJsonParse(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function mapTripRow(r) {
  return {
    id: r.id,
    label: r.label,
    fullLabel: r.full_label,
    days: safeJsonParse(r.days_json, []),
    sortOrder: r.sort_order
  };
}

async function hasAdhocItemsTable(db) {
  const row = await db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'workspace_adhoc_items'")
    .first();
  return Boolean(row);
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

export async function listWorkspaceStores(db, workspaceId) {
  const res = await db
    .prepare('SELECT id, label, short, tone, is_loose_weight, sort_order FROM workspace_stores WHERE workspace_id = ? ORDER BY sort_order ASC, id ASC')
    .bind(workspaceId)
    .all();
  return (res.results || []).map(mapStoreRow);
}

export async function getWorkspaceStoreReferences(db, workspaceId, storeId) {
  const foodRes = await db
    .prepare('SELECT id, name, cat, is_pantry, is_archived FROM workspace_food_items WHERE workspace_id = ? AND store_id = ? ORDER BY sort_order ASC, id ASC')
    .bind(workspaceId, storeId)
    .all();

  const foods = (foodRes.results || []).map((r) => ({
    id: r.id,
    name: r.name,
    cat: r.cat,
    isPantry: Boolean(r.is_pantry),
    isArchived: Boolean(r.is_archived)
  }));

  let adhocItems = [];
  if (await hasAdhocItemsTable(db)) {
    const adhocRes = await db
      .prepare('SELECT id, name FROM workspace_adhoc_items WHERE workspace_id = ? AND store_id = ? ORDER BY id ASC')
      .bind(workspaceId, storeId)
      .all();
    adhocItems = (adhocRes.results || []).map((r) => ({
      id: r.id,
      name: r.name
    }));
  }

  return {
    foodCount: foods.length,
    adhocCount: adhocItems.length,
    totalReferences: foods.length + adhocItems.length,
    foods,
    adhocItems
  };
}

export async function createWorkspaceStore(db, workspaceId, payload) {
  const checked = validateStorePayload(payload, { partial: false });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const v = checked.value;
  let storeId = generateId('store');
  while (RESERVED_STORE_IDS.has(storeId)) {
    storeId = generateId('store');
  }

  const maxRow = await db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM workspace_stores WHERE workspace_id = ?')
    .bind(workspaceId)
    .first();
  const sortOrder = Number(maxRow?.max_order || 0) + 1;
  const updatedAt = new Date().toISOString();

  await db.batch([
    db
      .prepare(
        'INSERT INTO workspace_stores (workspace_id, id, label, short, tone, is_loose_weight, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .bind(workspaceId, storeId, v.label, v.short, v.tone, v.isLooseWeight ? 1 : 0, sortOrder),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const store = workspace.data.stores.find((s) => s.id === storeId);
  return { ok: true, store, workspace };
}

export async function updateWorkspaceStore(db, workspaceId, storeId, payload, { partial = false } = {}) {
  const existingRow = await db
    .prepare('SELECT id, label, short, tone, is_loose_weight, sort_order FROM workspace_stores WHERE workspace_id = ? AND id = ?')
    .bind(workspaceId, storeId)
    .first();

  if (!existingRow) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy cửa hàng trong Personal Workspace.' };
  }

  const existing = mapStoreRow(existingRow);
  const checked = validateStorePayload(payload, { existing, partial });
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const v = checked.value;
  const updatedAt = new Date().toISOString();

  await db.batch([
    db
      .prepare(
        'UPDATE workspace_stores SET label = ?, short = ?, tone = ?, is_loose_weight = ? WHERE workspace_id = ? AND id = ?'
      )
      .bind(v.label, v.short, v.tone, v.isLooseWeight ? 1 : 0, workspaceId, storeId),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const store = workspace.data.stores.find((s) => s.id === storeId);
  return { ok: true, store, workspace };
}

export async function reorderWorkspaceStores(db, workspaceId, storeIds) {
  if (!Array.isArray(storeIds) || storeIds.length === 0) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Danh sách thứ tự cửa hàng không hợp lệ.' };
  }

  const existing = await listWorkspaceStores(db, workspaceId);
  const existingIds = new Set(existing.map((s) => s.id));
  const incomingIds = storeIds.map((id) => (typeof id === 'string' ? id.trim() : ''));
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
      error: 'Thứ tự cửa hàng phải chứa đầy đủ và không trùng lặp tất cả cửa hàng hiện có.'
    };
  }

  const updatedAt = new Date().toISOString();
  const statements = incomingIds.map((id, idx) => (
    db
      .prepare('UPDATE workspace_stores SET sort_order = ? WHERE workspace_id = ? AND id = ?')
      .bind(idx + 1, workspaceId, id)
  ));
  statements.push(db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId));
  await db.batch(statements);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return { ok: true, stores: workspace.data.stores, workspace };
}

export async function deleteWorkspaceStore(db, workspaceId, storeId, { replaceWithStoreId = null } = {}) {
  const existingStores = await listWorkspaceStores(db, workspaceId);
  const target = existingStores.find((s) => s.id === storeId);
  if (!target) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy cửa hàng trong Personal Workspace.' };
  }

  if (existingStores.length <= 1) {
    return {
      ok: false,
      status: 409,
      code: 'LAST_STORE_BLOCKED',
      error: 'Không thể xóa cửa hàng cuối cùng. Personal Workspace cần ít nhất một cửa hàng.'
    };
  }

  const refs = await getWorkspaceStoreReferences(db, workspaceId, storeId);
  const cleanReplacement = typeof replaceWithStoreId === 'string' && replaceWithStoreId.trim()
    ? replaceWithStoreId.trim()
    : null;

  if (refs.totalReferences > 0 && !cleanReplacement) {
    return {
      ok: false,
      status: 409,
      code: 'STORE_REFERENCED',
      error: `Cửa hàng đang được gán cho ${refs.totalReferences} mục. Hãy chọn cửa hàng thay thế trước khi xóa.`,
      ...refs
    };
  }

  if (cleanReplacement) {
    if (cleanReplacement === storeId) {
      return { ok: false, status: 400, code: 'INVALID_REPLACEMENT', error: 'Không thể chọn chính cửa hàng đang xóa để thay thế.' };
    }
    if (!existingStores.some((s) => s.id === cleanReplacement)) {
      return { ok: false, status: 400, code: 'INVALID_REPLACEMENT', error: 'Cửa hàng thay thế không tồn tại.' };
    }
  }

  const adhocExists = await hasAdhocItemsTable(db);
  const updatedAt = new Date().toISOString();
  const statements = [];

  if (cleanReplacement) {
    statements.push(
      db
        .prepare('UPDATE workspace_food_items SET store_id = ? WHERE workspace_id = ? AND store_id = ?')
        .bind(cleanReplacement, workspaceId, storeId)
    );
    if (adhocExists) {
      statements.push(
        db
          .prepare('UPDATE workspace_adhoc_items SET store_id = ? WHERE workspace_id = ? AND store_id = ?')
          .bind(cleanReplacement, workspaceId, storeId)
      );
    }
  }

  statements.push(
    db.prepare('DELETE FROM workspace_stores WHERE workspace_id = ? AND id = ?').bind(workspaceId, storeId)
  );

  const remaining = existingStores.filter((s) => s.id !== storeId);
  remaining.forEach((s, idx) => {
    statements.push(
      db
        .prepare('UPDATE workspace_stores SET sort_order = ? WHERE workspace_id = ? AND id = ?')
        .bind(idx + 1, workspaceId, s.id)
    );
  });

  const state = await readWorkspaceStateObject(db, workspaceId);
  let stateChanged = false;
  if (state.storeFilter === storeId) {
    state.storeFilter = 'all';
    stateChanged = true;
  }
  if (state.catalogOverrides && typeof state.catalogOverrides === 'object') {
    for (const [foodId, ov] of Object.entries(state.catalogOverrides)) {
      if (ov && typeof ov === 'object' && ov.store === storeId) {
        if (cleanReplacement) {
          state.catalogOverrides[foodId] = { ...ov, store: cleanReplacement };
        } else {
          const nextOv = { ...ov };
          delete nextOv.store;
          if (Object.keys(nextOv).length > 0) state.catalogOverrides[foodId] = nextOv;
          else delete state.catalogOverrides[foodId];
        }
        stateChanged = true;
      }
    }
  }

  if (stateChanged) {
    statements.push(
      db
        .prepare('UPDATE workspaces SET state_json = ?, updated_at = ? WHERE id = ?')
        .bind(JSON.stringify(state), updatedAt, workspaceId)
    );
  } else {
    statements.push(db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId));
  }

  await db.batch(statements);
  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return {
    ok: true,
    deletedId: storeId,
    replacedWithStoreId: refs.totalReferences > 0 ? cleanReplacement : null,
    workspace
  };
}

export function validateShoppingTripsSchedule(rawTrips) {
  if (!Array.isArray(rawTrips) || rawTrips.length === 0) {
    return { ok: false, error: 'Cần ít nhất 1 đợt đi chợ.', fieldErrors: { trips: 'Cần ít nhất 1 đợt đi chợ.' } };
  }
  if (rawTrips.length > WEEK_DAY_IDS.length) {
    return { ok: false, error: 'Tối đa 7 đợt đi chợ trong một tuần.', fieldErrors: { trips: 'Tối đa 7 đợt đi chợ trong một tuần.' } };
  }

  const seenTripIds = new Set();
  const seenDays = new Map();
  const normalized = [];

  for (let i = 0; i < rawTrips.length; i++) {
    const raw = rawTrips[i] && typeof rawTrips[i] === 'object' ? rawTrips[i] : {};
    const label = typeof raw.label === 'string' ? raw.label.trim() : '';
    if (!label || label.length > 40) {
      return { ok: false, error: `Tên đợt đi chợ #${i + 1} phải từ 1 đến 40 ký tự.`, fieldErrors: { [`trips.${i}.label`]: 'Tên đợt đi chợ không hợp lệ.' } };
    }

    let id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId('trip');
    if (RESERVED_TRIP_IDS.has(id) || id.length > 60) {
      return { ok: false, error: `Mã đợt đi chợ "${id}" không hợp lệ hoặc bị trùng từ khóa hệ thống.`, fieldErrors: { [`trips.${i}.id`]: 'Mã đợt không hợp lệ.' } };
    }
    if (seenTripIds.has(id)) {
      return { ok: false, error: `Mã đợt đi chợ "${id}" bị trùng lặp.`, fieldErrors: { [`trips.${i}.id`]: 'Mã đợt bị trùng lặp.' } };
    }
    seenTripIds.add(id);

    if (!Array.isArray(raw.days) || raw.days.length === 0) {
      return { ok: false, error: `Đợt "${label}" cần được gán ít nhất 1 ngày.`, fieldErrors: { [`trips.${i}.days`]: 'Cần ít nhất 1 ngày.' } };
    }

    const tripDays = [];
    for (const d of raw.days) {
      if (typeof d !== 'string' || !WEEK_DAY_INDEX.has(d)) {
        return { ok: false, error: `Ngày "${d}" không hợp lệ trong đợt "${label}".`, fieldErrors: { [`trips.${i}.days`]: 'Ngày không hợp lệ.' } };
      }
      if (seenDays.has(d)) {
        return { ok: false, error: `Ngày ${d} đang bị trùng giữa "${seenDays.get(d)}" và "${label}".`, fieldErrors: { [`trips.${i}.days`]: `Ngày ${d} bị trùng.` } };
      }
      seenDays.set(d, label);
      tripDays.push(d);
    }

    tripDays.sort((a, b) => WEEK_DAY_INDEX.get(a) - WEEK_DAY_INDEX.get(b));
    const explicitFullLabel = typeof raw.fullLabel === 'string' && raw.fullLabel.trim()
      ? raw.fullLabel.trim().slice(0, 80)
      : '';
    normalized.push({
      id,
      label,
      fullLabel: explicitFullLabel || formatTripFullLabel(label, tripDays),
      days: tripDays,
      sortOrder: i + 1
    });
  }

  const missingDays = WEEK_DAY_IDS.filter((d) => !seenDays.has(d));
  if (missingDays.length > 0) {
    return {
      ok: false,
      error: `Lịch đi chợ còn thiếu ngày: ${missingDays.join(', ')}.`,
      fieldErrors: { days: `Thiếu ngày: ${missingDays.join(', ')}` }
    };
  }

  return { ok: true, value: normalized };
}

export async function listWorkspaceShoppingTrips(db, workspaceId) {
  const res = await db
    .prepare('SELECT id, label, full_label, days_json, sort_order FROM workspace_shopping_trips WHERE workspace_id = ? ORDER BY sort_order ASC, id ASC')
    .bind(workspaceId)
    .all();
  return (res.results || []).map(mapTripRow);
}

export async function replaceWorkspaceShoppingTrips(db, workspaceId, rawTrips, { reassignTripMap = null } = {}) {
  const checked = validateShoppingTripsSchedule(rawTrips);
  if (!checked.ok) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
  }

  const trips = checked.value;
  const updatedAt = new Date().toISOString();
  const state = await readWorkspaceStateObject(db, workspaceId);
  const validTripIds = new Set(trips.map((t) => t.id));
  if (state.shopMode !== 'week' && state.shopMode !== 'day' && !validTripIds.has(state.shopMode)) {
    state.shopMode = trips[0].id;
  }

  const adhocStatements = [];
  if (await hasAdhocItemsTable(db)) {
    const adhocRes = await db
      .prepare("SELECT id, trip_id FROM workspace_adhoc_items WHERE workspace_id = ? AND scope_type = 'trip'")
      .bind(workspaceId)
      .all();
    for (const row of adhocRes.results || []) {
      if (!row.trip_id || !validTripIds.has(row.trip_id)) {
        const mapped = reassignTripMap?.get(row.trip_id);
        const nextTripId = mapped && validTripIds.has(mapped) ? mapped : trips[0].id;
        adhocStatements.push(
          db
            .prepare('UPDATE workspace_adhoc_items SET trip_id = ?, updated_at = ? WHERE workspace_id = ? AND id = ?')
            .bind(nextTripId, updatedAt, workspaceId, row.id)
        );
      }
    }
  }

  const statements = [
    db.prepare('DELETE FROM workspace_shopping_trips WHERE workspace_id = ?').bind(workspaceId),
    ...trips.map((t) => (
      db
        .prepare(
          'INSERT INTO workspace_shopping_trips (workspace_id, id, label, full_label, days_json, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .bind(workspaceId, t.id, t.label, t.fullLabel, JSON.stringify(t.days), t.sortOrder)
    )),
    ...adhocStatements,
    db
      .prepare('UPDATE workspaces SET state_json = ?, updated_at = ? WHERE id = ?')
      .bind(JSON.stringify(state), updatedAt, workspaceId)
  ];

  await db.batch(statements);
  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return { ok: true, shoppingTrips: workspace.data.shoppingTrips, workspace };
}

export async function updateWorkspaceShoppingTrip(db, workspaceId, tripId, payload) {
  const existing = await listWorkspaceShoppingTrips(db, workspaceId);
  const idx = existing.findIndex((t) => t.id === tripId);
  if (idx < 0) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy đợt đi chợ trong Personal Workspace.' };
  }

  const current = existing[idx];
  const nextLabel = typeof payload?.label === 'string' ? payload.label.trim() : current.label;
  if (!nextLabel || nextLabel.length > 40) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      error: 'Tên đợt đi chợ phải từ 1 đến 40 ký tự.',
      fieldErrors: { label: 'Tên đợt đi chợ phải từ 1 đến 40 ký tự.' }
    };
  }

  const nextFullLabel = formatTripFullLabel(nextLabel, current.days);
  const updatedAt = new Date().toISOString();

  await db.batch([
    db
      .prepare('UPDATE workspace_shopping_trips SET label = ?, full_label = ? WHERE workspace_id = ? AND id = ?')
      .bind(nextLabel, nextFullLabel, workspaceId, tripId),
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(updatedAt, workspaceId)
  ]);

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  const trip = workspace.data.shoppingTrips.find((t) => t.id === tripId);
  return { ok: true, trip, workspace };
}

export async function deleteWorkspaceShoppingTrip(db, workspaceId, tripId, { mergeIntoTripId = null } = {}) {
  const existing = await listWorkspaceShoppingTrips(db, workspaceId);
  const idx = existing.findIndex((t) => t.id === tripId);
  if (idx < 0) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy đợt đi chợ trong Personal Workspace.' };
  }
  if (existing.length <= 1) {
    return {
      ok: false,
      status: 409,
      code: 'LAST_TRIP_BLOCKED',
      error: 'Không thể xóa đợt đi chợ cuối cùng. Cần giữ ít nhất một đợt.'
    };
  }

  const target = existing[idx];
  const remaining = existing.filter((t) => t.id !== tripId);
  let mergeTarget = null;
  if (mergeIntoTripId) {
    mergeTarget = remaining.find((t) => t.id === mergeIntoTripId);
    if (!mergeTarget) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_MERGE_TARGET',
        error: 'Đợt nhận gộp ngày không hợp lệ.'
      };
    }
  } else {
    mergeTarget = existing[idx - 1] || remaining[0];
  }

  const nextTrips = remaining.map((t) => {
    if (t.id !== mergeTarget.id) return { id: t.id, label: t.label, days: t.days };
    const mergedDays = [...new Set([...t.days, ...target.days])]
      .sort((a, b) => WEEK_DAY_INDEX.get(a) - WEEK_DAY_INDEX.get(b));
    return { id: t.id, label: t.label, days: mergedDays };
  });

  return replaceWorkspaceShoppingTrips(db, workspaceId, nextTrips, {
    reassignTripMap: new Map([[tripId, mergeTarget.id]])
  });
}
