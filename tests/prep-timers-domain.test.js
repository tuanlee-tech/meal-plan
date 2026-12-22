'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SYSTEM_TEMPLATE } = require('../src/data.js');
const { createInMemoryWorkspaceRepository, createMealFacade } = require('../src/domain.js');

function makeFacade() {
  return createMealFacade({
    template: JSON.parse(JSON.stringify(SYSTEM_TEMPLATE)),
    repository: createInMemoryWorkspaceRepository()
  });
}

test('Prep Steps CRUD, reorder, check-off scoping per Menu Plan, and delete cleanup', () => {
  const facade = makeFacade();
  const plans = facade.getMenuPresets();
  const planA = plans[0];
  const planB = plans[1];

  // Validation
  assert.equal(facade.createPrepStep(planA.id, { time: '', title: 'x', bullets: ['a'] }).ok, false);
  assert.equal(facade.createPrepStep(planA.id, { time: '5p', title: 'x', bullets: [] }).ok, false);

  const initialCount = facade.getPrepViewModel().total;
  const created = facade.createPrepStep(planA.id, {
    time: '60–70 phút',
    title: 'Dọn bếp và dán nhãn',
    bullets: ['Ghi ngày hết hạn', 'Xếp hộp theo thứ tự ăn'],
    tip: 'Để hộp T2 phía trước.'
  });
  assert.equal(created.ok, true);
  const newStep = created.prepStep;

  let vm = facade.getPrepViewModel();
  assert.equal(vm.total, initialCount + 1);
  assert.equal(vm.steps[vm.steps.length - 1].id, newStep.id);

  // Update
  const updated = facade.updatePrepStep(planA.id, newStep.id, { title: 'Dán nhãn hộp', tip: '' }, { partial: true });
  assert.equal(updated.ok, true);
  assert.equal(updated.prepStep.title, 'Dán nhãn hộp');

  // Reorder to top
  const reorderedIds = [newStep.id, ...vm.steps.filter((s) => s.id !== newStep.id).map((s) => s.id)];
  const reordered = facade.reorderPrepSteps(planA.id, reorderedIds);
  assert.equal(reordered.ok, true);
  vm = facade.getPrepViewModel();
  assert.equal(vm.steps[0].id, newStep.id);
  assert.equal(vm.steps[0].stepNum, '01');

  // Toggle check-off only affects Plan A, not Plan B
  facade.togglePrepStep(newStep.id);
  assert.equal(facade.getPrepViewModel().doneCount, 1);
  facade.setActiveMenu(planB.id);
  assert.equal(facade.getPrepViewModel().doneCount, 0);

  // Duplicate Plan A carries over prep steps
  const dup = facade.duplicateMenuPlan(planA.id, { name: 'Copy A' });
  assert.equal(dup.ok, true);
  assert.equal(dup.menuPlan.prepSteps.length, initialCount + 1);
  assert.equal(dup.menuPlan.prepSteps[0].title, 'Dán nhãn hộp');

  // Check off a step on Plan B, then delete default Plan A -> Plan B's check-off is preserved
  const planBStepId = facade.getPrepViewModel().steps[0].id;
  facade.togglePrepStep(planBStepId);
  assert.equal(facade.getPrepViewModel().doneCount, 1);

  const delA = facade.deleteMenuPlan(planA.id);
  assert.equal(delA.ok, true);
  assert.equal(facade.getState().checkedPrep[newStep.id], undefined);
  facade.setActiveMenu(planB.id);
  assert.equal(facade.getPrepViewModel().doneCount, 1);

  // Delete single step on Plan B clears its check-off
  const delStep = facade.deletePrepStep(planB.id, planBStepId);
  assert.equal(delStep.ok, true);
  assert.equal(facade.getPrepViewModel().doneCount, 0);
});

test('Kitchen Timer Presets CRUD, validation, reorder, and delete all', () => {
  const facade = makeFacade();
  const initialPresets = facade.getKitchenTimerPresets();
  assert.ok(initialPresets.length > 0);

  // Validation
  assert.equal(facade.createTimerPreset({ short: '', label: 'Test', seconds: 60 }).ok, false);
  assert.equal(facade.createTimerPreset({ short: '1p', label: 'Test', seconds: 0 }).ok, false);
  assert.equal(facade.createTimerPreset({ short: '1p', label: 'Test', seconds: 90000 }).ok, false);

  // Create
  const created = facade.createTimerPreset({ short: '12p', label: 'Luộc trứng lòng đào (12p)', seconds: 720 });
  assert.equal(created.ok, true);
  const preset = created.timerPreset;
  assert.equal(facade.getPrepViewModel().timerPresets.length, initialPresets.length + 1);

  // Update
  const updated = facade.updateTimerPreset(preset.id, { short: '7p', seconds: 420 }, { partial: true });
  assert.equal(updated.ok, true);
  assert.equal(facade.getKitchenTimerPresets().find((p) => p.id === preset.id).seconds, 420);

  // Reorder to top
  const nextIds = [preset.id, ...facade.getKitchenTimerPresets().filter((p) => p.id !== preset.id).map((p) => p.id)];
  const reordered = facade.reorderTimerPresets(nextIds);
  assert.equal(reordered.ok, true);
  assert.equal(facade.getKitchenTimerPresets()[0].id, preset.id);

  // Delete all presets cleanly down to 0
  for (const id of nextIds) {
    assert.equal(facade.deleteTimerPreset(id).ok, true);
  }
  assert.deepEqual(facade.getKitchenTimerPresets(), []);
  assert.deepEqual(facade.getPrepViewModel().timerPresets, []);
});
