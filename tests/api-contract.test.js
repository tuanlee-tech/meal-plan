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

  async function request(method, path, { body, headers = {}, includeCookie = true } = {}) {
    const reqHeaders = new Headers(headers);
    if (includeCookie && cookie) {
      reqHeaders.set('Cookie', cookie);
    }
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
      if (firstPair.endsWith('=') || /Max-Age=0/i.test(setCookie)) {
        cookie = '';
      } else {
        cookie = firstPair;
      }
    }
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {}
    return { status: res.status, headers: res.headers, json, text, setCookie };
  }

  return {
    get: (path, opts) => request('GET', path, opts),
    post: (path, body, opts) => request('POST', path, { ...opts, body }),
    put: (path, body, opts) => request('PUT', path, { ...opts, body }),
    patch: (path, body, opts) => request('PATCH', path, { ...opts, body }),
    getCookie: () => cookie,
    setCookie: (c) => { cookie = c; }
  };
}

test('GET /api/template returns public versioned System Template and Nutrition Guide', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    const res = await client.get('/api/template');
    assert.equal(res.status, 200);
    assert.ok(typeof res.json.templateVersion === 'string' && res.json.templateVersion.length > 0);
    assert.equal(res.json.template.foodItems.length, 61);
    assert.equal(res.json.template.menuPlans.length, 4);
    assert.equal(res.json.template.stores.length, 3);
    assert.equal(res.json.template.shoppingTrips.length, 2);
    assert.equal(res.json.template.kitchenTimerPresets.length, 4);
    assert.ok(Array.isArray(res.json.nutritionGuide.articles) && res.json.nutritionGuide.articles.length >= 6);
  } finally {
    db.close();
  }
});

test('unauthenticated requests are rejected on protected workspace endpoints', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);

    const me = await client.get('/api/auth/me');
    assert.equal(me.status, 200);
    assert.deepEqual(me.json, { authenticated: false, user: null });

    const ws = await client.get('/api/workspace');
    assert.equal(ws.status, 401);

    const put = await client.put('/api/workspace/state', { activeMenuId: 'bun_cuon' });
    assert.equal(put.status, 401);

    const byId = await client.get('/api/workspaces/ws_fake');
    assert.equal(byId.status, 401);

    const putById = await client.put('/api/workspaces/ws_fake/state', { activeMenuId: 'bun_cuon' });
    assert.equal(putById.status, 401);
  } finally {
    db.close();
  }
});

test('register forks an independent Personal Workspace recording templateVersion and clones all entities', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);

    const badEmail = await client.post('/api/auth/register', { email: 'not-an-email', password: 'password123' });
    assert.equal(badEmail.status, 400);

    const shortPw = await client.post('/api/auth/register', { email: 'a@example.com', password: 'short' });
    assert.equal(shortPw.status, 400);

    const reg = await client.post('/api/auth/register', {
      email: '  Alice@Example.com ',
      password: 'strong-password-1',
      displayName: 'Alice'
    });
    assert.equal(reg.status, 201);
    assert.match(reg.setCookie || '', /HttpOnly/i);
    assert.match(reg.setCookie || '', /SameSite=Lax/i);
    assert.equal(reg.json.isNewWorkspace, true);
    assert.equal(reg.json.user.email, 'alice@example.com');
    assert.equal(reg.json.user.displayName, 'Alice');

    // Password is never stored in plaintext
    const storedUser = await db.prepare('SELECT password_hash FROM users WHERE email = ?').bind('alice@example.com').first();
    assert.ok(storedUser.password_hash);
    assert.notEqual(storedUser.password_hash, 'strong-password-1');
    assert.ok(!storedUser.password_hash.includes('strong-password-1'));

    const ws = reg.json.workspace;
    assert.ok(ws.id);
    assert.equal(ws.templateVersion, '1.0.0');
    assert.equal(ws.data.foodItems.length, 61);
    assert.equal(ws.data.menuPlans.length, 4);
    assert.equal(ws.data.stores.length, 3);
    assert.equal(ws.data.shoppingTrips.length, 2);
    assert.equal(ws.data.kitchenTimerPresets.length, 4);

    // Every Menu Plan has 7 days and 21 meals (84 total)
    const totalMeals = ws.data.menuPlans.reduce(
      (sum, plan) => sum + plan.mealPlan.reduce((ds, d) => ds + d.meals.length, 0),
      0
    );
    assert.equal(totalMeals, 84);

    // buyRatio preserved on shrimp / chocolate milk / yogurt
    const shrimp = ws.data.foodItems.find((f) => f.id === 'tom_the');
    assert.ok(shrimp.buyRatio > 1.3);

    // Derived shoppingItems rebuilt cleanly for each plan
    for (const plan of ws.data.menuPlans) {
      assert.ok(plan.shoppingItems.length > 0);
      assert.ok(plan.prepSteps.length > 0);
    }

    // Duplicate email rejected with 409
    const dup = await client.post('/api/auth/register', {
      email: 'alice@example.com',
      password: 'another-password-1'
    });
    assert.equal(dup.status, 409);
  } finally {
    db.close();
  }
});

