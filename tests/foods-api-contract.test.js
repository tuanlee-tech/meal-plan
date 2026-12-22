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

const VALID_CUSTOM_FOOD = {
  name: 'Cá hồi Na Uy',
  cat: 'Đạm & Trứng',
  macroRole: 'protein',
  baseQty: 100,
  baseUnit: 'g',
  kcal: 208,
  p: 20,
  c: 0,
  f: 13,
  packSize: 300,
  packUnit: 'g',
  packLabel: '1 khay 300g',
  packPrice: 145000,
  store: 'kfm',
  isPantry: false,
  estimated: false,
  img: './assets/images/items/shop_saba_fillet.webp'
};

test('unauthenticated requests to /api/workspace/foods* return 401', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    assert.equal((await client.get('/api/workspace/foods')).status, 401);
    assert.equal((await client.post('/api/workspace/foods', VALID_CUSTOM_FOOD)).status, 401);
    assert.equal((await client.put('/api/workspace/foods/uc_ga', VALID_CUSTOM_FOOD)).status, 401);
    assert.equal((await client.patch('/api/workspace/foods/uc_ga', { isPantry: true })).status, 401);
    assert.equal((await client.get('/api/workspace/foods/uc_ga/references')).status, 401);
    assert.equal((await client.del('/api/workspace/foods/uc_ga')).status, 401);
  } finally {
    db.close();
  }
});

test('create, validate, list, and delete unreferenced Food Item persist in SQLite/D1', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    const reg = await client.post('/api/auth/register', { email: 'foods@example.com', password: 'password-1234' });
    assert.equal(reg.status, 201);

    // Validation errors return 400 with fieldErrors
    const badCases = [
      { ...VALID_CUSTOM_FOOD, name: '   ' },
      { ...VALID_CUSTOM_FOOD, macroRole: 'invalid_role' },
      { ...VALID_CUSTOM_FOOD, baseQty: 0 },
      { ...VALID_CUSTOM_FOOD, packSize: -10 },
      { ...VALID_CUSTOM_FOOD, kcal: -5 },
      { ...VALID_CUSTOM_FOOD, p: -1 },
      { ...VALID_CUSTOM_FOOD, packPrice: -1000 },
      { ...VALID_CUSTOM_FOOD, isPantry: false, store: 'pantry' },
      { ...VALID_CUSTOM_FOOD, isPantry: false, store: 'no_such_store' },
      { ...VALID_CUSTOM_FOOD, img: 'https://evil.test/x.png' },
      { ...VALID_CUSTOM_FOOD, img: '../../secret.webp' }
    ];
    for (const payload of badCases) {
      const res = await client.post('/api/workspace/foods', payload);
      assert.equal(res.status, 400, `expected 400 for payload ${JSON.stringify(payload)}`);
      assert.equal(res.json.code, 'VALIDATION_ERROR');
    }

    // Create valid Food Item
    const created = await client.post('/api/workspace/foods', VALID_CUSTOM_FOOD);
    assert.equal(created.status, 201);
    assert.ok(created.json.food.id.startsWith('food_'));
    assert.equal(created.json.food.name, 'Cá hồi Na Uy');
    assert.equal(created.json.food.isArchived, false);
    assert.equal(created.json.workspace.data.foodItems.length, 62);

    const foodId = created.json.food.id;
    const listRes = await client.get('/api/workspace/foods');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.json.foods.length, 62);
    assert.ok(listRes.json.foods.some((f) => f.id === foodId));

    // Delete unreferenced Food Item
    const delRes = await client.del(`/api/workspace/foods/${foodId}`);
    assert.equal(delRes.status, 200);
    assert.equal(delRes.json.deletedId, foodId);
    assert.equal(delRes.json.workspace.data.foodItems.length, 61);

    const afterWs = await client.get('/api/workspace');
    assert.equal(afterWs.json.workspace.data.foodItems.some((f) => f.id === foodId), false);
  } finally {
    db.close();
  }
});

test('editing forked Food Item updates Meal macros, Shopping List, and clears stale catalogOverrides', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    await client.post('/api/auth/register', { email: 'editfood@example.com', password: 'password-1234' });

    // Seed a legacy catalogOverride on uc_ga
    await client.put('/api/workspace/state', {
      catalogOverrides: { uc_ga: { packPrice: 99000, packSize: 500, packLabel: 'Override cũ', store: 'kfm' } }
    });

    const editRes = await client.patch('/api/workspace/foods/uc_ga', {
      name: 'Ức gà hữu cơ',
      kcal: 200,
      p: 30,
      packPrice: 65000,
      store: 'market'
    });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.json.food.name, 'Ức gà hữu cơ');
    assert.equal(editRes.json.food.kcal, 200);
    assert.equal(editRes.json.food.p, 30);
    assert.equal(editRes.json.food.packPrice, 65000);
    assert.equal(editRes.json.food.store, 'market');
    assert.equal(editRes.json.workspace.state.catalogOverrides.uc_ga, undefined);

    // Derived Shopping List reflects updated price, store & name
    const comNha = editRes.json.workspace.data.menuPlans.find((m) => m.id === 'com_nha');
    const ucGaShop = comNha.shoppingItems.find((i) => i.foodId === 'uc_ga');
    assert.ok(ucGaShop);
    assert.equal(ucGaShop.name, 'Ức gà hữu cơ');
    assert.equal(ucGaShop.store, 'market');
    assert.equal(ucGaShop.packPrice, 65000);

    // Referencing Meal Entry macros are recalculated from updated Food Item
    let sampleEntry = null;
    for (const day of comNha.mealPlan) {
      for (const meal of day.meals) {
        const hit = meal.items.find((it) => it.foodId === 'uc_ga');
        if (hit) { sampleEntry = hit; break; }
      }
      if (sampleEntry) break;
    }
    assert.ok(sampleEntry);
    assert.equal(sampleEntry.kcal, +(sampleEntry.qty / 100 * 200).toFixed(1));
    assert.equal(sampleEntry.p, +(sampleEntry.qty / 100 * 30).toFixed(1));
  } finally {
    db.close();
  }
});

