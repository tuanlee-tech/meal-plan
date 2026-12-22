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

const VALID_STEP = {
  time: '00–10 phút',
  title: 'Sơ chế rau xanh',
  bullets: ['Rửa sạch rau cải thìa', 'Để ráo nước trước khi cất hộp'],
  tip: 'Lót giấy ăn đáy hộp để giữ tươi 4 ngày.'
};

const VALID_TIMER = {
  short: '15p',
  label: 'Hấp khoai tây (15 phút)',
  seconds: 900
};

test('unauthenticated requests to prep-steps and timer-presets return 401', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    assert.equal((await client.get('/api/workspace/menu-plans/com_nha/prep-steps')).status, 401);
    assert.equal((await client.post('/api/workspace/menu-plans/com_nha/prep-steps', VALID_STEP)).status, 401);
    assert.equal((await client.put('/api/workspace/menu-plans/com_nha/prep-steps/reorder', { stepIds: [] })).status, 401);
    assert.equal((await client.put('/api/workspace/menu-plans/com_nha/prep-steps/s1', VALID_STEP)).status, 401);
    assert.equal((await client.patch('/api/workspace/menu-plans/com_nha/prep-steps/s1', { title: 'x' })).status, 401);
    assert.equal((await client.del('/api/workspace/menu-plans/com_nha/prep-steps/s1')).status, 401);

    assert.equal((await client.get('/api/workspace/timer-presets')).status, 401);
    assert.equal((await client.post('/api/workspace/timer-presets', VALID_TIMER)).status, 401);
    assert.equal((await client.put('/api/workspace/timer-presets/reorder', { presetIds: [] })).status, 401);
    assert.equal((await client.put('/api/workspace/timer-presets/t1', VALID_TIMER)).status, 401);
    assert.equal((await client.patch('/api/workspace/timer-presets/t1', { short: '1p' })).status, 401);
    assert.equal((await client.del('/api/workspace/timer-presets/t1')).status, 401);
  } finally {
    db.close();
  }
});