test('first login on a second device loads the exact same Personal Workspace without duplicating', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const device1 = makeClient(handleApiRequest, db);
    const reg = await device1.post('/api/auth/register', {
      email: 'sync@example.com',
      password: 'password-1234',
      displayName: 'Sync User'
    });
    assert.equal(reg.status, 201);
    const workspaceId = reg.json.workspace.id;

    // Persist Phase 1 state mutations on device 1
    const sampleState = {
      activeTab: 'shop',
      activeMenuId: 'bun_cuon',
      shopMode: 'trip1',
      shopDay: 'T3',
      showInStock: true,
      storeFilter: 'supermarket',
      shopFilter: 'Tất cả',
      hideChecked: true,
      searchQuery: 'should-be-stripped',
      checkedShop: { bun_cuon__trip1_p1: true },
      purchasedOverrides: { bun_cuon__trip1_p1: { qty: 600, price: 65000 } },
      catalogOverrides: { uc_ga: { packPrice: 55000, packSize: 500, packLabel: '1 khay 500g', store: 'kfm' } },
      catalogSearch: 'should-be-stripped',
      catalogFilter: 'Đạm & Trứng',
      editingCatalogId: 'uc_ga',
      activeDay: 'T4',
      showWeekTable: true,
      checkedPrep: { bun_cuon__s1: true },
      dismissedOnboarding: true,
      pantryExpanded: true,
      customTargets: { kcal: 2000, p: 155 },
      darkMode: true
    };
    const saveRes = await device1.put('/api/workspace/state', sampleState);
    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.json.workspace.id, workspaceId);
    assert.equal(saveRes.json.workspace.state.searchQuery, undefined);
    assert.equal(saveRes.json.workspace.state.catalogSearch, undefined);
    assert.equal(saveRes.json.workspace.state.editingCatalogId, undefined);

    // Fresh cookie jar simulates a second browser / device
    const device2 = makeClient(handleApiRequest, db);
    const badLogin = await device2.post('/api/auth/login', {
      email: 'sync@example.com',
      password: 'wrong-password'
    });
    assert.equal(badLogin.status, 401);

    const login = await device2.post('/api/auth/login', {
      email: 'sync@example.com',
      password: 'password-1234'
    });
    assert.equal(login.status, 200);
    assert.equal(login.json.isNewWorkspace, false);
    assert.equal(login.json.workspace.id, workspaceId);
    assert.equal(login.json.workspace.state.activeMenuId, 'bun_cuon');
    assert.deepEqual(login.json.workspace.state.checkedShop, { bun_cuon__trip1_p1: true });
    assert.deepEqual(login.json.workspace.state.purchasedOverrides, { bun_cuon__trip1_p1: { qty: 600, price: 65000 } });
    assert.equal(login.json.workspace.state.catalogOverrides.uc_ga.packPrice, 55000);
    assert.deepEqual(login.json.workspace.state.checkedPrep, { bun_cuon__s1: true });
    assert.deepEqual(login.json.workspace.state.customTargets, { kcal: 2000, p: 155 });
    assert.equal(login.json.workspace.state.darkMode, true);

    const countRow = await db.prepare('SELECT COUNT(*) as cnt FROM workspaces').first();
    assert.equal(countRow.cnt, 1);
  } finally {
    db.close();
  }
});

test('strict cross-user isolation blocks reading or mutating another user Personal Workspace', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const alice = makeClient(handleApiRequest, db);
    const bob = makeClient(handleApiRequest, db);

    const regA = await alice.post('/api/auth/register', { email: 'alice@example.com', password: 'password-alice' });
    const regB = await bob.post('/api/auth/register', { email: 'bob@example.com', password: 'password-bob' });
    assert.equal(regA.status, 201);
    assert.equal(regB.status, 201);
    assert.notEqual(regA.json.workspace.id, regB.json.workspace.id);

    await alice.put('/api/workspace/state', {
      activeMenuId: 'com_bo',
      checkedShop: { com_bo__trip1_p5: true }
    });

    // Bob's own workspace stays completely independent
    const bobWs = await bob.get('/api/workspace');
    assert.equal(bobWs.status, 200);
    assert.equal(bobWs.json.workspace.state.activeMenuId, 'com_nha');
    assert.deepEqual(bobWs.json.workspace.state.checkedShop, {});

    // Bob cannot read or mutate Alice's workspace by ID
    const readA = await bob.get(`/api/workspaces/${regA.json.workspace.id}`);
    assert.equal(readA.status, 403);

    const writeA = await bob.put(`/api/workspaces/${regA.json.workspace.id}/state`, {
      activeMenuId: 'udon_nuong'
    });
    assert.equal(writeA.status, 403);

    // Bob cannot spoof workspaceId or userId in /api/workspace/state body
    const spoofWs = await bob.put('/api/workspace/state', {
      workspaceId: regA.json.workspace.id,
      activeMenuId: 'udon_nuong'
    });
    assert.equal(spoofWs.status, 403);

    const spoofUser = await bob.put('/api/workspace/state', {
      userId: regA.json.user.id,
      activeMenuId: 'udon_nuong'
    });
    assert.equal(spoofUser.status, 403);

    // Alice's state remains untouched
    const aliceWs = await alice.get('/api/workspace');
    assert.equal(aliceWs.status, 200);
    assert.equal(aliceWs.json.workspace.state.activeMenuId, 'com_bo');
    assert.deepEqual(aliceWs.json.workspace.state.checkedShop, { com_bo__trip1_p5: true });
  } finally {
    db.close();
  }
});

test('logout invalidates session and cross-origin mutations are rejected', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    const reg = await client.post('/api/auth/register', { email: 'logout@example.com', password: 'password-1234' });
    assert.equal(reg.status, 201);
    const savedCookie = client.getCookie();

    // Cross-origin state-changing request is blocked
    const csrfRes = await client.put(
      '/api/workspace/state',
      { darkMode: true },
      { headers: { Origin: 'https://evil.example' } }
    );
    assert.equal(csrfRes.status, 403);

    const logoutRes = await client.post('/api/auth/logout', {});
    assert.equal(logoutRes.status, 200);

    // Replaying old session cookie after logout must fail with 401
    client.setCookie(savedCookie);
    const afterLogout = await client.get('/api/workspace');
    assert.equal(afterLogout.status, 401);
  } finally {
    db.close();
  }
});
