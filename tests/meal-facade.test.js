'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SYSTEM_TEMPLATE, NUTRITION_GUIDE, buildMenuShoppingItems } = require('../src/data.js');
const { createInMemoryWorkspaceRepository, createMealFacade } = require('../src/domain.js');

function createFacade(overrides = {}) {
  return createMealFacade({
    template: overrides.template || SYSTEM_TEMPLATE,
    nutritionGuide: NUTRITION_GUIDE,
    repository: overrides.repository || createInMemoryWorkspaceRepository(overrides.initialState || null),
    todayDayId: overrides.todayDayId || 'T2'
  });
}

test('MealFacade loads normalized System Template with zero DOM globals', () => {
  assert.equal(typeof document, 'undefined');
  assert.equal(typeof window, 'undefined');

  const facade = createFacade();
  assert.equal(facade.getTemplateVersion(), SYSTEM_TEMPLATE.version);
  assert.equal(facade.getFoodCount(), 61);
  assert.equal(facade.getMenuPresets().length, 4);
  assert.equal(facade.getStores().length, 3);
  assert.equal(facade.getShoppingTrips().length, 2);
  assert.equal(facade.getKitchenTimerPresets().length, 4);
  assert.equal(facade.getPantryStaples().length, 20);
  assert.equal(facade.getPrepViewModel().timerPresets.length, 4);
});

test('MealFacade computes baseline macro averages and updates targets cleanly', () => {
  const facade = createFacade();
  const menuVm = facade.getMenuViewModel();

  assert.ok(Math.abs(menuVm.weeklyAvg.kcal - 1742.7) < 0.5);
  assert.ok(Math.abs(menuVm.weeklyAvg.p - 140.7) < 0.5);

  const preview = facade.previewCustomTargets(2000, 155);
  assert.equal(preview.valid, true);
  assert.ok(preview.weeklyTotal > 0);

  const res = facade.setCustomTargets(2000, 155);
  assert.equal(res.ok, true);
  assert.equal(facade.getActiveTargets().isCustom, true);
  assert.equal(facade.getActiveTargets().kcal, 2000);
  assert.equal(facade.getActiveTargets().p, 155);

  // ADR-0002: updating Macro Target does NOT silently alter concrete Meal Entry quantities
  assert.ok(Math.abs(facade.getMenuViewModel().weeklyAvg.kcal - 1742.7) < 0.5);

  // Explicit scaling applies concrete quantities and supports undo
  const applied = facade.applyMacroScale(2000, 155, { saveTarget: true });
  assert.equal(applied.ok, true);
  assert.ok(applied.changedCount > 0);
  const scaledVm = facade.getMenuViewModel();
  assert.ok(Math.abs(scaledVm.weeklyAvg.kcal - 2000) <= 100);
  assert.ok(Math.abs(scaledVm.weeklyAvg.p - 155) <= 10);

  const undone = facade.undoLastMacroScale();
  assert.equal(undone.ok, true);
  assert.ok(Math.abs(facade.getMenuViewModel().weeklyAvg.kcal - 1742.7) < 0.5);

  facade.resetCustomTargets();
  assert.equal(facade.getActiveTargets().isCustom, false);
  assert.ok(Math.abs(facade.getMenuViewModel().weeklyAvg.kcal - 1742.7) < 0.5);
});

test('Pantry Staples derive from isPantry, exclude from Shopping List, and reflect price overrides', () => {
  const facade = createFacade();
  const shopVm = facade.getShopViewModel();
  const pantryIds = new Set(shopVm.pantryStaples.map((f) => f.id));

  assert.equal(shopVm.pantryStaples.length, 20);
  for (const f of shopVm.pantryStaples) {
    assert.equal(f.isPantry, true);
  }
  for (const item of shopVm.scopedAll) {
    assert.ok(!pantryIds.has(item.foodId));
  }

  facade.saveCatalogOverride('com_st25', {
    packPrice: 210000,
    packSize: 5000,
    packLabel: '1 túi gạo 5kg',
    store: 'pantry'
  });

  const updated = facade.getPantryStaples().find((f) => f.id === 'com_st25');
  assert.equal(updated.packPrice, 210000);
  assert.equal(updated.isOverridden, true);
});

