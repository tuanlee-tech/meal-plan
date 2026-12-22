'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

async function loadTestDeps() {
  const [{ createSqliteD1Database }, { handleApiRequest }] = await Promise.all([
    import('./helpers/sqlite-d1-adapter.mjs'),
    import('../functions/_lib/router.mjs')
  ]);
  return { createSqliteD1Database, handleApiRequest };
}

function makeClient(handleApiRequest, db, baseUrl = 'https://meal-plan.test') {
  let cookie = '';

  async function request(method, path, { body, headers = {} } = {}) {
    const reqHeaders = new Headers(headers);
    if (cookie) reqHeaders.set('Cookie', cookie);
    if (body !== undefined && !reqHeaders.has('Content-Type')) {
      reqHeaders.set('Content-Type', 'application/json');
    }
    if (method !== 'GET' && method !== 'HEAD' && !reqHeaders.has('Origin')) {
      reqHeaders.set('Origin', baseUrl);
    }
    const req = new Request(`${baseUrl}${path}`, {
      method,
      headers: reqHeaders,
      body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined
    });
    const res = await handleApiRequest(req, { DB: db });
    const setCookie = res.headers.get('Set-Cookie');
    if (setCookie) {
      const firstPair = setCookie.split(';')[0];
      cookie = firstPair.endsWith('=') || /Max-Age=0/i.test(setCookie) ? '' : firstPair;
    }
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch {}
    return { status: res.status, headers: res.headers, json, text };
  }

  return {
    get: (p, opts) => request('GET', p, opts),
    post: (p, body, opts) => request('POST', p, { ...opts, body }),
    put: (p, body, opts) => request('PUT', p, { ...opts, body }),
    patch: (p, body, opts) => request('PATCH', p, { ...opts, body }),
    del: (p, opts) => request('DELETE', p, opts)
  };
}

const VALID_CUSTOM_STORE = {
  label: 'WinMart+',
  short: 'WinMart',
  tone: 'purple',
  isLooseWeight: false
};

test('unauthenticated requests to /api/workspace/stores* and /api/workspace/shopping-trips* return 401', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    assert.equal((await client.get('/api/workspace/stores')).status, 401);
    assert.equal((await client.post('/api/workspace/stores', VALID_CUSTOM_STORE)).status, 401);
    assert.equal((await client.put('/api/workspace/stores/reorder', { storeIds: ['kfm'] })).status, 401);
    assert.equal((await client.get('/api/workspace/stores/kfm/references')).status, 401);
    assert.equal((await client.put('/api/workspace/stores/kfm', VALID_CUSTOM_STORE)).status, 401);
    assert.equal((await client.patch('/api/workspace/stores/kfm', { short: 'KFM' })).status, 401);
    assert.equal((await client.del('/api/workspace/stores/kfm')).status, 401);

    assert.equal((await client.get('/api/workspace/shopping-trips')).status, 401);
    assert.equal((await client.put('/api/workspace/shopping-trips', { trips: [] })).status, 401);
    assert.equal((await client.patch('/api/workspace/shopping-trips/trip1', { label: 'X' })).status, 401);
    assert.equal((await client.del('/api/workspace/shopping-trips/trip1')).status, 401);
  } finally {
    db.close();
  }
});

