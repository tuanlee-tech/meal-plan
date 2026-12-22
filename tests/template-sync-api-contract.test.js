'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

async function loadTestDeps() {
  const [{ createSqliteD1Database }, { handleApiRequest }, { SYSTEM_TEMPLATE }] = await Promise.all([
    import('./helpers/sqlite-d1-adapter.mjs'),
    import('../functions/_lib/router.mjs'),
    import('../functions/_lib/template.mjs')
  ]);
  return { createSqliteD1Database, handleApiRequest, SYSTEM_TEMPLATE };
}

function makeNewerTemplate(baseTemplate) {
  const next = JSON.parse(JSON.stringify(baseTemplate));
  next.version = '9.0';
  next.foodItems.push(
    {
      id: 'ca_hoi_new',
      name: 'Cá hồi phi lê',
      cat: 'Đạm & Trứng',
      macroRole: 'protein',
      baseQty: 100,
      baseUnit: 'g',
      kcal: 208,
      p: 20,
      c: 0,
      f: 13,
      shopId: 'ca_hoi_new',
      store: 'kfm',
      packSize: 300,
      packUnit: 'g',
      packLabel: '1 khay 300g',
      packPrice: 145000,
      isPantry: false,
      estimated: false,
      img: ''
    },
    {
      id: 'bo_hat_new',
      name: 'Bơ hạt hạnh nhân',
      cat: 'Đồ khô & Gia vị',
      macroRole: 'fat',
      baseQty: 15,
      baseUnit: 'g',
      kcal: 95,
      p: 3,
      c: 3,
      f: 8,
      shopId: null,
      store: 'pantry',
      packSize: 250,
      packUnit: 'g',
      packLabel: '1 hũ 250g',
      packPrice: 120000,
      isPantry: true,
      estimated: false,
      img: ''
    }
  );
  next.menuPlans.push({
    id: 'keto_new',
    name: 'Keto Nhẹ',
    fullName: 'Thực đơn Keto Nhẹ 7 ngày',
    subtitle: 'Ít tinh bột, giàu đạm và chất béo tốt',
    tone: 'sky',
    heroImg: '',
    highlights: ['Mới thêm ở v9.0'],
    mealPlan: next.days.map((d) => ({
      id: d.id,
      short: d.short,
      label: d.label,
      tag: 'Keto',
      meals: [
        {
          type: 'Trưa',
          title: 'Cá hồi & ức gà áp chảo',
          method: 'Áp chảo',
          imgKey: 'chicken',
          items: [
            { foodId: 'uc_ga', qty: 100, name: 'Ức gà (100g)', kcal: 165, p: 31, c: 0, f: 3.6 },
            { foodId: 'ca_hoi_new', qty: 150, name: 'Cá hồi (150g)', kcal: 312, p: 30, c: 0, f: 19.5 }
          ]
        }
      ]
    })),
    prepSteps: [
      { id: 'k1', time: '00–10 phút', title: 'Sơ chế cá hồi', bullets: ['Lau khô cá hồi', 'Ướp muối tiêu'], tip: 'Giữ lạnh ngay.' }
    ]
  });
  return next;
}

function makeClient(handleApiRequest, envRef, baseUrl = 'https://meal-plan.test') {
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
    const res = await handleApiRequest(req, envRef);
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

test('unauthenticated requests to template-sync and reset endpoints return 401', async () => {
  const { createSqliteD1Database, handleApiRequest, SYSTEM_TEMPLATE } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, { DB: db, SYSTEM_TEMPLATE });
    assert.equal((await client.get('/api/workspace/template-diff')).status, 401);
    assert.equal((await client.post('/api/workspace/template/import', {})).status, 401);
    assert.equal((await client.post('/api/workspace/template/restore-menu-plan', { templateMenuPlanId: 'com_nha', confirm: true })).status, 401);
    assert.equal((await client.post('/api/workspace/reset', { confirm: true, confirmText: 'RESET' })).status, 401);
  } finally {
    db.close();
  }
});

