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

const VALID_TRIP_ITEM = {
  name: 'Khăn giấy bếp',
  cat: 'Khác',
  qtyLabel: '2 cuộn',
  estimatedPrice: 35000,
  actualPrice: null,
  store: 'supermarket',
  scopeType: 'trip',
  tripId: 'trip1',
  dayId: null,
  note: 'Loại dày thấm dầu'
};

test('unauthenticated requests to /api/workspace/adhoc-items* return 401', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    assert.equal((await client.get('/api/workspace/adhoc-items')).status, 401);
    assert.equal((await client.post('/api/workspace/adhoc-items', VALID_TRIP_ITEM)).status, 401);
    assert.equal((await client.put('/api/workspace/adhoc-items/adhoc_1', VALID_TRIP_ITEM)).status, 401);
    assert.equal((await client.patch('/api/workspace/adhoc-items/adhoc_1', { isChecked: true })).status, 401);
    assert.equal((await client.del('/api/workspace/adhoc-items/adhoc_1')).status, 401);
  } finally {
    db.close();
  }
});

test('Ad-hoc Shopping Item CRUD, validation, check-off sync, and weekly reset persist in SQLite/D1', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    const reg = await client.post('/api/auth/register', { email: 'adhoc@example.com', password: 'password-1234' });
    assert.equal(reg.status, 201);
    assert.deepEqual(reg.json.workspace.data.adhocItems, []);

    const badCases = [
      { ...VALID_TRIP_ITEM, name: '   ' },
      { ...VALID_TRIP_ITEM, cat: '' },
      { ...VALID_TRIP_ITEM, qtyLabel: '' },
      { ...VALID_TRIP_ITEM, estimatedPrice: -1000 },
      { ...VALID_TRIP_ITEM, estimatedPrice: 'abc' },
      { ...VALID_TRIP_ITEM, actualPrice: -500 },
      { ...VALID_TRIP_ITEM, store: 'pantry' },
      { ...VALID_TRIP_ITEM, store: 'all' },
      { ...VALID_TRIP_ITEM, store: 'missing_store' },
      { ...VALID_TRIP_ITEM, scopeType: 'week' },
      { ...VALID_TRIP_ITEM, scopeType: 'trip', tripId: 'missing_trip' },
      { ...VALID_TRIP_ITEM, scopeType: 'trip', tripId: '' },
      { ...VALID_TRIP_ITEM, scopeType: 'day', dayId: 'INVALID' },
      { ...VALID_TRIP_ITEM, scopeType: 'day', dayId: '' }
    ];
    for (const payload of badCases) {
      const res = await client.post('/api/workspace/adhoc-items', payload);
      assert.equal(res.status, 400, `expected 400 for payload ${JSON.stringify(payload)}`);
      assert.equal(res.json.code, 'VALIDATION_ERROR');
      assert.ok(res.json.fieldErrors && Object.keys(res.json.fieldErrors).length > 0);
    }

    // Create trip-scoped item
    const createdTrip = await client.post('/api/workspace/adhoc-items', VALID_TRIP_ITEM);
    assert.equal(createdTrip.status, 201);
    const tripItem = createdTrip.json.adhocItem;
    assert.ok(tripItem.id.startsWith('adhoc_'));
    assert.equal(tripItem.name, 'Khăn giấy bếp');
    assert.equal(tripItem.scopeType, 'trip');
    assert.equal(tripItem.tripId, 'trip1');
    assert.equal(tripItem.dayId, null);
    assert.equal(tripItem.isChecked, false);
    assert.equal(createdTrip.json.workspace.data.adhocItems.length, 1);

    // Create day-scoped item (initially checked)
    const createdDay = await client.post('/api/workspace/adhoc-items', {
      name: 'Nước suối',
      cat: 'Khác',
      qtyLabel: '2 chai 500ml',
      estimatedPrice: 12000,
      actualPrice: 10000,
      store: 'kfm',
      scopeType: 'day',
      dayId: 'T4',
      tripId: 'trip1', // should be cleared when scopeType === 'day'
      isChecked: true
    });
    assert.equal(createdDay.status, 201);
    const dayItem = createdDay.json.adhocItem;
    assert.equal(dayItem.scopeType, 'day');
    assert.equal(dayItem.dayId, 'T4');
    assert.equal(dayItem.tripId, null);
    assert.equal(dayItem.isChecked, true);
    assert.equal(createdDay.json.workspace.state.checkedShop[`adhoc_${dayItem.id}`], true);

    // List
    const listed = await client.get('/api/workspace/adhoc-items');
    assert.equal(listed.status, 200);
    assert.equal(listed.json.adhocItems.length, 2);

    // PUT full update
    const updated = await client.put(`/api/workspace/adhoc-items/${tripItem.id}`, {
      ...VALID_TRIP_ITEM,
      name: 'Khăn giấy rút',
      estimatedPrice: 40000,
      actualPrice: 38000,
      store: 'kfm',
      scopeType: 'trip',
      tripId: 'trip2'
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.adhocItem.name, 'Khăn giấy rút');
    assert.equal(updated.json.adhocItem.actualPrice, 38000);
    assert.equal(updated.json.adhocItem.tripId, 'trip2');

    // PATCH partial toggle check-off
    const patched = await client.patch(`/api/workspace/adhoc-items/${tripItem.id}`, {
      isChecked: true
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.json.adhocItem.isChecked, true);
    assert.equal(patched.json.adhocItem.name, 'Khăn giấy rút');
    assert.equal(patched.json.workspace.state.checkedShop[`adhoc_${tripItem.id}`], true);

    // Weekly reset via /api/workspace/state clears is_checked WITHOUT deleting ad-hoc items
    const resetRes = await client.patch('/api/workspace/state', {
      checkedShop: {}
    });
    assert.equal(resetRes.status, 200);
    const afterReset = await client.get('/api/workspace');
    assert.equal(afterReset.status, 200);
    assert.equal(afterReset.json.workspace.data.adhocItems.length, 2);
    assert.ok(afterReset.json.workspace.data.adhocItems.every((a) => a.isChecked === false));
    assert.equal(afterReset.json.workspace.state.checkedShop[`adhoc_${tripItem.id}`], undefined);
    assert.equal(afterReset.json.workspace.state.checkedShop[`adhoc_${dayItem.id}`], undefined);

    // Toggling checkedShop via /api/workspace/state also syncs back to workspace_adhoc_items
    const checkViaState = await client.patch('/api/workspace/state', {
      checkedShop: { [`adhoc_${tripItem.id}`]: true }
    });
    assert.equal(checkViaState.status, 200);
    const afterStateCheck = await client.get('/api/workspace/adhoc-items');
    assert.equal(afterStateCheck.json.adhocItems.find((a) => a.id === tripItem.id).isChecked, true);
    assert.equal(afterStateCheck.json.adhocItems.find((a) => a.id === dayItem.id).isChecked, false);

    // Deleting a shopping trip reassigns trip-scoped ad-hoc items safely
    const delTrip = await client.del('/api/workspace/shopping-trips/trip2', {
      body: { mergeIntoTripId: 'trip1' }
    });
    assert.equal(delTrip.status, 200);
    const reassigned = delTrip.json.workspace.data.adhocItems.find((a) => a.id === tripItem.id);
    assert.equal(reassigned.tripId, 'trip1');

    // Delete ad-hoc item
    const delRes = await client.del(`/api/workspace/adhoc-items/${tripItem.id}`);
    assert.equal(delRes.status, 200);
    assert.equal(delRes.json.deletedId, tripItem.id);
    assert.equal(delRes.json.workspace.data.adhocItems.length, 1);
    assert.equal(delRes.json.workspace.state.checkedShop[`adhoc_${tripItem.id}`], undefined);

    // Delete missing item returns 404
    assert.equal((await client.del(`/api/workspace/adhoc-items/${tripItem.id}`)).status, 404);
  } finally {
    db.close();
  }
});

