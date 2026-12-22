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

test('unauthenticated requests to /api/workspace/menu-plans* return 401', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    assert.equal((await client.get('/api/workspace/menu-plans')).status, 401);
    assert.equal((await client.post('/api/workspace/menu-plans', { name: 'A' })).status, 401);
    assert.equal((await client.post('/api/workspace/menu-plans/com_nha/duplicate', {})).status, 401);
    assert.equal((await client.put('/api/workspace/menu-plans/com_nha', { name: 'B' })).status, 401);
    assert.equal((await client.del('/api/workspace/menu-plans/com_nha')).status, 401);
    assert.equal((await client.post('/api/workspace/menu-plans/com_nha/meals', {})).status, 401);
    assert.equal((await client.post('/api/workspace/menu-plans/com_nha/scale', { kcal: 2000, p: 155 })).status, 401);
    assert.equal((await client.post('/api/workspace/menu-plans/com_nha/scale/undo', {})).status, 401);
  } finally {
    db.close();
  }
});

test('Menu Plan CRUD: list, validate, create blank, duplicate, update, and block deleting last plan', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    const reg = await client.post('/api/auth/register', { email: 'menus@example.com', password: 'password-1234' });
    assert.equal(reg.status, 201);

    const listRes = await client.get('/api/workspace/menu-plans');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.json.menuPlans.length, 4);

    // Validation errors
    assert.equal((await client.post('/api/workspace/menu-plans', { name: '   ' })).status, 400);
    assert.equal((await client.post('/api/workspace/menu-plans', { name: 'Valid', tone: 'neon' })).status, 400);
    assert.equal((await client.post('/api/workspace/menu-plans', { name: 'Valid', heroImg: 'https://evil.test/a.webp' })).status, 400);

    // Create blank Menu Plan
    const created = await client.post('/api/workspace/menu-plans', {
      name: 'Thực đơn chay',
      fullName: 'Thực đơn chay 7 ngày',
      subtitle: 'Gọn nhẹ, nhiều đạm thực vật',
      tone: 'emerald',
      heroImg: '',
      highlights: ['Ít béo', 'Dễ nấu']
    });
    assert.equal(created.status, 201);
    const blankId = created.json.menuPlan.id;
    assert.ok(blankId.startsWith('plan_'));
    assert.equal(created.json.menuPlan.mealPlan.length, 7);
    assert.equal(created.json.menuPlan.mealPlan.every((d) => d.meals.length === 0), true);
    assert.equal(created.json.menuPlan.prepSteps.length, 0);

    // Update metadata
    const upd = await client.patch(`/api/workspace/menu-plans/${blankId}`, {
      name: 'Chay nhanh',
      subtitle: 'Đã cập nhật'
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.json.menuPlan.name, 'Chay nhanh');
    assert.equal(upd.json.menuPlan.subtitle, 'Đã cập nhật');

    // Duplicate an existing System Template Menu Plan
    const dup = await client.post('/api/workspace/menu-plans/com_nha/duplicate', {
      name: 'Cơm nhà v2'
    });
    assert.equal(dup.status, 201);
    const dupPlan = dup.json.menuPlan;
    assert.ok(dupPlan.id.startsWith('plan_'));
    assert.equal(dupPlan.sourceTemplateId, null);
    assert.equal(dupPlan.name, 'Cơm nhà v2');
    assert.equal(dupPlan.prepSteps.length, reg.json.workspace.data.menuPlans[0].prepSteps.length);
    const origMealsCount = reg.json.workspace.data.menuPlans[0].mealPlan.reduce((s, d) => s + d.meals.length, 0);
    const dupMealsCount = dupPlan.mealPlan.reduce((s, d) => s + d.meals.length, 0);
    assert.equal(dupMealsCount, origMealsCount);

    // Delete activeMenuId plan falls back cleanly
    await client.patch('/api/workspace/state', { activeMenuId: blankId });
    const delBlank = await client.del(`/api/workspace/menu-plans/${blankId}`);
    assert.equal(delBlank.status, 200);
    assert.notEqual(delBlank.json.workspace.state.activeMenuId, blankId);

    // Delete remaining plans until 1 left, then verify 409 LAST_MENU_PLAN_BLOCKED
    const remaining = delBlank.json.workspace.data.menuPlans.map((m) => m.id);
    for (let i = 0; i < remaining.length - 1; i++) {
      const r = await client.del(`/api/workspace/menu-plans/${remaining[i]}`);
      assert.equal(r.status, 200);
    }
    const lastId = remaining[remaining.length - 1];
    const blocked = await client.del(`/api/workspace/menu-plans/${lastId}`);
    assert.equal(blocked.status, 409);
    assert.equal(blocked.json.code, 'LAST_MENU_PLAN_BLOCKED');
  } finally {
    db.close();
  }
});