test('FIFO Inventory carries Trip 1 surplus into Trip 2 and respects purchase overrides', () => {
  const facade = createFacade();

  // Find a packaged item used in both Trip 1 (T2-T4) and Trip 2 (T5-CN) with Trip 1 leftover
  facade.setShopScope('trip1');
  const trip1Vm = facade.getShopViewModel();
  const candidate = trip1Vm.scopedAll.find(
    (it) => !facade.isLooseWeightStore(it.store) && it.afterStock > 0 && it.futurePeriods.length > 0
  );
  assert.ok(candidate, 'expected at least one packaged item with Trip 1 surplus for Trip 2');

  // Before checking off Trip 1, Trip 2 still lists the item to buy
  facade.setShopScope('trip2');
  const before = facade.getShopViewModel();
  const inBuyBefore = before.scopedAll.find((it) => it.id === candidate.id);
  assert.ok(inBuyBefore, 'unbought Trip 1 item should still appear in Trip 2 toBuy');
  assert.match(inBuyBefore.shortNote, /Chưa mua ở Đợt 1/);

  // After checking off Trip 1, surplus carries forward via FIFO
  facade.toggleShopItem(candidate.checkKey);
  const after = facade.getShopViewModel();
  const inStockAfter = after.filteredInStock.find((it) => it.id === candidate.id);
  const inBuyAfter = after.scopedAll.find((it) => it.id === candidate.id);
  if (inStockAfter) {
    assert.equal(inStockAfter.activePrice, 0);
  } else {
    assert.ok(inBuyAfter && inBuyAfter.fromStock > 0, 'Trip 1 surplus should offset Trip 2 demand');
  }

  // Overriding Trip 1 purchased qty to 0 removes the carryover
  facade.savePurchaseOverride(candidate.checkKey, 0, 0);
  const zeroed = facade.getShopViewModel();
  const inBuyZeroed = zeroed.scopedAll.find((it) => it.id === candidate.id);
  assert.ok(inBuyZeroed);
  assert.equal(inBuyZeroed.fromStock, 0);
});

