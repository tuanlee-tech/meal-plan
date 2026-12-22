'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('../src/data.js');

const VALID_MACRO_ROLES = new Set(['protein', 'carb', 'fat', 'dairy', 'fixed']);

test('SYSTEM_TEMPLATE encapsulates versioned baseline planning data', () => {
  const tpl = data.SYSTEM_TEMPLATE;
  assert.ok(tpl, 'SYSTEM_TEMPLATE should be exported');
  assert.equal(typeof tpl.version, 'string');
  assert.ok(tpl.version.length > 0, 'SYSTEM_TEMPLATE.version should be non-empty');

  assert.deepEqual(tpl.defaultTargets, { kcal: 1750, p: 145, c: 165, f: 60 });
  assert.ok(Array.isArray(tpl.macroTargetPresets) && tpl.macroTargetPresets.length >= 4);

  assert.equal(tpl.days.length, 7);
  assert.deepEqual(
    tpl.days.map((d) => d.id),
    ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
  );
  for (const d of tpl.days) {
    assert.equal(typeof d.short, 'string');
    assert.equal(typeof d.label, 'string');
  }

  assert.ok(Array.isArray(tpl.foodCategories) && tpl.foodCategories.length >= 5);

  assert.deepEqual(
    tpl.stores.map((s) => s.id),
    ['kfm', 'supermarket', 'market']
  );
  for (const s of tpl.stores) {
    assert.equal(typeof s.label, 'string');
    assert.equal(typeof s.short, 'string');
    assert.equal(typeof s.tone, 'string');
    assert.equal(typeof s.isLooseWeight, 'boolean');
    assert.equal(typeof s.sortOrder, 'number');
  }
  assert.equal(tpl.stores.find((s) => s.id === 'market').isLooseWeight, true);
  assert.equal(tpl.stores.find((s) => s.id === 'kfm').isLooseWeight, false);

  assert.deepEqual(
    tpl.shoppingTrips.map((t) => t.id),
    ['trip1', 'trip2']
  );
  assert.deepEqual(tpl.shoppingTrips[0].days, ['T2', 'T3', 'T4']);
  assert.deepEqual(tpl.shoppingTrips[1].days, ['T5', 'T6', 'T7', 'CN']);

  assert.equal(tpl.kitchenTimerPresets.length, 4);
  for (const p of tpl.kitchenTimerPresets) {
    assert.equal(typeof p.id, 'string');
    assert.ok(p.seconds > 0);
    assert.equal(typeof p.short, 'string');
    assert.equal(typeof p.label, 'string');
    assert.equal(typeof p.sortOrder, 'number');
  }

  assert.ok(tpl.media && typeof tpl.media.mealImages === 'object' && typeof tpl.media.itemImages === 'object');
  assert.equal(tpl.foodItems.length, 61);
  assert.equal(tpl.menuPlans.length, 4);
  for (const mp of tpl.menuPlans) {
    assert.equal(mp.mealPlan.length, 7);
    assert.ok(Array.isArray(mp.shoppingItems) && mp.shoppingItems.length > 0);
    assert.ok(Array.isArray(mp.prepSteps) && mp.prepSteps.length > 0);
  }
});

test('every Food Item has a valid macroRole and boolean isPantry', () => {
  const { foodItems } = data.SYSTEM_TEMPLATE;
  assert.equal(foodItems.length, 61);
  for (const food of foodItems) {
    assert.ok(
      VALID_MACRO_ROLES.has(food.macroRole),
      `Food Item "${food.id}" has invalid macroRole "${food.macroRole}"`
    );
    assert.equal(
      typeof food.isPantry,
      'boolean',
      `Food Item "${food.id}" must have boolean isPantry`
    );
  }
});

test('PANTRY_ITEMS is derived strictly from isPantry flag and excluded from shoppingItems', () => {
  const tpl = data.SYSTEM_TEMPLATE;
  const expectedPantry = tpl.foodItems.filter((f) => f.isPantry);
  assert.equal(expectedPantry.length, 20);
  assert.equal(data.PANTRY_ITEMS.length, expectedPantry.length);
  assert.deepEqual(
    data.PANTRY_ITEMS.map((f) => f.id),
    expectedPantry.map((f) => f.id)
  );

  const pantryIds = new Set(expectedPantry.map((f) => f.id));
  for (const plan of tpl.menuPlans) {
    for (const item of plan.shoppingItems) {
      assert.ok(
        !pantryIds.has(item.foodId),
        `Pantry Staple "${item.foodId}" should not appear in shoppingItems of "${plan.id}"`
      );
    }
  }
});