test('Meal & Meal Entry CRUD, reorder, cross-day swap, custom Food Item, and macro/shopping recalculation', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    const reg = await client.post('/api/auth/register', { email: 'meals@example.com', password: 'password-1234' });
    assert.equal(reg.status, 201);

    // Create custom protein Food Item
    const foodRes = await client.post('/api/workspace/foods', {
      name: 'Cá hồi Na Uy',
      cat: 'Đạm & Trứng',
      macroRole: 'protein',
      baseQty: 100,
      baseUnit: 'g',
      kcal: 200,
      p: 20,
      c: 0,
      f: 12,
      packSize: 300,
      packUnit: 'g',
      packLabel: '1 khay 300g',
      packPrice: 150000,
      store: 'kfm',
      isPantry: false,
      estimated: false,
      img: ''
    });
    assert.equal(foodRes.status, 201);
    const salmonId = foodRes.json.food.id;

    // Create blank Menu Plan
    const planRes = await client.post('/api/workspace/menu-plans', { name: 'Custom Week' });
    assert.equal(planRes.status, 201);
    const planId = planRes.json.menuPlan.id;

    // Add 2 meals on T2 and 1 meal on T3
    const m1Res = await client.post(`/api/workspace/menu-plans/${planId}/meals`, {
      dayId: 'T2',
      type: 'Sáng',
      title: 'Bữa sáng cá hồi',
      method: 'Áp chảo',
      imgKey: ''
    });
    assert.equal(m1Res.status, 201);
    const m1Id = m1Res.json.meal.id;

    const m2Res = await client.post(`/api/workspace/menu-plans/${planId}/meals`, {
      dayId: 'T2',
      type: 'Trưa',
      title: 'Bữa trưa gà',
      method: 'Luộc',
      imgKey: 'chicken'
    });
    assert.equal(m2Res.status, 201);
    const m2Id = m2Res.json.meal.id;

    const m3Res = await client.post(`/api/workspace/menu-plans/${planId}/meals`, {
      dayId: 'T3',
      type: 'Tối',
      title: 'Bữa tối bò',
      method: 'Xào',
      imgKey: 'beef'
    });
    assert.equal(m3Res.status, 201);
    const m3Id = m3Res.json.meal.id;

    // Invalid imgKey rejected
    const badMeal = await client.post(`/api/workspace/menu-plans/${planId}/meals`, {
      dayId: 'T2', type: 'Tối', title: 'Bad', imgKey: 'no_such_key'
    });
    assert.equal(badMeal.status, 400);

    // Reorder meals in T2
    const reorderRes = await client.put(`/api/workspace/menu-plans/${planId}/days/T2/meals/reorder`, {
      mealIds: [m2Id, m1Id]
    });
    assert.equal(reorderRes.status, 200);
    const t2Meals = reorderRes.json.workspace.data.menuPlans.find((p) => p.id === planId).mealPlan.find((d) => d.id === 'T2').meals;
    assert.deepEqual(t2Meals.map((m) => m.id), [m2Id, m1Id]);

    // Swap m1 (T2) with m3 (T3)
    const swapRes = await client.post(`/api/workspace/menu-plans/${planId}/meals/swap`, {
      mealIdA: m1Id,
      mealIdB: m3Id
    });
    assert.equal(swapRes.status, 200);
    const swappedPlan = swapRes.json.workspace.data.menuPlans.find((p) => p.id === planId);
    assert.ok(swappedPlan.mealPlan.find((d) => d.id === 'T3').meals.some((m) => m.id === m1Id));
    assert.ok(swappedPlan.mealPlan.find((d) => d.id === 'T2').meals.some((m) => m.id === m3Id));

    // Add custom Food Item entry to m1 (now on T3)
    const entryRes = await client.post(`/api/workspace/menu-plans/${planId}/meals/${m1Id}/entries`, {
      foodId: salmonId,
      qty: 150
    });
    assert.equal(entryRes.status, 201);
    const entryId = entryRes.json.entry.id;
    assert.equal(entryRes.json.entry.kcal, 300);
    assert.equal(entryRes.json.entry.p, 30);

    let planAfter = entryRes.json.workspace.data.menuPlans.find((p) => p.id === planId);
    let shopItem = planAfter.shoppingItems.find((i) => i.foodId === salmonId);
    assert.ok(shopItem);
    assert.equal(shopItem.dayUsage.T3, 150);

    // Update entry qty -> macros & shoppingItems update immediately
    const updEntry = await client.patch(`/api/workspace/menu-plans/${planId}/meals/${m1Id}/entries/${entryId}`, {
      qty: 200
    });
    assert.equal(updEntry.status, 200);
    assert.equal(updEntry.json.entry.kcal, 400);
    assert.equal(updEntry.json.entry.p, 40);
    planAfter = updEntry.json.workspace.data.menuPlans.find((p) => p.id === planId);
    assert.equal(planAfter.shoppingItems.find((i) => i.foodId === salmonId).dayUsage.T3, 200);

    // Delete entry -> removed from Shopping List
    const delEntry = await client.del(`/api/workspace/menu-plans/${planId}/meals/${m1Id}/entries/${entryId}`);
    assert.equal(delEntry.status, 200);
    planAfter = delEntry.json.workspace.data.menuPlans.find((p) => p.id === planId);
    assert.equal(planAfter.shoppingItems.some((i) => i.foodId === salmonId), false);

    // Delete meal
    const delMeal = await client.del(`/api/workspace/menu-plans/${planId}/meals/${m3Id}`);
    assert.equal(delMeal.status, 200);
    planAfter = delMeal.json.workspace.data.menuPlans.find((p) => p.id === planId);
    assert.equal(planAfter.mealPlan.find((d) => d.id === 'T2').meals.some((m) => m.id === m3Id), false);
  } finally {
    db.close();
  }
});