test('FIFO Inventory works across custom 3-trip schedule and custom loose-weight store', () => {
  const customDays = [
    { id: 'T2', short: 'T2', label: 'Thứ 2' },
    { id: 'T3', short: 'T3', label: 'Thứ 3' },
    { id: 'T4', short: 'T4', label: 'Thứ 4' },
    { id: 'T5', short: 'T5', label: 'Thứ 5' },
    { id: 'T6', short: 'T6', label: 'Thứ 6' },
    { id: 'T7', short: 'T7', label: 'Thứ 7' },
    { id: 'CN', short: 'CN', label: 'Chủ nhật' }
  ];
  const customStores = [
    { id: 'mart', label: 'Siêu thị', short: 'Siêu thị', tone: 'emerald', isLooseWeight: false, sortOrder: 1 },
    { id: 'wet', label: 'Chợ sớm', short: 'Chợ', tone: 'sky', isLooseWeight: true, sortOrder: 2 }
  ];
  const customTrips = [
    { id: 't1', label: 'Chuyến 1', fullLabel: 'Chuyến 1 (T2 – T3)', days: ['T2', 'T3'], sortOrder: 1 },
    { id: 't2', label: 'Chuyến 2', fullLabel: 'Chuyến 2 (T4 – T5)', days: ['T4', 'T5'], sortOrder: 2 },
    { id: 't3', label: 'Chuyến 3', fullLabel: 'Chuyến 3 (T6 – CN)', days: ['T6', 'T7', 'CN'], sortOrder: 3 }
  ];
  const customFoods = [
    { id: 'chicken', name: 'Gà', cat: 'Đạm & Trứng', macroRole: 'protein', baseQty: 100, baseUnit: 'g', kcal: 110, p: 22, c: 0, f: 2, shopId: 's_ch', store: 'mart', packSize: 500, packUnit: 'g', packLabel: '1 khay 500g', packPrice: 50000, isPantry: false, estimated: false, img: '' },
    { id: 'shrimp', name: 'Tôm', cat: 'Đạm & Trứng', macroRole: 'protein', baseQty: 100, baseUnit: 'g', kcal: 95, p: 21, c: 0, f: 1, shopId: 's_sh', store: 'wet', packSize: 100, packUnit: 'g', packLabel: '100g', packPrice: 20000, isPantry: false, estimated: false, img: '' }
  ];
  const customFoodMap = Object.fromEntries(customFoods.map((f) => [f.id, f]));
  const mealPlan = [
    { id: 'T2', short: 'T2', label: 'Thứ 2', meals: [{ type: 'Trưa', title: 'M1', imgKey: 'a', items: [{ foodId: 'chicken', qty: 200, name: 'Gà', kcal: 220, p: 44, c: 0, f: 4 }, { foodId: 'shrimp', qty: 150, name: 'Tôm', kcal: 142.5, p: 31.5, c: 0, f: 1.5 }] }] },
    { id: 'T3', short: 'T3', label: 'Thứ 3', meals: [] },
    { id: 'T4', short: 'T4', label: 'Thứ 4', meals: [{ type: 'Trưa', title: 'M2', imgKey: 'a', items: [{ foodId: 'chicken', qty: 200, name: 'Gà', kcal: 220, p: 44, c: 0, f: 4 }] }] },
    { id: 'T5', short: 'T5', label: 'Thứ 5', meals: [] },
    { id: 'T6', short: 'T6', label: 'Thứ 6', meals: [{ type: 'Trưa', title: 'M3', imgKey: 'a', items: [{ foodId: 'chicken', qty: 100, name: 'Gà', kcal: 110, p: 22, c: 0, f: 2 }, { foodId: 'shrimp', qty: 100, name: 'Tôm', kcal: 95, p: 21, c: 0, f: 1 }] }] },
    { id: 'T7', short: 'T7', label: 'Thứ 7', meals: [] },
    { id: 'CN', short: 'CN', label: 'Chủ nhật', meals: [] }
  ];
  const shoppingItems = buildMenuShoppingItems(mealPlan, {
    foodMap: customFoodMap,
    dayIds: customDays.map((d) => d.id),
    stores: customStores
  });

  const customTemplate = {
    version: 'test-1',
    defaultTargets: { kcal: 1750, p: 145, c: 165, f: 60 },
    macroTargetPresets: SYSTEM_TEMPLATE.macroTargetPresets,
    days: customDays,
    foodCategories: ['Đạm & Trứng'],
    stores: customStores,
    shoppingTrips: customTrips,
    kitchenTimerPresets: [{ id: 'tp1', seconds: 300, short: "5'", label: "Timer 5'", sortOrder: 1 }],
    media: { mealImages: { a: 'x.webp' }, itemImages: {} },
    foodItems: customFoods,
    menuPlans: [{ id: 'plan1', name: 'Plan 1', fullName: 'Plan 1', subtitle: '', tone: 'emerald', heroImg: '', highlights: [], mealPlan, shoppingItems, prepSteps: [] }]
  };

  const facade = createFacade({ template: customTemplate });
  facade.setShopScope('t1');
  const t1 = facade.getShopViewModel();
  const chickenT1 = t1.scopedAll.find((i) => i.foodId === 'chicken');
  const shrimpT1 = t1.scopedAll.find((i) => i.foodId === 'shrimp');
  assert.equal(chickenT1.plannedQty, 500);
  assert.equal(chickenT1.activePrice, 50000);
  assert.equal(shrimpT1.plannedQty, 150);
  assert.equal(shrimpT1.activePrice, 30000);

  // Mark chicken bought in Chuyến 1 (500g pack covers 200g T2 + 200g T4 + 100g T6)
  facade.toggleShopItem(chickenT1.checkKey);

  facade.setShopScope('t2');
  const t2 = facade.getShopViewModel();
  assert.equal(t2.isLaterTrip, true);
  assert.equal(t2.previousTripLabel, 'Chuyến 1');
  const chickenT2 = t2.filteredInStock.find((i) => i.foodId === 'chicken');
  assert.ok(chickenT2);
  assert.equal(chickenT2.beforeStock, 300);
  assert.equal(chickenT2.afterStock, 100);
  assert.equal(chickenT2.activePrice, 0);

  facade.setShopScope('t3');
  const t3 = facade.getShopViewModel();
  const chickenT3 = t3.filteredInStock.find((i) => i.foodId === 'chicken');
  const shrimpT3 = t3.scopedAll.find((i) => i.foodId === 'shrimp');
  assert.ok(chickenT3);
  assert.equal(chickenT3.beforeStock, 100);
  assert.equal(chickenT3.afterStock, 0);
  assert.equal(shrimpT3.plannedQty, 100);
  assert.equal(shrimpT3.activePrice, 20000);
});

test('resetWeek clears only active Menu Plan check-offs and keeps overrides and macro targets', () => {
  const facade = createFacade();

  facade.setActiveMenu('com_nha');
  const comKey = facade.getShopViewModel().scopedAll[0].checkKey;
  facade.toggleShopItem(comKey);
  facade.savePurchaseOverride(comKey, 100, 15000);
  facade.saveCatalogOverride('uc_ga', { packPrice: 58000, packSize: 500, packLabel: '1 khay 500g', store: 'kfm' });
  facade.setCustomTargets(2000, 155);

  facade.setActiveMenu('bun_cuon');
  const bunKey = facade.getShopViewModel().scopedAll[0].checkKey;
  facade.toggleShopItem(bunKey);

  // Reset while on bun_cuon
  facade.resetWeek();

  assert.equal(facade.getState().checkedShop[bunKey], undefined);
  assert.equal(facade.getState().checkedShop[comKey], true);
  assert.equal(facade.getState().purchasedOverrides[comKey].qty, 100);
  assert.equal(facade.getState().catalogOverrides.uc_ga.packPrice, 58000);
  assert.deepEqual(facade.getState().customTargets, { kcal: 2000, p: 155 });
});
