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

test('Menu Plan CRUD: create blank, duplicate, update metadata, and block deleting last plan', () => {
  const facade = makeFacade();
  assert.equal(typeof document, 'undefined');

  assert.equal(facade.createMenuPlan({ name: '' }).ok, false);
  const created = facade.createMenuPlan({ name: 'Chay 7N', subtitle: 'Gọn nhẹ', tone: 'emerald', heroImg: '' });
  assert.equal(created.ok, true);
  assert.equal(created.menuPlan.mealPlan.length, 7);
  assert.equal(created.menuPlan.mealPlan.every((d) => d.meals.length === 0), true);
  assert.equal(facade.getMenuPresets().length, 5);

  const dup = facade.duplicateMenuPlan('com_nha', { name: 'Cơm nhà copy' });
  assert.equal(dup.ok, true);
  assert.equal(dup.menuPlan.name, 'Cơm nhà copy');
  assert.equal(dup.menuPlan.sourceTemplateId, null);
  assert.equal(facade.getMenuPresets().length, 6);

  const upd = facade.updateMenuPlan(created.menuPlan.id, { name: 'Chay mới' }, { partial: true });
  assert.equal(upd.ok, true);
  assert.equal(upd.menuPlan.name, 'Chay mới');

  facade.setActiveMenu(created.menuPlan.id);
  const del = facade.deleteMenuPlan(created.menuPlan.id);
  assert.equal(del.ok, true);
  assert.notEqual(facade.getState().activeMenuId, created.menuPlan.id);

  // Delete remaining until 1 left
  const rest = facade.getMenuPresets().map((m) => m.id);
  for (let i = 0; i < rest.length - 1; i++) {
    assert.equal(facade.deleteMenuPlan(rest[i]).ok, true);
  }
  assert.equal(facade.deleteMenuPlan(rest[rest.length - 1]).code, 'LAST_MENU_PLAN_BLOCKED');
});

test('Meal & Meal Entry CRUD, reorder, cross-day swap, and immediate macro/shopping recalculation', () => {
  const facade = makeFacade();
  const food = facade.createFoodItem({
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
  }).food;

  const plan = facade.createMenuPlan({ name: 'Custom' }).menuPlan;
  facade.setActiveMenu(plan.id);

  const m1 = facade.createMeal(plan.id, { dayId: 'T2', type: 'Sáng', title: 'Sáng 1', imgKey: '' }).meal;
  const m2 = facade.createMeal(plan.id, { dayId: 'T2', type: 'Trưa', title: 'Trưa 1', imgKey: 'chicken' }).meal;
  const m3 = facade.createMeal(plan.id, { dayId: 'T3', type: 'Tối', title: 'Tối 1', imgKey: 'beef' }).meal;

  assert.equal(facade.reorderDayMeals(plan.id, 'T2', [m2.id, m1.id]).ok, true);
  assert.deepEqual(
    facade.getMenuViewModel().preset.mealPlan.find((d) => d.id === 'T2').meals.map((m) => m.id),
    [m2.id, m1.id]
  );

  // Swap m1 (T2) <-> m3 (T3)
  assert.equal(facade.swapMeals(plan.id, m1.id, m3.id).ok, true);
  const t3Meals = facade.getMenuViewModel().preset.mealPlan.find((d) => d.id === 'T3').meals;
  assert.ok(t3Meals.some((m) => m.id === m1.id));

  // Add custom food entry
  const ent = facade.addMealEntry(plan.id, m1.id, { foodId: food.id, qty: 150 });
  assert.equal(ent.ok, true);
  assert.equal(ent.entry.kcal, 300);
  assert.equal(facade.getShopViewModel().scopedAll.find((i) => i.foodId === food.id).dayUsage.T3, 150);

  // Update entry qty
  const upd = facade.updateMealEntry(plan.id, m1.id, ent.entry.id, { qty: 200 });
  assert.equal(upd.ok, true);
  assert.equal(upd.entry.kcal, 400);
  assert.equal(facade.getShopViewModel().scopedAll.find((i) => i.foodId === food.id).dayUsage.T3, 200);

  // Remove entry
  assert.equal(facade.removeMealEntry(plan.id, m1.id, ent.entry.id).ok, true);
  assert.equal(facade.getShopViewModel().scopedAll.some((i) => i.foodId === food.id), false);

  // Delete meal
  assert.equal(facade.deleteMeal(plan.id, m3.id).ok, true);
  assert.equal(facade.getMenuViewModel().preset.mealPlan.find((d) => d.id === 'T2').meals.some((m) => m.id === m3.id), false);
});

test('ADR-0002: changing Macro Target never mutates Meal Entries; explicit scale previews, applies, and undoes', () => {
  const facade = makeFacade();
  const baseAvg = facade.getMenuViewModel().weeklyAvg;

  // Add a custom protein food inside T2 meal 0
  const customFood = facade.createFoodItem({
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
  }).food;
  const planId = facade.getActivePreset().id;
  const meal0Id = facade.getActivePreset().mealPlan[0].meals[0].id;
  facade.addMealEntry(planId, meal0Id, { foodId: customFood.id, qty: 100 });
  const beforeWithCustom = facade.getMenuViewModel().weeklyAvg;

  // Set custom target -> weeklyAvg MUST NOT change silently
  const tRes = facade.setCustomTargets(2300, 185);
  assert.equal(tRes.ok, true);
  assert.equal(facade.getMenuViewModel().weeklyAvg.kcal, beforeWithCustom.kcal);
  const gap = facade.getTargetGap(planId);
  assert.ok(gap.deltaKcal > 200, `expected positive gap toward 2300 kcal, got ${gap.deltaKcal}`);

  // Preview shows changed entries including custom food
  const preview = facade.previewMacroScale(2300, 185, planId);
  assert.equal(preview.valid, true);
  assert.ok(preview.changedCount > 0);
  assert.ok(Array.isArray(preview.changes));
  assert.ok(preview.changes.some((c) => c.foodId === customFood.id));
  // Preview must NOT mutate concrete plan
  assert.equal(facade.getMenuViewModel().weeklyAvg.kcal, beforeWithCustom.kcal);

  // Explicit apply writes concrete quantities and records undo snapshot
  const applied = facade.applyMacroScale(2300, 185, { presetId: planId, saveTarget: true });
  assert.equal(applied.ok, true);
  assert.ok(applied.changedCount > 0);
  assert.notEqual(facade.getMenuViewModel().weeklyAvg.kcal, beforeWithCustom.kcal);
  assert.ok(facade.getLastScaleUndo(planId));

  // Undo restores exact pre-scale quantities & macros
  const undone = facade.undoLastMacroScale(planId);
  assert.equal(undone.ok, true);
  assert.equal(facade.getMenuViewModel().weeklyAvg.kcal, beforeWithCustom.kcal);
  assert.equal(facade.getLastScaleUndo(planId), null);
  assert.ok(baseAvg.kcal > 0);
});