test('ADR-0002 explicit MacroEngine scaling persists concrete quantities (including custom foods) and supports undo', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    const reg = await client.post('/api/auth/register', { email: 'scale@example.com', password: 'password-1234' });
    assert.equal(reg.status, 201);

    // Add custom protein food to com_nha T2 first meal
    const foodRes = await client.post('/api/workspace/foods', {
      name: 'Ức vịt nướng',
      cat: 'Đạm & Trứng',
      macroRole: 'protein',
      baseQty: 100,
      baseUnit: 'g',
      kcal: 150,
      p: 24,
      c: 0,
      f: 6,
      packSize: 400,
      packUnit: 'g',
      packLabel: '1 khay 400g',
      packPrice: 80000,
      store: 'kfm',
      isPantry: false,
      estimated: false,
      img: ''
    });
    const customFoodId = foodRes.json.food.id;
    const comNha = reg.json.workspace.data.menuPlans.find((m) => m.id === 'com_nha');
    const firstMealId = comNha.mealPlan[0].meals[0].id;
    const addEntry = await client.post(`/api/workspace/menu-plans/com_nha/meals/${firstMealId}/entries`, {
      foodId: customFoodId,
      qty: 100
    });
    assert.equal(addEntry.status, 201);
    const beforePlan = addEntry.json.workspace.data.menuPlans.find((m) => m.id === 'com_nha');
    const beforeEntries = JSON.stringify(beforePlan.mealPlan.map((d) => d.meals.map((m) => m.items.map((i) => ({ id: i.id, qty: i.qty })))));

    // Changing customTargets via /api/workspace/state must NEVER alter Meal Entry quantities
    const targetOnly = await client.patch('/api/workspace/state', { customTargets: { kcal: 2300, p: 185 } });
    assert.equal(targetOnly.status, 200);
    const wsAfterTarget = await client.get('/api/workspace');
    const planAfterTarget = wsAfterTarget.json.workspace.data.menuPlans.find((m) => m.id === 'com_nha');
    const afterTargetEntries = JSON.stringify(planAfterTarget.mealPlan.map((d) => d.meals.map((m) => m.items.map((i) => ({ id: i.id, qty: i.qty })))));
    assert.equal(afterTargetEntries, beforeEntries, 'updating Macro Target must not mutate Meal Entries');

    // Explicit scale command writes concrete quantities & enables undo
    const scaleRes = await client.post('/api/workspace/menu-plans/com_nha/scale', {
      kcal: 2300,
      p: 185,
      saveTarget: true
    });
    assert.equal(scaleRes.status, 200);
    assert.ok(scaleRes.json.changedCount > 0);
    assert.equal(scaleRes.json.canUndo, true);
    const scaledPlan = scaleRes.json.workspace.data.menuPlans.find((m) => m.id === 'com_nha');
    const scaledEntries = JSON.stringify(scaledPlan.mealPlan.map((d) => d.meals.map((m) => m.items.map((i) => ({ id: i.id, qty: i.qty })))));
    assert.notEqual(scaledEntries, beforeEntries);

    // Custom protein food should have participated in scaling
    const scaledCustomEntry = scaledPlan.mealPlan[0].meals[0].items.find((i) => i.foodId === customFoodId);
    assert.ok(scaledCustomEntry);
    assert.notEqual(scaledCustomEntry.qty, 100, 'custom protein Food Item must scale via macroRole');

    // Undo restores exact pre-scale quantities
    const undoRes = await client.post('/api/workspace/menu-plans/com_nha/scale/undo', {});
    assert.equal(undoRes.status, 200);
    assert.ok(undoRes.json.restoredCount > 0);
    const restoredPlan = undoRes.json.workspace.data.menuPlans.find((m) => m.id === 'com_nha');
    const restoredEntries = JSON.stringify(restoredPlan.mealPlan.map((d) => d.meals.map((m) => m.items.map((i) => ({ id: i.id, qty: i.qty })))));
    assert.equal(restoredEntries, beforeEntries);
    assert.equal(undoRes.json.workspace.state.lastScaleUndo, null);

    // Calling undo again returns 404
    assert.equal((await client.post('/api/workspace/menu-plans/com_nha/scale/undo', {})).status, 404);
  } finally {
    db.close();
  }
});