test('Store CRUD: list, validate, create, update, toggle isLooseWeight, reorder, and delete unreferenced', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    const reg = await client.post('/api/auth/register', { email: 'stores@example.com', password: 'password-1234' });
    assert.equal(reg.status, 201);

    // Baseline stores in sortOrder
    const listRes = await client.get('/api/workspace/stores');
    assert.equal(listRes.status, 200);
    assert.deepEqual(listRes.json.stores.map((s) => s.id), ['kfm', 'supermarket', 'market']);

    // Validation errors
    const badPayloads = [
      { ...VALID_CUSTOM_STORE, label: '   ' },
      { ...VALID_CUSTOM_STORE, label: 'A'.repeat(81) },
      { ...VALID_CUSTOM_STORE, short: '' },
      { ...VALID_CUSTOM_STORE, short: 'B'.repeat(31) },
      { ...VALID_CUSTOM_STORE, tone: 'neon_pink' }
    ];
    for (const payload of badPayloads) {
      const res = await client.post('/api/workspace/stores', payload);
      assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(payload)}`);
      assert.equal(res.json.code, 'VALIDATION_ERROR');
      assert.ok(res.json.fieldErrors);
    }

    // Create custom store
    const created = await client.post('/api/workspace/stores', VALID_CUSTOM_STORE);
    assert.equal(created.status, 201);
    assert.ok(created.json.store.id.startsWith('store_'));
    assert.equal(created.json.store.label, 'WinMart+');
    assert.equal(created.json.store.short, 'WinMart');
    assert.equal(created.json.store.tone, 'purple');
    assert.equal(created.json.store.sortOrder, 4);
    const customId = created.json.store.id;

    // Rename & change tone
    const updated = await client.patch(`/api/workspace/stores/${customId}`, {
      label: 'WinMart Eco',
      short: 'WME',
      tone: 'amber'
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.store.label, 'WinMart Eco');
    assert.equal(updated.json.store.short, 'WME');
    assert.equal(updated.json.store.tone, 'amber');

    // Toggle isLooseWeight on kfm -> recalculates shoppingItems week quantities/prices
    const beforeWs = await client.get('/api/workspace');
    const beforeChicken = beforeWs.json.workspace.data.menuPlans[0].shoppingItems.find((i) => i.foodId === 'uc_ga');
    const looseRes = await client.patch('/api/workspace/stores/kfm', { isLooseWeight: true });
    assert.equal(looseRes.status, 200);
    const afterChicken = looseRes.json.workspace.data.menuPlans[0].shoppingItems.find((i) => i.foodId === 'uc_ga');
    assert.notEqual(afterChicken.week.qty, beforeChicken.week.qty);
    assert.ok(afterChicken.lines[0].includes('Kingfoodmart'));

    // Reorder validation errors
    assert.equal((await client.put('/api/workspace/stores/reorder', { storeIds: ['kfm'] })).status, 400);
    assert.equal((await client.put('/api/workspace/stores/reorder', { storeIds: ['kfm', 'kfm', 'supermarket', 'market'] })).status, 400);
    assert.equal((await client.put('/api/workspace/stores/reorder', { storeIds: ['kfm', 'supermarket', 'market', 'unknown'] })).status, 400);

    // Valid reorder
    const reordered = await client.put('/api/workspace/stores/reorder', {
      storeIds: [customId, 'market', 'kfm', 'supermarket']
    });
    assert.equal(reordered.status, 200);
    assert.deepEqual(reordered.json.stores.map((s) => s.id), [customId, 'market', 'kfm', 'supermarket']);
    assert.deepEqual(reordered.json.stores.map((s) => s.sortOrder), [1, 2, 3, 4]);

    // Delete unreferenced custom store directly
    const delRes = await client.del(`/api/workspace/stores/${customId}`);
    assert.equal(delRes.status, 200);
    assert.equal(delRes.json.deletedId, customId);
    assert.deepEqual(delRes.json.workspace.data.stores.map((s) => s.id), ['market', 'kfm', 'supermarket']);
    assert.deepEqual(delRes.json.workspace.data.stores.map((s) => s.sortOrder), [1, 2, 3]);
  } finally {
    db.close();
  }
});

test('Safe Store deletion enforces references, reassigns Food Items & Ad-hoc items & catalogOverrides, and blocks last store', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    const reg = await client.post('/api/auth/register', { email: 'saferm@example.com', password: 'password-1234' });
    assert.equal(reg.status, 201);
    const wsId = reg.json.workspace.id;

    // Insert an ad-hoc item into migration 0003's workspace_adhoc_items table to ensure safe reassignment
    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO workspace_adhoc_items (
          workspace_id, id, name, cat, qty_label, estimated_price, actual_price,
          store_id, scope_type, trip_id, day_id, note, is_checked, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(wsId, 'adhoc_1', 'Bánh mì nguyên cám', 'Khác', '1 ổ', 25000, null, 'kfm', 'trip', 'trip1', null, '', 0, 1, now, now)
      .run();

    // Set storeFilter & catalogOverrides pointing to kfm
    const patchState = await client.patch('/api/workspace/state', {
      storeFilter: 'kfm',
      catalogOverrides: {
        uc_ga: { store: 'kfm', packPrice: 55000 }
      }
    });
    assert.equal(patchState.status, 200);

    // References endpoint returns both foods and adhocItems
    const refsRes = await client.get('/api/workspace/stores/kfm/references');
    assert.equal(refsRes.status, 200);
    assert.ok(refsRes.json.foodCount > 0);
    assert.equal(refsRes.json.adhocCount, 1);
    assert.equal(refsRes.json.totalReferences, refsRes.json.foodCount + 1);
    assert.equal(refsRes.json.adhocItems[0].id, 'adhoc_1');

    // Deleting referenced store without replacement returns 409
    const blocked = await client.del('/api/workspace/stores/kfm');
    assert.equal(blocked.status, 409);
    assert.equal(blocked.json.code, 'STORE_REFERENCED');
    assert.equal(blocked.json.adhocCount, 1);

    // Self or unknown replacement returns 400
    assert.equal((await client.del('/api/workspace/stores/kfm?replaceWith=kfm')).status, 400);
    assert.equal((await client.del('/api/workspace/stores/kfm?replaceWith=nonexistent')).status, 400);

    // Valid replacement via body JSON
    const replaced = await client.del('/api/workspace/stores/kfm', {
      body: { replaceWithStoreId: 'supermarket' }
    });
    assert.equal(replaced.status, 200);
    assert.equal(replaced.json.deletedId, 'kfm');
    assert.equal(replaced.json.replacedWithStoreId, 'supermarket');
    assert.equal(replaced.json.workspace.state.storeFilter, 'all');
    assert.equal(replaced.json.workspace.state.catalogOverrides.uc_ga.store, 'supermarket');
    assert.equal(replaced.json.workspace.data.foodItems.some((f) => f.store === 'kfm'), false);
    assert.equal(replaced.json.workspace.data.foodItems.find((f) => f.id === 'uc_ga').store, 'supermarket');

    const adhocRow = await db
      .prepare('SELECT store_id FROM workspace_adhoc_items WHERE workspace_id = ? AND id = ?')
      .bind(wsId, 'adhoc_1')
      .first();
    assert.equal(adhocRow.store_id, 'supermarket');

    // Reassign market -> supermarket so only 1 store remains
    const rmMarket = await client.del('/api/workspace/stores/market?replaceWith=supermarket');
    assert.equal(rmMarket.status, 200);
    assert.deepEqual(rmMarket.json.workspace.data.stores.map((s) => s.id), ['supermarket']);

    // Deleting the last remaining store returns 409 LAST_STORE_BLOCKED
    const rmLast = await client.del('/api/workspace/stores/supermarket');
    assert.equal(rmLast.status, 409);
    assert.equal(rmLast.json.code, 'LAST_STORE_BLOCKED');
  } finally {
    db.close();
  }
});

test('Shopping Trip CRUD: validation, 1-trip full week, 3-trip split, non-contiguous, patch, delete merge', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    const reg = await client.post('/api/auth/register', { email: 'trips@example.com', password: 'password-1234' });
    assert.equal(reg.status, 201);

    const listRes = await client.get('/api/workspace/shopping-trips');
    assert.equal(listRes.status, 200);
    assert.deepEqual(listRes.json.shoppingTrips.map((t) => t.id), ['trip1', 'trip2']);

    // Validation failures
    const invalidSchedules = [
      [], // empty
      Array.from({ length: 8 }, (_, i) => ({ id: `t${i}`, label: `T${i}`, days: ['T2'] })), // >7
      [{ id: 'week', label: 'Full', days: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] }], // reserved id
      [{ id: 'day', label: 'Day', days: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] }], // reserved id
      [{ id: 't1', label: '   ', days: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] }], // empty label
      [{ id: 't1', label: 'A', days: [] }, { id: 't2', label: 'B', days: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] }], // empty days
      [{ id: 't1', label: 'A', days: ['T2', 'T3', 'T4'] }, { id: 't2', label: 'B', days: ['T4', 'T5', 'T6', 'T7', 'CN'] }], // overlap
      [{ id: 't1', label: 'A', days: ['T2', 'T3'] }, { id: 't2', label: 'B', days: ['T5', 'T6', 'T7', 'CN'] }], // missing T4
      [{ id: 'dup', label: 'A', days: ['T2', 'T3'] }, { id: 'dup', label: 'B', days: ['T4', 'T5', 'T6', 'T7', 'CN'] }], // dup id
      [{ id: 't1', label: 'A', days: ['T2', 'T9'] }] // invalid day
    ];
    for (const trips of invalidSchedules) {
      const res = await client.put('/api/workspace/shopping-trips', { trips });
      assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(trips)}`);
      assert.equal(res.json.code, 'VALIDATION_ERROR');
    }

    // Save 3-trip split
    const threeTripsRes = await client.put('/api/workspace/shopping-trips', {
      trips: [
        { id: 't_early', label: 'Đầu tuần', days: ['T2', 'T3'] },
        { id: 't_mid', label: 'Giữa tuần', days: ['T4', 'T5'] },
        { id: 't_end', label: 'Cuối tuần', days: ['T6', 'T7', 'CN'] }
      ]
    });
    assert.equal(threeTripsRes.status, 200);
    assert.deepEqual(
      threeTripsRes.json.shoppingTrips.map((t) => t.fullLabel),
      ['Đầu tuần (T2 – T3)', 'Giữa tuần (T4 – T5)', 'Cuối tuần (T6 – CN)']
    );
    // shopMode was 'trip1' (removed), so it falls back to first trip
    assert.equal(threeTripsRes.json.workspace.state.shopMode, 't_early');

    // Patch rename trip
    const renameRes = await client.patch('/api/workspace/shopping-trips/t_mid', { label: 'Thứ 4-5' });
    assert.equal(renameRes.status, 200);
    assert.equal(renameRes.json.trip.fullLabel, 'Thứ 4-5 (T4 – T5)');

    // Non-contiguous split
    const nonContig = await client.put('/api/workspace/shopping-trips', {
      trips: [
        { id: 'odd', label: 'Ngày lẻ', days: ['T2', 'T4', 'T6'] },
        { id: 'even', label: 'Ngày chẵn', days: ['T3', 'T5', 'T7', 'CN'] }
      ]
    });
    assert.equal(nonContig.status, 200);
    assert.equal(nonContig.json.shoppingTrips[0].fullLabel, 'Ngày lẻ (T2, T4, T6)');

    // Switch shopMode to 'even', then delete 'even' -> merges into 'odd', shopMode falls back to 'odd'
    await client.patch('/api/workspace/state', { shopMode: 'even' });
    const delEven = await client.del('/api/workspace/shopping-trips/even');
    assert.equal(delEven.status, 200);
    assert.equal(delEven.json.workspace.data.shoppingTrips.length, 1);
    assert.equal(delEven.json.workspace.data.shoppingTrips[0].id, 'odd');
    assert.equal(delEven.json.workspace.data.shoppingTrips[0].days.length, 7);
    assert.equal(delEven.json.workspace.state.shopMode, 'odd');

    // Deleting the last remaining trip returns 409 LAST_TRIP_BLOCKED
    const delLast = await client.del('/api/workspace/shopping-trips/odd');
    assert.equal(delLast.status, 409);
    assert.equal(delLast.json.code, 'LAST_TRIP_BLOCKED');
  } finally {
    db.close();
  }
});