test('selective import, single-plan restore, full workspace reset, and cross-user isolation on SQLite/D1', async () => {
  const { createSqliteD1Database, handleApiRequest, SYSTEM_TEMPLATE } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const env = { DB: db, SYSTEM_TEMPLATE };
    const userA = makeClient(handleApiRequest, env);
    const userB = makeClient(handleApiRequest, env);

    const regA = await userA.post('/api/auth/register', { email: 'sync-a@example.com', password: 'password-1234' });
    const regB = await userB.post('/api/auth/register', { email: 'sync-b@example.com', password: 'password-1234' });
    assert.equal(regA.status, 201);
    assert.equal(regB.status, 201);
    const origVersion = regA.json.workspace.templateVersion;

    // Customize User A: edit uc_ga, add custom food, add custom menu plan, add ad-hoc item
    const editFood = await userA.patch('/api/workspace/foods/uc_ga', { name: 'Ức gà hữu cơ (đã sửa)', packPrice: 77000 });
    assert.equal(editFood.status, 200);
    const customFood = (await userA.post('/api/workspace/foods', {
      name: 'Hạt chia hữu cơ',
      cat: 'Đồ khô & Gia vị',
      macroRole: 'fat',
      baseQty: 15,
      baseUnit: 'g',
      kcal: 73,
      p: 2.5,
      c: 6,
      f: 4.5,
      packSize: 200,
      packUnit: 'g',
      packLabel: '1 túi 200g',
      packPrice: 95000,
      store: 'pantry',
      isPantry: true
    })).json.food;
    const customPlan = (await userA.post('/api/workspace/menu-plans', { name: 'Custom Plan' })).json.menuPlan;
    const adhocItem = (await userA.post('/api/workspace/adhoc-items', {
      name: 'Giấy nến',
      cat: 'Khác',
      qtyLabel: '1 cuộn',
      estimatedPrice: 30000,
      store: 'supermarket',
      scopeType: 'trip',
      tripId: 'trip1'
    })).json.adhocItem;

    // Upgrade System Template to v9.0
    env.SYSTEM_TEMPLATE = makeNewerTemplate(SYSTEM_TEMPLATE);

    // 1. Diff detects lag & newly added Food Items / Menu Plans
    const diffRes = await userA.get('/api/workspace/template-diff');
    assert.equal(diffRes.status, 200);
    assert.equal(diffRes.json.hasUpdate, true);
    assert.equal(diffRes.json.workspaceVersion, origVersion);
    assert.equal(diffRes.json.latestVersion, '9.0');
    assert.ok(diffRes.json.newFoodItems.some((f) => f.id === 'ca_hoi_new'));
    assert.ok(diffRes.json.newFoodItems.some((f) => f.id === 'bo_hat_new'));
    assert.ok(diffRes.json.newMenuPlans.some((m) => m.id === 'keto_new'));

    // Cross-user spoof check
    assert.equal((await userB.post('/api/workspace/template/import', { workspaceId: regA.json.workspace.id, foodIds: ['bo_hat_new'] })).status, 403);
    assert.equal((await userB.post('/api/workspace/template/restore-menu-plan', { userId: regA.json.user.id, templateMenuPlanId: 'com_nha', confirm: true })).status, 403);
    assert.equal((await userB.post('/api/workspace/reset', { workspaceId: regA.json.workspace.id, confirm: true, confirmText: 'RESET' })).status, 403);

    // 2. Selective import of bo_hat_new + keto_new (auto-imports ca_hoi_new dependency)
    const imp = await userA.post('/api/workspace/template/import', {
      foodIds: ['bo_hat_new'],
      menuPlanIds: ['keto_new'],
      acknowledgeVersion: true
    });
    assert.equal(imp.status, 200);
    assert.equal(imp.json.templateVersion, '9.0');
    assert.equal(imp.json.workspace.templateVersion, '9.0');
    assert.ok(imp.json.autoImportedDependencyFoodIds.includes('ca_hoi_new'));

    const wsA = imp.json.workspace;
    // User's edited uc_ga and custom items are untouched
    assert.equal(wsA.data.foodItems.find((f) => f.id === 'uc_ga').name, 'Ức gà hữu cơ (đã sửa)');
    assert.equal(wsA.data.foodItems.find((f) => f.id === 'uc_ga').packPrice, 77000);
    assert.ok(wsA.data.foodItems.some((f) => f.id === customFood.id));
    assert.ok(wsA.data.foodItems.some((f) => f.id === 'bo_hat_new'));
    assert.ok(wsA.data.foodItems.some((f) => f.id === 'ca_hoi_new'));
    assert.ok(wsA.data.menuPlans.some((m) => m.id === customPlan.id));
    assert.ok(wsA.data.menuPlans.some((m) => m.sourceTemplateId === 'keto_new'));
    assert.ok(wsA.data.adhocItems.some((a) => a.id === adhocItem.id));

    // Diff now reports up to date
    const diffAfter = await userA.get('/api/workspace/template-diff');
    assert.equal(diffAfter.json.hasUpdate, false);

    // User B is unaffected by User A's import
    const diffB = await userB.get('/api/workspace/template-diff');
    assert.equal(diffB.json.hasUpdate, true);

    // 3. Single Menu Plan restore (requires confirm: true)
    assert.equal((await userA.post('/api/workspace/template/restore-menu-plan', { templateMenuPlanId: 'com_nha' })).status, 400);

    // Modify com_nha and bun_cuon
    await userA.patch('/api/workspace/menu-plans/com_nha', { name: 'Cơm Nhà Sửa' });
    await userA.patch('/api/workspace/menu-plans/bun_cuon', { name: 'Bún Cuốn Giữ Nguyên' });
    await userA.post('/api/workspace/menu-plans/com_nha/prep-steps', {
      time: '99 phút',
      title: 'Bước tự thêm',
      bullets: ['Sẽ bị xóa khi khôi phục']
    });
    const comNhaStepId = wsA.data.menuPlans.find((m) => m.id === 'com_nha').prepSteps[0].id;
    await userA.patch('/api/workspace/state', { checkedPrep: { [comNhaStepId]: true } });

    const restored = await userA.post('/api/workspace/template/restore-menu-plan', {
      templateMenuPlanId: 'com_nha',
      confirm: true
    });
    assert.equal(restored.status, 200);
    const rComNha = restored.json.workspace.data.menuPlans.find((m) => m.id === 'com_nha');
    assert.equal(rComNha.name, SYSTEM_TEMPLATE.menuPlans.find((m) => m.id === 'com_nha').name);
    assert.equal(rComNha.prepSteps.some((s) => s.title === 'Bước tự thêm'), false);
    assert.equal(restored.json.workspace.state.checkedPrep[comNhaStepId], undefined);
    // bun_cuon, custom plan, and ad-hoc item remain intact
    assert.equal(restored.json.workspace.data.menuPlans.find((m) => m.id === 'bun_cuon').name, 'Bún Cuốn Giữ Nguyên');
    assert.ok(restored.json.workspace.data.menuPlans.some((m) => m.id === customPlan.id));
    assert.ok(restored.json.workspace.data.adhocItems.some((a) => a.id === adhocItem.id));

    // 4. Full workspace reset (requires two-step confirm: true + confirmText: 'RESET')
    assert.equal((await userA.post('/api/workspace/reset', { confirm: true })).status, 400);
    assert.equal((await userA.post('/api/workspace/reset', { confirm: true, confirmText: 'WRONG' })).status, 400);

    const reset = await userA.post('/api/workspace/reset', { confirm: true, confirmText: 'RESET' });
    assert.equal(reset.status, 200);
    assert.equal(reset.json.reset, true);
    assert.equal(reset.json.templateVersion, '9.0');
    const resetWs = reset.json.workspace;
    assert.equal(resetWs.data.foodItems.find((f) => f.id === 'uc_ga').packPrice, SYSTEM_TEMPLATE.foodItems.find((f) => f.id === 'uc_ga').packPrice);
    assert.equal(resetWs.data.foodItems.some((f) => f.id === customFood.id), false);
    assert.equal(resetWs.data.menuPlans.some((m) => m.id === customPlan.id), false);
    assert.deepEqual(resetWs.data.adhocItems, []);
    assert.ok(resetWs.data.menuPlans.some((m) => m.id === 'keto_new'));
  } finally {
    db.close();
  }
});
