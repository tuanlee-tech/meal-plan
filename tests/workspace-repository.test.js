'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SYSTEM_TEMPLATE, NUTRITION_GUIDE } = require('../src/data.js');
const {
  createLocalStorageWorkspaceRepository,
  createInMemoryWorkspaceRepository,
  createMealFacade
} = require('../src/domain.js');

function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    dump: () => Object.fromEntries(map.entries())
  };
}

test('createLocalStorageWorkspaceRepository returns null when storage is empty', () => {
  const repo = createLocalStorageWorkspaceRepository({ storage: makeStorage() });
  assert.equal(repo.load(), null);
});

test('createLocalStorageWorkspaceRepository persists to v7 key and loads it back', () => {
  const storage = makeStorage();
  const repo = createLocalStorageWorkspaceRepository({ storage });
  const sample = { activeTab: 'menu', activeMenuId: 'bun_cuon', darkMode: true, checkedShop: { a: true } };

  repo.save(sample);
  assert.ok(storage.getItem('meal_plan_vn_v7'));
  assert.deepEqual(repo.load(), sample);
});

test('createLocalStorageWorkspaceRepository migrates Phase 1 v6 state when v7 is absent', () => {
  const storage = makeStorage({
    meal_plan_vn_v6: JSON.stringify({
      darkMode: true,
      activeTab: 'menu',
      activeDay: 'T4',
      obsoleteKey: 123
    })
  });
  const repo = createLocalStorageWorkspaceRepository({ storage });
  assert.deepEqual(repo.load(), {
    darkMode: true,
    activeTab: 'menu',
    activeDay: 'T4'
  });
});

test('createLocalStorageWorkspaceRepository prefers v7 over v6 when both exist', () => {
  const storage = makeStorage({
    meal_plan_vn_v6: JSON.stringify({ darkMode: true, activeTab: 'guide', activeDay: 'CN' }),
    meal_plan_vn_v7: JSON.stringify({ darkMode: false, activeTab: 'prep', activeDay: 'T2' })
  });
  const repo = createLocalStorageWorkspaceRepository({ storage });
  assert.deepEqual(repo.load(), { darkMode: false, activeTab: 'prep', activeDay: 'T2' });
});

test('createLocalStorageWorkspaceRepository returns null on corrupted JSON without throwing', () => {
  const storage = makeStorage({ meal_plan_vn_v7: '{not-valid-json' });
  const repo = createLocalStorageWorkspaceRepository({ storage });
  assert.equal(repo.load(), null);
});

test('createMealFacade reads and persists exclusively through WorkspaceRepository without DOM', () => {
  assert.equal(typeof document, 'undefined');
  assert.equal(typeof window, 'undefined');
  assert.equal(typeof localStorage, 'undefined');

  const events = [];
  const inner = createInMemoryWorkspaceRepository({
    activeMenuId: 'com_nha',
    checkedShop: {}
  });
  const spyRepo = {
    load() {
      events.push({ op: 'load' });
      return inner.load();
    },
    save(nextState) {
      events.push({ op: 'save', editingCatalogId: nextState.editingCatalogId, state: nextState });
      inner.save(nextState);
    }
  };

  const facade = createMealFacade({
    template: SYSTEM_TEMPLATE,
    nutritionGuide: NUTRITION_GUIDE,
    repository: spyRepo,
    todayDayId: 'T2'
  });

  assert.equal(events.filter((e) => e.op === 'load').length, 1);

  facade.setActiveMenu('bun_cuon');
  facade.toggleShopItem('bun_cuon__trip1_p1', 'Ức gà');
  facade.setEditingCatalogId('uc_ga');
  facade.saveCatalogOverride('uc_ga', { packPrice: 55000, packSize: 500, packLabel: '1 khay 500g', store: 'kfm' });
  facade.setCustomTargets(2000, 155);
  facade.resetWeek();

  const saves = events.filter((e) => e.op === 'save');
  assert.equal(saves.length, 5);
  for (const s of saves) {
    assert.equal(s.editingCatalogId, null, 'editingCatalogId must be stripped to null before persisting');
  }
  const latest = inner.load();
  assert.equal(latest.activeMenuId, 'bun_cuon');
  assert.deepEqual(latest.customTargets, { kcal: 2000, p: 155 });
  assert.equal(latest.catalogOverrides.uc_ga.packPrice, 55000);
  assert.deepEqual(latest.checkedShop, {});
});