test('Prep Steps CRUD, reorder, duplicate carryover, and delete cleanup persist in SQLite/D1', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    const reg = await client.post('/api/auth/register', { email: 'prep@example.com', password: 'password-1234' });
    assert.equal(reg.status, 201);
    const plans = reg.json.workspace.data.menuPlans;
    const defaultPlanId = plans[0].id;
    const secondPlanId = plans[1].id;

    // Unknown planId -> 404
    assert.equal((await client.get('/api/workspace/menu-plans/no_such_plan/prep-steps')).status, 404);

    // Validation errors -> 400
    for (const bad of [
      { ...VALID_STEP, time: '  ' },
      { ...VALID_STEP, title: '' },
      { ...VALID_STEP, bullets: [] },
      { ...VALID_STEP, bullets: ['   '] }
    ]) {
      const res = await client.post(`/api/workspace/menu-plans/${defaultPlanId}/prep-steps`, bad);
      assert.equal(res.status, 400);
      assert.equal(res.json.code, 'VALIDATION_ERROR');
      assert.ok(res.json.fieldErrors);
    }

    // List baseline steps
    const initialList = await client.get(`/api/workspace/menu-plans/${defaultPlanId}/prep-steps`);
    assert.equal(initialList.status, 200);
    const initialCount = initialList.json.prepSteps.length;
    assert.ok(initialCount > 0);

    // Create new step
    const created = await client.post(`/api/workspace/menu-plans/${defaultPlanId}/prep-steps`, VALID_STEP);
    assert.equal(created.status, 201);
    const newStep = created.json.prepStep;
    assert.ok(newStep.id);
    assert.equal(newStep.title, VALID_STEP.title);
    assert.equal(created.json.workspace.data.menuPlans.find((m) => m.id === defaultPlanId).prepSteps.length, initialCount + 1);

    // PUT update
    const updated = await client.put(`/api/workspace/menu-plans/${defaultPlanId}/prep-steps/${newStep.id}`, {
      ...VALID_STEP,
      title: 'Rửa và cắt rau củ',
      tip: ''
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.prepStep.title, 'Rửa và cắt rau củ');
    assert.equal(updated.json.prepStep.tip, '');

    // PATCH partial update
    const patched = await client.patch(`/api/workspace/menu-plans/${defaultPlanId}/prep-steps/${newStep.id}`, {
      time: '00–12 phút'
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.json.prepStep.time, '00–12 phút');
    assert.equal(patched.json.prepStep.title, 'Rửa và cắt rau củ');

    // Reorder: move newStep to index 0
    const allIds = patched.json.workspace.data.menuPlans.find((m) => m.id === defaultPlanId).prepSteps.map((s) => s.id);
    assert.equal((await client.put(`/api/workspace/menu-plans/${defaultPlanId}/prep-steps/reorder`, { stepIds: [allIds[0]] })).status, 400);
    assert.equal((await client.put(`/api/workspace/menu-plans/${defaultPlanId}/prep-steps/reorder`, { stepIds: [allIds[0], allIds[0]] })).status, 400);

    const reversedIds = [newStep.id, ...allIds.filter((id) => id !== newStep.id)];
    const reordered = await client.put(`/api/workspace/menu-plans/${defaultPlanId}/prep-steps/reorder`, { stepIds: reversedIds });
    assert.equal(reordered.status, 200);
    assert.deepEqual(reordered.json.prepSteps.map((s) => s.id), reversedIds);

    // Mark check-offs on default plan and second plan
    const secondPlanStepId = reg.json.workspace.data.menuPlans[1].prepSteps[0].id;
    await client.patch('/api/workspace/state', {
      checkedPrep: {
        [newStep.id]: true,
        [`${secondPlanId}__${secondPlanStepId}`]: true
      }
    });

    // Duplicate default plan -> carries over copy of its prep steps (including newStep at index 0)
    const dupRes = await client.post(`/api/workspace/menu-plans/${defaultPlanId}/duplicate`, { name: 'Bản sao sơ chế' });
    assert.equal(dupRes.status, 201);
    const dupPlan = dupRes.json.menuPlan;
    assert.equal(dupPlan.prepSteps.length, initialCount + 1);
    assert.equal(dupPlan.prepSteps[0].title, 'Rửa và cắt rau củ');

    // Deleting a non-default plan cleans up its prep steps & checkedPrep
    await client.patch('/api/workspace/state', {
      checkedPrep: {
        [newStep.id]: true,
        [`${secondPlanId}__${secondPlanStepId}`]: true,
        [`${dupPlan.id}__${dupPlan.prepSteps[0].id}`]: true
      }
    });
    const delDup = await client.del(`/api/workspace/menu-plans/${dupPlan.id}`);
    assert.equal(delDup.status, 200);
    assert.equal(delDup.json.workspace.state.checkedPrep[`${dupPlan.id}__${dupPlan.prepSteps[0].id}`], undefined);
    assert.equal(delDup.json.workspace.state.checkedPrep[newStep.id], true);

    // Deleting a single prep step cleans up its checkedPrep entry
    const delStep = await client.del(`/api/workspace/menu-plans/${defaultPlanId}/prep-steps/${newStep.id}`);
    assert.equal(delStep.status, 200);
    assert.equal(delStep.json.workspace.state.checkedPrep[newStep.id], undefined);
    assert.equal(delStep.json.workspace.data.menuPlans.find((m) => m.id === defaultPlanId).prepSteps.length, initialCount);

    // Deleting the DEFAULT plan cleans up its unprefixed checkedPrep and promotes secondPlan's keys
    const defStepId = initialList.json.prepSteps.find((s) => s.id !== secondPlanStepId)?.id || initialList.json.prepSteps[0].id;
    await client.patch('/api/workspace/state', {
      checkedPrep: {
        [defStepId]: true,
        [`${secondPlanId}__${secondPlanStepId}`]: true
      }
    });
    const delDef = await client.del(`/api/workspace/menu-plans/${defaultPlanId}`);
    assert.equal(delDef.status, 200);
    assert.equal(delDef.json.workspace.state.checkedPrep[defStepId], undefined);
    assert.equal(delDef.json.workspace.state.checkedPrep[`${secondPlanId}__${secondPlanStepId}`], undefined);
    assert.equal(delDef.json.workspace.state.checkedPrep[secondPlanStepId], true);
  } finally {
    db.close();
  }
});

