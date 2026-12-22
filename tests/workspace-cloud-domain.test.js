'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SYSTEM_TEMPLATE, NUTRITION_GUIDE } = require('../src/data.js');
const {
  PERSISTED_WORKSPACE_STATE_KEYS,
  extractPersistedWorkspaceState,
  createCloudCacheStorage,
  createInMemoryWorkspaceRepository,
  createMealFacade
} = require('../src/domain.js');

function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

test('createCloudCacheStorage saves, loads, clears, and handles corrupted JSON', () => {
  const storage = makeStorage();
  const cache = createCloudCacheStorage({ storage });

  assert.equal(cache.load(), null);
  const payload = {
    user: { id: 'usr_1', email: 'a@example.com', displayName: 'Alice' },
    workspace: { id: 'ws_1', templateVersion: '1.0.0', state: { darkMode: true } }
  };
  cache.save(payload);
  assert.deepEqual(cache.load(), payload);

  cache.clear();
  assert.equal(cache.load(), null);

  storage.setItem('meal_plan_cloud_cache_v1', '{invalid-json');
  assert.equal(cache.load(), null);
});

test('extractPersistedWorkspaceState strips ephemeral UI fields and retains Phase 1 keys', () => {
  assert.ok(Array.isArray(PERSISTED_WORKSPACE_STATE_KEYS));
  const fullState = {
    activeTab: 'prep',
    activeMenuId: 'bun_cuon',
    checkedShop: { a: true },
    purchasedOverrides: { a: { qty: 200, price: 25000 } },
    catalogOverrides: { uc_ga: { packPrice: 55000 } },
    customTargets: { kcal: 2000, p: 155 },
    checkedPrep: { bun_cuon__s1: true },
    darkMode: true,
    searchQuery: 'tôm',
    catalogSearch: 'ức gà',
    catalogFilter: 'Đạm & Trứng',
    editingCatalogId: 'uc_ga'
  };

  const persisted = extractPersistedWorkspaceState(fullState);
  assert.equal(persisted.activeTab, 'prep');
  assert.equal(persisted.activeMenuId, 'bun_cuon');
  assert.equal(persisted.darkMode, true);
  assert.equal(persisted.searchQuery, undefined);
  assert.equal(persisted.catalogSearch, undefined);
  assert.equal(persisted.catalogFilter, undefined);
  assert.equal(persisted.editingCatalogId, undefined);
});

test('MealFacade in guest mode lets visitors browse without calling repository.save', () => {
  let saveCalls = 0;
  const repo = {
    load: () => null,
    save: () => { saveCalls += 1; }
  };

  const facade = createMealFacade({
    template: SYSTEM_TEMPLATE,
    nutritionGuide: NUTRITION_GUIDE,
    repository: repo,
    mode: 'guest',
    todayDayId: 'T2'
  });

  assert.equal(facade.getMode(), 'guest');
  assert.equal(facade.isReadOnly(), true);
  assert.equal(facade.getMenuPresets().length, 4);

  facade.setActiveMenu('bun_cuon');
  facade.setShopScope('week');
  facade.setTab('prep');
  facade.setTab('guide');
  assert.equal(facade.getGuideViewModel().articles.length, 6);
  assert.equal(saveCalls, 0);
});

test('hydrateWorkspace swaps between guest System Template and authenticated Personal Workspace', () => {
  const repo = createInMemoryWorkspaceRepository();
  const facade = createMealFacade({
    template: SYSTEM_TEMPLATE,
    nutritionGuide: NUTRITION_GUIDE,
    repository: repo,
    mode: 'guest',
    todayDayId: 'T2'
  });

  const clonedTemplate = JSON.parse(JSON.stringify(SYSTEM_TEMPLATE));
  clonedTemplate.foodItems[0].name = 'Ức gà Personal';

  facade.hydrateWorkspace({
    template: clonedTemplate,
    mode: 'authenticated',
    meta: { id: 'ws_abc', templateVersion: '1.0.0', updatedAt: '2026-12-22T06:00:00Z' },
    state: {
      activeMenuId: 'com_bo',
      checkedShop: { com_bo__trip1_p5: true },
      customTargets: { kcal: 2000, p: 155 },
      darkMode: true
    }
  });

  assert.equal(facade.getMode(), 'authenticated');
  assert.equal(facade.isReadOnly(), false);
  assert.equal(facade.getWorkspaceMeta().id, 'ws_abc');
  assert.equal(facade.getState().activeMenuId, 'com_bo');
  assert.equal(facade.getState().checkedShop.com_bo__trip1_p5, true);
  assert.equal(facade.getFoodById(clonedTemplate.foodItems[0].id).name, 'Ức gà Personal');

  // Sign-out back to guest mode restores System Template cleanly
  facade.hydrateWorkspace({
    template: SYSTEM_TEMPLATE,
    mode: 'guest',
    meta: null,
    state: { activeTab: 'shop', activeMenuId: 'com_nha' }
  });
  assert.equal(facade.getMode(), 'guest');
  assert.equal(facade.isReadOnly(), true);
  assert.equal(facade.getWorkspaceMeta(), null);
  assert.equal(facade.getState().activeMenuId, 'com_nha');
  assert.deepEqual(facade.getState().checkedShop, {});
});

test('restoreState rolls back state without triggering repository.save', () => {
  let saveCalls = 0;
  const repo = {
    load: () => null,
    save: () => { saveCalls += 1; }
  };

  const facade = createMealFacade({
    template: SYSTEM_TEMPLATE,
    nutritionGuide: NUTRITION_GUIDE,
    repository: repo,
    mode: 'authenticated',
    todayDayId: 'T2'
  });

  const before = facade.exportPersistedState();
  facade.toggleShopItem('trip1_p1');
  assert.equal(saveCalls, 1);
  assert.equal(facade.getState().checkedShop.trip1_p1, true);

  facade.restoreState(before);
  assert.equal(saveCalls, 1, 'restoreState must not trigger repository.save');
  assert.equal(facade.getState().checkedShop.trip1_p1, undefined);
});
