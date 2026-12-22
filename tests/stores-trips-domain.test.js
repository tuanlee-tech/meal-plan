'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SYSTEM_TEMPLATE, NUTRITION_GUIDE } = require('../src/data.js');
const { createInMemoryWorkspaceRepository, createMealFacade } = require('../src/domain.js');

function makeFacade(extraTemplate = {}) {
  const tpl = { ...JSON.parse(JSON.stringify(SYSTEM_TEMPLATE)), ...extraTemplate };
  return createMealFacade({
    template: tpl,
    nutritionGuide: NUTRITION_GUIDE,
    repository: createInMemoryWorkspaceRepository(),
    mode: 'local',
    todayDayId: 'T2'
  });
}

test('Store CRUD validates, updates storeStats, loose-weight math, and reorders', () => {
  const facade = makeFacade();
  assert.equal(typeof document, 'undefined');

  assert.equal(facade.createStore({ label: '', short: 'X', tone: 'purple' }).ok, false);
  assert.equal(facade.createStore({ label: 'WinMart', short: '', tone: 'purple' }).ok, false);
  assert.equal(facade.createStore({ label: 'WinMart', short: 'WM', tone: 'invalid' }).ok, false);

  const created = facade.createStore({
    label: 'WinMart+',
    short: 'WinMart',
    tone: 'purple',
    isLooseWeight: false
  });
  assert.equal(created.ok, true);
  assert.equal(facade.getStores().length, 4);
  assert.equal(facade.getStoreMeta(created.store.id).tone, 'purple');
  assert.ok(facade.getShopViewModel().storeStats.some((s) => s.key === created.store.id && s.label === 'WinMart'));

  // Toggle kfm to loose weight -> updates plannedQty and packNote
  const upd = facade.updateStore('kfm', { isLooseWeight: true, short: 'KFM Lẻ' }, { partial: true });
  assert.equal(upd.ok, true);
  const kfmItem = facade.getShopViewModel().scopedAll.find((it) => it.foodId === 'uc_ga');
  assert.ok(kfmItem);
  assert.equal(kfmItem.plannedQty, kfmItem.need);
  assert.ok(kfmItem.lines.some((l) => l.includes('KFM Lẻ')));
  const baseKfmItem = facade.getActivePreset().shoppingItems.find((it) => it.foodId === 'uc_ga');
  assert.ok(baseKfmItem.lines[0].includes('KFM Lẻ'));

  // Reorder
  const reordered = facade.reorderStores([created.store.id, 'market', 'kfm', 'supermarket']);
  assert.equal(reordered.ok, true);
  assert.deepEqual(facade.getStores().map((s) => s.id), [created.store.id, 'market', 'kfm', 'supermarket']);
  assert.deepEqual(
    facade.getShopViewModel().storeStats.map((s) => s.key),
    ['all', created.store.id, 'market', 'kfm', 'supermarket']
  );

  // Invalid reorder rejected
  assert.equal(facade.reorderStores(['kfm']).ok, false);
});

test('Safe Store deletion enforces food & adhoc references, reassigns overrides/filters, and blocks last store', () => {
  const facade = makeFacade({
    adhocItems: [
      { id: 'adhoc_1', name: 'Cà phê hòa tan', store: 'kfm' }
    ]
  });

  facade.setStoreFilter('kfm');
  facade.saveCatalogOverride('uc_ga', { store: 'kfm', packPrice: 54000 });

  const refs = facade.getStoreReferences('kfm');
  assert.ok(refs.foodCount > 0);
  assert.equal(refs.adhocCount, 1);
  assert.equal(refs.totalReferences, refs.foodCount + 1);

  const blocked = facade.deleteStore('kfm');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, 'STORE_REFERENCED');
  assert.equal(blocked.adhocCount, 1);

  assert.equal(facade.deleteStore('kfm', { replaceWithStoreId: 'kfm' }).ok, false);
  assert.equal(facade.deleteStore('kfm', { replaceWithStoreId: 'no_store' }).ok, false);

  const replaced = facade.deleteStore('kfm', { replaceWithStoreId: 'supermarket' });
  assert.equal(replaced.ok, true);
  assert.equal(facade.getState().storeFilter, 'all');
  assert.equal(facade.getFoodById('uc_ga').store, 'supermarket');
  assert.equal(facade.getState().catalogOverrides.uc_ga.store, 'supermarket');
  assert.equal(facade.getStoreReferences('supermarket').adhocCount, 1);

  // Delete market -> supermarket so only 1 remains
  assert.equal(facade.deleteStore('market', { replaceWithStoreId: 'supermarket' }).ok, true);
  assert.equal(facade.getStores().length, 1);

  const last = facade.deleteStore('supermarket');
  assert.equal(last.ok, false);
  assert.equal(last.code, 'LAST_STORE_BLOCKED');
});