test('strict cross-user isolation protects Store and Shopping Trip CRUD', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const alice = makeClient(handleApiRequest, db);
    const bob = makeClient(handleApiRequest, db);

    const regA = await alice.post('/api/auth/register', { email: 'alice-st@example.com', password: 'password-1234' });
    const regB = await bob.post('/api/auth/register', { email: 'bob-st@example.com', password: 'password-1234' });
    assert.equal(regA.status, 201);
    assert.equal(regB.status, 201);

    const wsB = regB.json.workspace.id;

    // Alice creates a custom store
    const aStore = await alice.post('/api/workspace/stores', { ...VALID_CUSTOM_STORE, label: 'Alice Store' });
    assert.equal(aStore.status, 201);
    const aStoreId = aStore.json.store.id;

    // Bob cannot see, edit, delete, or fetch references for Alice's store
    const bobStores = await bob.get('/api/workspace/stores');
    assert.equal(bobStores.json.stores.some((s) => s.id === aStoreId), false);
    assert.equal((await bob.get(`/api/workspace/stores/${aStoreId}/references`)).status, 404);
    assert.equal((await bob.patch(`/api/workspace/stores/${aStoreId}`, { label: 'Hacked' })).status, 404);
    assert.equal((await bob.del(`/api/workspace/stores/${aStoreId}`)).status, 404);

    // Spoofed workspaceId/userId returns 403
    const spoofed = await alice.post('/api/workspace/stores', { ...VALID_CUSTOM_STORE, workspaceId: wsB });
    assert.equal(spoofed.status, 403);
    const spoofedTrips = await alice.put('/api/workspace/shopping-trips', {
      workspaceId: wsB,
      trips: [{ id: 't1', label: 'All', days: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] }]
    });
    assert.equal(spoofedTrips.status, 403);

    // Bob changing his shopping trips does not affect Alice
    const bobTripRes = await bob.put('/api/workspace/shopping-trips', {
      trips: [{ id: 'solo', label: 'Solo', days: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] }]
    });
    assert.equal(bobTripRes.status, 200);
    const aliceTrips = await alice.get('/api/workspace/shopping-trips');
    assert.deepEqual(aliceTrips.json.shoppingTrips.map((t) => t.id), ['trip1', 'trip2']);
  } finally {
    db.close();
  }
});
