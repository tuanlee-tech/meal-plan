'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SYSTEM_TEMPLATE } = require('../src/data.js');
const { createInMemoryWorkspaceRepository, createMealFacade } = require('../src/domain.js');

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
      id: 'hat_dieu_new',
      name: 'Hạt điều rang',
      cat: 'Đồ khô & Gia vị',
      macroRole: 'fat',
      baseQty: 20,
      baseUnit: 'g',
      kcal: 115,
      p: 4,
      c: 6,
      f: 9,
      shopId: null,
      store: 'pantry',
      packSize: 200,
      packUnit: 'g',
      packLabel: '1 túi 200g',
      packPrice: 80000,
      isPantry: true,
      estimated: false,
      img: ''
    }
  );
  next.menuPlans.push({
    id: 'keto_new',
    name: 'Keto Nhẹ',
    fullName: 'Thực đơn Keto Nhẹ 7 ngày',
    subtitle: 'Ít tinh bột',
    tone: 'sky',
    heroImg: '',
    highlights: ['v9.0'],
    mealPlan: next.days.map((d) => ({
      id: d.id,
      short: d.short,
      label: d.label,
      tag: 'Keto',
      meals: [
        {
          type: 'Trưa',
          title: 'Cá hồi áp chảo',
          method: 'Áp chảo',
          imgKey: 'chicken',
          items: [
            { foodId: 'uc_ga', qty: 100, name: 'Ức gà (100g)', kcal: 165, p: 31, c: 0, f: 3.6 },
            { foodId: 'ca_hoi_new', qty: 120, name: 'Cá hồi (120g)', kcal: 250, p: 24, c: 0, f: 15.6 }
          ]
        }
      ]
    })),
    prepSteps: [
      { id: 'k1', time: '00–10 phút', title: 'Sơ chế cá hồi', bullets: ['Lau khô cá hồi'], tip: '' }
    ]
  });
  return next;
}

test('getTemplateDiff detects lagging version and new Food Items / Menu Plans on customized workspace', () => {
  const facade = createMealFacade({
    template: JSON.parse(JSON.stringify(SYSTEM_TEMPLATE)),
    repository: createInMemoryWorkspaceRepository()
  });

  // Customize existing food
  facade.updateFoodItem('uc_ga', { name: 'Ức gà riêng', packPrice: 70000 }, { partial: true });

  const newer = makeNewerTemplate(SYSTEM_TEMPLATE);
  const diff = facade.getTemplateDiff(newer);
  assert.equal(diff.hasUpdate, true);
  assert.equal(diff.latestVersion, '9.0');
  assert.deepEqual(diff.newFoodItems.map((f) => f.id).sort(), ['ca_hoi_new', 'hat_dieu_new']);
  assert.deepEqual(diff.newMenuPlans.map((m) => m.id), ['keto_new']);

  // Import selected Menu Plan + Pantry food (auto-imports ca_hoi_new dependency)
  const imp = facade.importFromSystemTemplate(newer, {
    foodIds: ['hat_dieu_new'],
    menuPlanIds: ['keto_new']
  });
  assert.equal(imp.ok, true);
  assert.equal(facade.getTemplateVersion(), '9.0');
  assert.ok(imp.autoImportedDependencyFoodIds.includes('ca_hoi_new'));
  assert.equal(facade.getFoodById('uc_ga').name, 'Ức gà riêng');
  assert.ok(facade.getFoodById('hat_dieu_new'));
  assert.ok(facade.getFoodById('ca_hoi_new'));
  assert.ok(facade.getMenuPresets().some((m) => m.sourceTemplateId === 'keto_new'));
  assert.equal(facade.getTemplateDiff(newer).hasUpdate, false);
});

test('restoreTemplateMenuPlan and resetWorkspaceToTemplate work without breaking unrelated plans', () => {
  const facade = createMealFacade({
    template: JSON.parse(JSON.stringify(SYSTEM_TEMPLATE)),
    repository: createInMemoryWorkspaceRepository()
  });
  const newer = makeNewerTemplate(SYSTEM_TEMPLATE);

  facade.updateMenuPlan('com_nha', { name: 'Cơm Nhà Custom' }, { partial: true });
  facade.updateMenuPlan('bun_cuon', { name: 'Bún Cuốn Custom' }, { partial: true });
  facade.createPrepStep('com_nha', { time: '90p', title: 'Custom Step', bullets: ['abc'] });

  const res = facade.restoreTemplateMenuPlan(newer, 'com_nha');
  assert.equal(res.ok, true);
  const comNha = facade.getMenuPresets().find((m) => m.id === 'com_nha');
  assert.equal(comNha.name, SYSTEM_TEMPLATE.menuPlans.find((m) => m.id === 'com_nha').name);
  assert.equal(comNha.prepSteps.some((s) => s.title === 'Custom Step'), false);
  assert.equal(facade.getMenuPresets().find((m) => m.id === 'bun_cuon').name, 'Bún Cuốn Custom');

  const resetRes = facade.resetWorkspaceToTemplate(newer);
  assert.equal(resetRes.ok, true);
  assert.equal(facade.getTemplateVersion(), '9.0');
  assert.equal(facade.getMenuPresets().find((m) => m.id === 'bun_cuon').name, SYSTEM_TEMPLATE.menuPlans.find((m) => m.id === 'bun_cuon').name);
  assert.ok(facade.getMenuPresets().some((m) => m.id === 'keto_new'));
});