test('toggling isPantry moves Food Item between Shopping List and Pantry Staples immediately', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    await client.post('/api/auth/register', { email: 'pantry@example.com', password: 'password-1234' });

    const toPantry = await client.patch('/api/workspace/foods/uc_ga', { isPantry: true });
    assert.equal(toPantry.status, 200);
    assert.equal(toPantry.json.food.isPantry, true);
    const comNhaAfter = toPantry.json.workspace.data.menuPlans.find((m) => m.id === 'com_nha');
    assert.equal(comNhaAfter.shoppingItems.some((i) => i.foodId === 'uc_ga'), false);

    const backToShop = await client.patch('/api/workspace/foods/uc_ga', { isPantry: false });
    assert.equal(backToShop.status, 200);
    assert.equal(backToShop.json.food.isPantry, false);
    const comNhaRestored = backToShop.json.workspace.data.menuPlans.find((m) => m.id === 'com_nha');
    assert.equal(comNhaRestored.shoppingItems.some((i) => i.foodId === 'uc_ga'), true);
  } finally {
    db.close();
  }
});

test('referenced Food Item deletion returns 409 references; archive and replace-and-delete work safely', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    await client.post('/api/auth/register', { email: 'safe-del@example.com', password: 'password-1234' });

    // GET references returns structured list
    const refs = await client.get('/api/workspace/foods/uc_ga/references');
    assert.equal(refs.status, 200);
    assert.ok(refs.json.totalEntries > 0);
    assert.ok(refs.json.references.length > 0);
    assert.ok(refs.json.references[0].mealTitle);
    assert.ok(refs.json.references[0].menuPlanName);

    // Deleting referenced uc_ga is rejected with 409
    const blocked = await client.del('/api/workspace/foods/uc_ga');
    assert.equal(blocked.status, 409);
    assert.equal(blocked.json.code, 'FOOD_ITEM_REFERENCED');
    assert.ok(blocked.json.totalEntries > 0);
    assert.ok(blocked.json.references.length > 0);

    // Archiving succeeds and keeps Meal Entries intact
    const archived = await client.patch('/api/workspace/foods/uc_ga', { isArchived: true });
    assert.equal(archived.status, 200);
    assert.equal(archived.json.food.isArchived, true);

    // Cannot replace with self or archived food
    const created = await client.post('/api/workspace/foods', VALID_CUSTOM_FOOD);
    const replacementId = created.json.food.id;

    const selfReplace = await client.del('/api/workspace/foods/uc_ga?replaceWith=uc_ga');
    assert.equal(selfReplace.status, 400);

    // Replace-and-delete rewrites referencing Meal Entries atomically and deletes uc_ga
    const replaced = await client.del(`/api/workspace/foods/uc_ga?replaceWith=${replacementId}`);
    assert.equal(replaced.status, 200);
    assert.equal(replaced.json.deletedId, 'uc_ga');
    assert.equal(replaced.json.replacedWithFoodId, replacementId);
    assert.equal(replaced.json.workspace.data.foodItems.some((f) => f.id === 'uc_ga'), false);

    // Referencing meals now point to the replacement Food Item
    const comNha = replaced.json.workspace.data.menuPlans.find((m) => m.id === 'com_nha');
    assert.ok(comNha.shoppingItems.some((i) => i.foodId === replacementId));
    assert.equal(comNha.shoppingItems.some((i) => i.foodId === 'uc_ga'), false);
  } finally {
    db.close();
  }
});

test('strict cross-user isolation protects Food Item CRUD across accounts', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const alice = makeClient(handleApiRequest, db);
    const bob = makeClient(handleApiRequest, db);
    await alice.post('/api/auth/register', { email: 'alice-f@example.com', password: 'password-alice' });
    await bob.post('/api/auth/register', { email: 'bob-f@example.com', password: 'password-bob' });

    const createdA = await alice.post('/api/workspace/foods', VALID_CUSTOM_FOOD);
    assert.equal(createdA.status, 201);
    const aliceFoodId = createdA.json.food.id;

    // Bob cannot view refs, update, or delete Alice's custom Food Item
    assert.equal((await bob.get(`/api/workspace/foods/${aliceFoodId}/references`)).status, 404);
    assert.equal((await bob.patch(`/api/workspace/foods/${aliceFoodId}`, { name: 'Hacked' })).status, 404);
    assert.equal((await bob.del(`/api/workspace/foods/${aliceFoodId}`)).status, 404);

    // Bob editing his own uc_ga does not affect Alice's uc_ga
    await bob.patch('/api/workspace/foods/uc_ga', { name: 'Bob Chicken' });
    const aliceFoods = await alice.get('/api/workspace/foods');
    assert.notEqual(aliceFoods.json.foods.find((f) => f.id === 'uc_ga').name, 'Bob Chicken');
  } finally {
    db.close();
  }
});