test('Shopping Trip schedule validation, 1-trip full week, 3-trip FIFO carryover, non-contiguous split, and delete merge', () => {
  const facade = makeFacade();

  assert.equal(facade.validateShoppingTrips([]).ok, false);
  assert.equal(facade.validateShoppingTrips([{ id: 'week', label: 'W', days: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] }]).ok, false);
  assert.equal(facade.validateShoppingTrips([{ id: 't1', label: 'A', days: ['T2', 'T3'] }]).ok, false);
  assert.equal(facade.validateShoppingTrips([
    { id: 't1', label: 'A', days: ['T2', 'T3', 'T4'] },
    { id: 't2', label: 'B', days: ['T4', 'T5', 'T6', 'T7', 'CN'] }
  ]).ok, false);

  // 1-trip full week
  const oneTrip = facade.saveShoppingTrips([
    { id: 'full', label: 'Cả tuần', days: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] }
  ]);
  assert.equal(oneTrip.ok, true);
  assert.equal(facade.getState().shopMode, 'full');
  const oneVm = facade.getShopViewModel();
  assert.equal(oneVm.filteredInStock.length, 0);
  const packItem = oneVm.scopedAll.find((i) => !facade.isLooseWeightStore(i.store) && i.afterStock > 0);
  if (packItem) {
    assert.equal(packItem.shortNote.includes(' cho '), false, '1-trip surplus should not reference future trips');
  }
  const multiPack = oneVm.scopedAll.find((i) => !facade.isLooseWeightStore(i.store) && i.need > i.packSize);
  if (multiPack) {
    assert.equal(multiPack.lines[0].includes('Đợt 1 & Đợt 2'), false);
    assert.ok(multiPack.lines[0].includes('Cả tuần'));
  }
  // Cannot delete last remaining trip
  assert.equal(facade.deleteShoppingTrip('full').code, 'LAST_TRIP_BLOCKED');

  // 3-trip split
  const threeTrips = facade.saveShoppingTrips([
    { id: 't1', label: 'Đợt 1', days: ['T2', 'T3'] },
    { id: 't2', label: 'Đợt 2', days: ['T4', 'T5'] },
    { id: 't3', label: 'Đợt 3', days: ['T6', 'T7', 'CN'] }
  ]);
  assert.equal(threeTrips.ok, true);
  assert.equal(facade.getState().shopMode, 't1');

  const t1Items = facade.getShopViewModel().scopedAll;
  const carryItem = t1Items.find((i) => !facade.isLooseWeightStore(i.store) && i.afterStock > 0);
  assert.ok(carryItem, 'expected at least one packaged item with surplus in Trip 1');
  // Check off all items in Trip 1 so surplus carries into Trip 2 & Trip 3
  for (const it of t1Items) {
    facade.toggleShopItem(it.checkKey);
  }
  facade.setShopScope('t2');
  const t2Vm = facade.getShopViewModel();
  for (const it of t2Vm.scopedAll) {
    facade.toggleShopItem(it.checkKey);
  }
  facade.setShopScope('t3');
  const t3Vm = facade.getShopViewModel();
  assert.ok(Array.isArray(t3Vm.inStockSourceLabels));
  assert.ok(t3Vm.filteredInStock.length > 0 || t3Vm.scopedAll.some((i) => i.fromStock > 0));
  if (t3Vm.filteredInStock.length > 0) {
    assert.ok(t3Vm.inStockSourceLabels.length > 0);
  }

  // Non-contiguous split
  const nc = facade.saveShoppingTrips([
    { id: 'odd', label: 'Lẻ', days: ['T2', 'T4', 'T6'] },
    { id: 'even', label: 'Chẵn', days: ['T3', 'T5', 'T7', 'CN'] }
  ]);
  assert.equal(nc.ok, true);
  assert.equal(facade.getShoppingTrips()[0].fullLabel, 'Lẻ (T2, T4, T6)');

  // Delete merge
  facade.setShopScope('even');
  const merged = facade.deleteShoppingTrip('even');
  assert.equal(merged.ok, true);
  assert.equal(facade.getShoppingTrips().length, 1);
  assert.equal(facade.getShoppingTrips()[0].days.length, 7);
  assert.equal(facade.getState().shopMode, 'odd');
});