test('strict cross-user isolation protects Menu Plans, Meals, Entries, and Scaling', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const alice = makeClient(handleApiRequest, db);
    const bob = makeClient(handleApiRequest, db);

    const regA = await alice.post('/api/auth/register', { email: 'alice-mp@example.com', password: 'password-1234' });
    const regB = await bob.post('/api/auth/register', { email: 'bob-mp@example.com', password: 'password-1234' });
    assert.equal(regA.status, 201);
    assert.equal(regB.status, 201);

    const aPlan = await alice.post('/api/workspace/menu-plans', { name: 'Alice Private Plan' });
    const aPlanId = aPlan.json.menuPlan.id;

    // Bob cannot see, edit, duplicate, scale, or delete Alice's plan
    const bobList = await bob.get('/api/workspace/menu-plans');
    assert.equal(bobList.json.menuPlans.some((p) => p.id === aPlanId), false);
    assert.equal((await bob.patch(`/api/workspace/menu-plans/${aPlanId}`, { name: 'Hacked' })).status, 404);
    assert.equal((await bob.post(`/api/workspace/menu-plans/${aPlanId}/duplicate`, {})).status, 404);
    assert.equal((await bob.post(`/api/workspace/menu-plans/${aPlanId}/scale`, { kcal: 2000, p: 150 })).status, 404);
    assert.equal((await bob.del(`/api/workspace/menu-plans/${aPlanId}`)).status, 404);

    // Spoofed workspaceId returns 403
    const spoofed = await alice.post('/api/workspace/menu-plans', {
      name: 'Spoof',
      workspaceId: regB.json.workspace.id
    });
    assert.equal(spoofed.status, 403);
  } finally {
    db.close();
  }
});