test('Kitchen Timer Presets CRUD, validation, reorder, and delete all persist in SQLite/D1', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const client = makeClient(handleApiRequest, db);
    const reg = await client.post('/api/auth/register', { email: 'timer@example.com', password: 'password-1234' });
    assert.equal(reg.status, 201);

    const list0 = await client.get('/api/workspace/timer-presets');
    assert.equal(list0.status, 200);
    const initialCount = list0.json.timerPresets.length;
    assert.ok(initialCount > 0);

    // Validation errors -> 400
    for (const bad of [
      { ...VALID_TIMER, short: '' },
      { ...VALID_TIMER, label: '  ' },
      { ...VALID_TIMER, seconds: 0 },
      { ...VALID_TIMER, seconds: -10 },
      { ...VALID_TIMER, seconds: 90000 },
      { ...VALID_TIMER, seconds: 12.5 }
    ]) {
      const res = await client.post('/api/workspace/timer-presets', bad);
      assert.equal(res.status, 400);
      assert.equal(res.json.code, 'VALIDATION_ERROR');
    }

    // Create
    const created = await client.post('/api/workspace/timer-presets', VALID_TIMER);
    assert.equal(created.status, 201);
    const preset = created.json.timerPreset;
    assert.ok(preset.id.startsWith('timer_'));
    assert.equal(preset.seconds, 900);

    // PUT update
    const updated = await client.put(`/api/workspace/timer-presets/${preset.id}`, {
      short: '20p',
      label: 'Nướng nồi chiên (20 phút)',
      seconds: 1200
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.timerPreset.short, '20p');
    assert.equal(updated.json.timerPreset.seconds, 1200);

    // PATCH partial update
    const patched = await client.patch(`/api/workspace/timer-presets/${preset.id}`, { short: '20 phút' });
    assert.equal(patched.status, 200);
    assert.equal(patched.json.timerPreset.short, '20 phút');
    assert.equal(patched.json.timerPreset.seconds, 1200);

    // Reorder: move new preset to first
    const allIds = patched.json.workspace.data.kitchenTimerPresets.map((p) => p.id);
    const reorderedIds = [preset.id, ...allIds.filter((id) => id !== preset.id)];
    assert.equal((await client.put('/api/workspace/timer-presets/reorder', { presetIds: [preset.id] })).status, 400);
    const reordered = await client.put('/api/workspace/timer-presets/reorder', { presetIds: reorderedIds });
    assert.equal(reordered.status, 200);
    assert.deepEqual(reordered.json.timerPresets.map((p) => p.id), reorderedIds);

    // Delete all presets down to 0 without error
    for (const id of reorderedIds) {
      const del = await client.del(`/api/workspace/timer-presets/${id}`);
      assert.equal(del.status, 200);
    }
    const listEnd = await client.get('/api/workspace/timer-presets');
    assert.deepEqual(listEnd.json.timerPresets, []);
    assert.equal((await client.del(`/api/workspace/timer-presets/${preset.id}`)).status, 404);
  } finally {
    db.close();
  }
});

test('strict cross-user isolation protects Prep Steps and Kitchen Timer Presets', async () => {
  const { createSqliteD1Database, handleApiRequest } = await loadTestDeps();
  const db = createSqliteD1Database();
  try {
    const userA = makeClient(handleApiRequest, db);
    const userB = makeClient(handleApiRequest, db);

    const regA = await userA.post('/api/auth/register', { email: 'prep-a@example.com', password: 'password-1234' });
    const regB = await userB.post('/api/auth/register', { email: 'prep-b@example.com', password: 'password-1234' });
    assert.equal(regA.status, 201);
    assert.equal(regB.status, 201);

    const planAId = regA.json.workspace.data.menuPlans[0].id;
    const stepA = (await userA.post(`/api/workspace/menu-plans/${planAId}/prep-steps`, VALID_STEP)).json.prepStep;
    const timerA = (await userA.post('/api/workspace/timer-presets', VALID_TIMER)).json.timerPreset;

    // User B cannot spoof workspaceId/userId
    assert.equal((await userB.post('/api/workspace/timer-presets', { ...VALID_TIMER, workspaceId: regA.json.workspace.id })).status, 403);
    assert.equal((await userB.post(`/api/workspace/menu-plans/${planAId}/prep-steps`, { ...VALID_STEP, userId: regA.json.user.id })).status, 403);

    // User B cannot edit or delete User A's step or timer preset
    assert.equal((await userB.patch(`/api/workspace/menu-plans/${planAId}/prep-steps/${stepA.id}`, { title: 'hack' })).status, 404);
    assert.equal((await userB.del(`/api/workspace/menu-plans/${planAId}/prep-steps/${stepA.id}`)).status, 404);
    assert.equal((await userB.patch(`/api/workspace/timer-presets/${timerA.id}`, { short: 'hack' })).status, 404);
    assert.equal((await userB.del(`/api/workspace/timer-presets/${timerA.id}`)).status, 404);

    // User A's data untouched
    assert.ok((await userA.get('/api/workspace/timer-presets')).json.timerPresets.some((p) => p.id === timerA.id));
    assert.ok((await userA.get(`/api/workspace/menu-plans/${planAId}/prep-steps`)).json.prepSteps.some((s) => s.id === stepA.id));
  } finally {
    db.close();
  }
});