test('strict cross-user isolation protects Ad-hoc Shopping Item CRUD across accounts', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const userA = makeClient(handleApiRequest, db);
    const userB = makeClient(handleApiRequest, db);

    const regA = await userA.post('/api/auth/register', { email: 'adhoc-a@example.com', password: 'password-1234' });
    const regB = await userB.post('/api/auth/register', { email: 'adhoc-b@example.com', password: 'password-1234' });
    assert.equal(regA.status, 201);
    assert.equal(regB.status, 201);

    const createdA = await userA.post('/api/workspace/adhoc-items', VALID_TRIP_ITEM);
    assert.equal(createdA.status, 201);
    const itemAId = createdA.json.adhocItem.id;

    // User B cannot see User A's items
    const listB = await userB.get('/api/workspace/adhoc-items');
    assert.equal(listB.status, 200);
    assert.deepEqual(listB.json.adhocItems, []);

    // User B cannot spoof workspaceId/userId
    assert.equal((await userB.post('/api/workspace/adhoc-items', { ...VALID_TRIP_ITEM, workspaceId: regA.json.workspace.id })).status, 403);
    assert.equal((await userB.post('/api/workspace/adhoc-items', { ...VALID_TRIP_ITEM, userId: regA.json.user.id })).status, 403);

    // User B cannot update or delete User A's item
    assert.equal((await userB.put(`/api/workspace/adhoc-items/${itemAId}`, VALID_TRIP_ITEM)).status, 404);
    assert.equal((await userB.patch(`/api/workspace/adhoc-items/${itemAId}`, { isChecked: true })).status, 404);
    assert.equal((await userB.del(`/api/workspace/adhoc-items/${itemAId}`)).status, 404);

    // User A's item remains untouched
    const listA = await userA.get('/api/workspace/adhoc-items');
    assert.equal(listA.json.adhocItems.length, 1);
    assert.equal(listA.json.adhocItems[0].isChecked, false);
  } finally {
    db.close();
  }
});
