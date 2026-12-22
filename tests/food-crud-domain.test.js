'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SYSTEM_TEMPLATE, NUTRITION_GUIDE } = require('../src/data.js');
const { createInMemoryWorkspaceRepository, createMealFacade } = require('../src/domain.js');

function makeFacade() {
  return createMealFacade({
    template: JSON.parse(JSON.stringify(SYSTEM_TEMPLATE)),
    nutritionGuide: NUTRITION_GUIDE,
    repository: createInMemoryWorkspaceRepository(),
    mode: 'local',
    todayDayId: 'T2'
  });
}

const CUSTOM_SALMON = {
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
  img: ''
};

test('createFoodItem validates inputs and adds regular and Pantry Staple items', () => {
  const facade = makeFacade();
  assert.equal(typeof document, 'undefined');

  assert.equal(facade.createFoodItem({ ...CUSTOM_SALMON, name: '' }).ok, false);
  assert.equal(facade.createFoodItem({ ...CUSTOM_SALMON, kcal: -5 }).ok, false);
  assert.equal(facade.createFoodItem({ ...CUSTOM_SALMON, macroRole: 'unknown' }).ok, false);
  assert.equal(facade.createFoodItem({ ...CUSTOM_SALMON, isPantry: false, store: 'pantry' }).ok, false);

  const created = facade.createFoodItem(CUSTOM_SALMON);
  assert.equal(created.ok, true);
  assert.equal(created.food.img, '');
  assert.equal(facade.getFoodCount(), 62);
  assert.equal(facade.getCatalogViewModel().activeCount, 62);

  const pantryCreated = facade.createFoodItem({
    ...CUSTOM_SALMON,
    name: 'Mật ong rừng',
    cat: 'Đồ khô & Gia vị',
    macroRole: 'carb',
    store: 'pantry',
    isPantry: true
  });
  assert.equal(pantryCreated.ok, true);
  assert.equal(facade.getPantryStaples().length, 21);
  assert.ok(facade.getPantryStaples().some((f) => f.id === pantryCreated.food.id));

  // Built-in image list includes neutral icon option and unique .webp paths
  const mediaOptions = facade.getBuiltInFoodImages();
  assert.ok(mediaOptions.length >= 20);
  assert.equal(mediaOptions[0].img, '');
});

test('updateFoodItem immediately recalculates Meals, Shopping List, FIFO Inventory, and clears overrides', () => {
  const facade = makeFacade();

  facade.saveCatalogOverride('uc_ga', { packPrice: 99000, packSize: 500, packLabel: 'Override cũ', store: 'kfm' });
  assert.equal(facade.getOverrideCount(), 1);

  const beforeAvg = facade.getMenuViewModel().weeklyAvg.kcal;
  const res = facade.updateFoodItem('uc_ga', {
    name: 'Ức gà hữu cơ',
    kcal: 206, // +100 kcal per 100g over baseline 106
    p: 30,
    packSize: 100,
    packPrice: 18000,
    packLabel: '100g',
    store: 'market' // switches from packaged kfm to loose-weight market!
  }, { partial: true });

  assert.equal(res.ok, true);
  assert.equal(facade.getOverrideCount(), 0, 'stale catalogOverride must be cleared after editing Food Item');

  const afterAvg = facade.getMenuViewModel().weeklyAvg.kcal;
  assert.ok(afterAvg > beforeAvg + 50, `weeklyAvg kcal should increase immediately (${beforeAvg} -> ${afterAvg})`);

  facade.setShopScope('trip1');
  const trip1Item = facade.getShopViewModel().scopedAll.find((it) => it.foodId === 'uc_ga');
  assert.ok(trip1Item);
  assert.equal(trip1Item.name, 'Ức gà hữu cơ');
  assert.equal(trip1Item.store, 'market');
  assert.equal(trip1Item.packPrice, 18000);
  assert.equal(trip1Item.plannedQty, trip1Item.need, 'switching to loose-weight store should buy exact need');
});

test('toggleFoodPantry moves Food Item between Shopping List and Pantry Staples immediately', () => {
  const facade = makeFacade();
  assert.ok(facade.getShopViewModel().scopedAll.some((i) => i.foodId === 'uc_ga'));
  assert.equal(facade.getPantryStaples().some((f) => f.id === 'uc_ga'), false);

  const res1 = facade.toggleFoodPantry('uc_ga');
  assert.equal(res1.ok, true);
  assert.equal(res1.food.isPantry, true);
  assert.equal(facade.getShopViewModel().scopedAll.some((i) => i.foodId === 'uc_ga'), false);
  assert.equal(facade.getPantryStaples().some((f) => f.id === 'uc_ga'), true);

  const res2 = facade.toggleFoodPantry('uc_ga');
  assert.equal(res2.ok, true);
  assert.equal(res2.food.isPantry, false);
  assert.equal(facade.getShopViewModel().scopedAll.some((i) => i.foodId === 'uc_ga'), true);
  assert.equal(facade.getPantryStaples().some((f) => f.id === 'uc_ga'), false);
});

test('safe delete blocks referenced items, supports archiving, replacement deletion, and deletes unreferenced items', () => {
  const facade = makeFacade();

  const refs = facade.getFoodReferences('uc_ga');
  assert.ok(refs.totalEntries > 0);
  assert.ok(refs.references.length > 0);

  const blocked = facade.deleteFoodItem('uc_ga');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, 'FOOD_ITEM_REFERENCED');
  assert.ok(facade.getFoodById('uc_ga'));

  // Archive moves out of active catalog view while preserving meal macros
  const beforeKcal = facade.getMenuViewModel().weeklyAvg.kcal;
  const archived = facade.archiveFoodItem('uc_ga', true);
  assert.equal(archived.ok, true);
  assert.equal(facade.getCatalogViewModel().archivedCount, 1);
  assert.equal(facade.getCatalogViewModel().foods.some((f) => f.id === 'uc_ga'), false);
  assert.equal(facade.getMenuViewModel().weeklyAvg.kcal, beforeKcal);

  facade.setCatalogFilter('Đã lưu trữ');
  assert.equal(facade.getCatalogViewModel().foods.length, 1);
  assert.equal(facade.getCatalogViewModel().foods[0].id, 'uc_ga');

  // Create custom replacement with neutral icon (img: '')
  const salmon = facade.createFoodItem(CUSTOM_SALMON).food;
  const replaced = facade.deleteFoodItem('uc_ga', { replaceWithFoodId: salmon.id });
  assert.equal(replaced.ok, true);
  assert.equal(facade.getFoodById('uc_ga'), null);

  const shopItem = facade.getShopViewModel().scopedAll.find((i) => i.foodId === salmon.id);
  assert.ok(shopItem);
  assert.equal(shopItem.img, '', 'explicit neutral icon img should remain empty string');

  // Unreferenced item deletes directly
  const extra = facade.createFoodItem({ ...CUSTOM_SALMON, name: 'Rong biển tươi' }).food;
  const deleted = facade.deleteFoodItem(extra.id);
  assert.equal(deleted.ok, true);
  assert.equal(facade.getFoodById(extra.id), null);
});