test('MacroEngine scales custom Food Items strictly via macroRole', () => {
  const customFoodItems = [
    { id: 'custom_salmon', name: 'Cá hồi', cat: 'Khác', baseQty: 100, baseUnit: 'g', kcal: 208, p: 20, c: 0, f: 13, macroRole: 'protein' },
    { id: 'custom_oats', name: 'Yến mạch', cat: 'Khác', baseQty: 100, baseUnit: 'g', kcal: 380, p: 13, c: 67, f: 7, macroRole: 'carb' },
    { id: 'custom_oil', name: 'Dầu hạt cải', cat: 'Khác', baseQty: 1, baseUnit: 'ml', kcal: 9, p: 0, c: 0, f: 1, macroRole: 'fat' },
    { id: 'custom_milk', name: 'Sữa hạt', cat: 'Khác', baseQty: 100, baseUnit: 'ml', kcal: 60, p: 3, c: 5, f: 3, macroRole: 'dairy' },
    { id: 'custom_greens', name: 'Rau cải xanh', cat: 'Khác', baseQty: 100, baseUnit: 'g', kcal: 25, p: 2, c: 4, f: 0.3, macroRole: 'fixed' }
  ];
  const customFoodMap = Object.fromEntries(customFoodItems.map((f) => [f.id, f]));

  const makeEntry = (foodId, qty, name) => {
    const f = customFoodMap[foodId];
    const r = qty / f.baseQty;
    return { foodId, qty, name, kcal: +(f.kcal * r).toFixed(1), p: +(f.p * r).toFixed(1), c: +(f.c * r).toFixed(1), f: +(f.f * r).toFixed(1) };
  };

  const day = {
    id: 'T2',
    label: 'Thứ 2',
    short: 'T2',
    meals: [{
      type: 'Trưa',
      title: 'Custom meal',
      items: [
        makeEntry('custom_salmon', 150, 'Cá hồi (150g)'),
        makeEntry('custom_oats', 100, 'Yến mạch (100g)'),
        makeEntry('custom_oil', 5, 'Dầu hạt cải (5ml)'),
        makeEntry('custom_milk', 150, 'Sữa hạt (150ml)'),
        makeEntry('custom_greens', 120, 'Rau cải xanh (120g)')
      ]
    }]
  };

  const target = data.MacroEngine.computeAutoMacroTargets(1400, 90);
  assert.equal(target.valid, true);

  const scaled = data.MacroEngine.scaleMealPlan(
    Array.from({ length: 7 }, (_, i) => ({ ...day, id: `D${i}` })),
    target,
    customFoodMap
  );

  const scaledItems = scaled.mealPlan[0].meals[0].items;
  const byId = Object.fromEntries(scaledItems.map((it) => [it.foodId, it]));

  assert.equal(byId.custom_greens.qty, 120, 'fixed macroRole item must never be scaled');
  assert.ok(byId.custom_salmon.qty > 150, 'protein macroRole item should scale up toward 90g protein target');
  assert.ok(byId.custom_oats.qty !== 100, 'carb macroRole item should adjust toward calorie target');
  assert.ok(Math.abs(scaled.actualAvg.kcal - target.kcal) <= 120, `kcal ${scaled.actualAvg.kcal} should converge near ${target.kcal}`);
  assert.ok(Math.abs(scaled.actualAvg.p - target.p) <= 10, `protein ${scaled.actualAvg.p} should converge near ${target.p}`);
});

test('MacroEngine converges close to cut and bulk targets on baseline Menu Plan', () => {
  const tpl = data.SYSTEM_TEMPLATE;
  const basePlan = tpl.menuPlans[0].mealPlan;

  for (const preset of [
    tpl.macroTargetPresets.find((p) => p.id === 'cut'),
    tpl.macroTargetPresets.find((p) => p.id === 'bulk')
  ]) {
    const target = data.MacroEngine.computeAutoMacroTargets(preset.kcal, preset.p);
    assert.equal(target.valid, true);
    const scaled = data.MacroEngine.scaleMealPlan(basePlan, target);
    assert.ok(
      Math.abs(scaled.actualAvg.kcal - target.kcal) <= Math.max(80, target.kcal * 0.05),
      `[${preset.id}] avg kcal ${scaled.actualAvg.kcal} drifted too far from ${target.kcal}`
    );
    assert.ok(
      Math.abs(scaled.actualAvg.p - target.p) <= Math.max(10, target.p * 0.06),
      `[${preset.id}] avg protein ${scaled.actualAvg.p} drifted too far from ${target.p}`
    );
  }
});
