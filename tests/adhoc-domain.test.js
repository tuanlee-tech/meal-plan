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

test('Ad-hoc Shopping Item CRUD, validation, and scope filtering work across trips, days, and week', () => {
  const facade = makeFacade();

  // Validation rejects invalid payloads
  assert.equal(facade.createAdhocItem({ name: '' }).ok, false);
  assert.equal(facade.createAdhocItem({
    name: 'Nước rửa chén',
    cat: 'Khác',
    qtyLabel: '1 chai',
    estimatedPrice: -5000,
    store: 'kfm',
    scopeType: 'trip',
    tripId: 'trip1'
  }).ok, false);
  assert.equal(facade.createAdhocItem({
    name: 'Nước rửa chén',
    cat: 'Khác',
    qtyLabel: '1 chai',
    estimatedPrice: 30000,
    store: 'pantry',
    scopeType: 'trip',
    tripId: 'trip1'
  }).ok, false);

  // Create trip1-scoped item and T5-scoped item (T5 belongs to trip2)
  const tripItemRes = facade.createAdhocItem({
    name: 'Khăn giấy bếp',
    cat: 'Khác',
    qtyLabel: '2 cuộn',
    estimatedPrice: 35000,
    store: 'supermarket',
    scopeType: 'trip',
    tripId: 'trip1',
    note: 'Thấm dầu'
  });
  assert.equal(tripItemRes.ok, true);
  const tripItem = tripItemRes.adhocItem;

  const dayItemRes = facade.createAdhocItem({
    name: 'Chanh dây',
    cat: 'Rau củ & Trái cây',
    qtyLabel: '500g',
    estimatedPrice: 20000,
    actualPrice: 18000,
    store: 'market',
    scopeType: 'day',
    dayId: 'T5'
  });
  assert.equal(dayItemRes.ok, true);
  const dayItem = dayItemRes.adhocItem;

  // Trip 1 shows tripItem, not dayItem (T5 is in trip2)
  facade.setShopScope('trip1');
  let vm = facade.getShopViewModel();
  assert.ok(vm.scopedAll.some((i) => i.adhocId === tripItem.id));
  assert.equal(vm.scopedAll.some((i) => i.adhocId === dayItem.id), false);

  // Trip 2 shows dayItem (T5 is in trip2), not tripItem
  facade.setShopScope('trip2');
  vm = facade.getShopViewModel();
  assert.equal(vm.scopedAll.some((i) => i.adhocId === tripItem.id), false);
  assert.ok(vm.scopedAll.some((i) => i.adhocId === dayItem.id));

  // Day T5 shows dayItem, not tripItem
  facade.setShopScope('day', 'T5');
  vm = facade.getShopViewModel();
  assert.ok(vm.scopedAll.some((i) => i.adhocId === dayItem.id));
  assert.equal(vm.scopedAll.some((i) => i.adhocId === tripItem.id), false);

  // Day T2 shows neither
  facade.setShopScope('day', 'T2');
  vm = facade.getShopViewModel();
  assert.equal(vm.scopedAll.some((i) => i.adhocId === tripItem.id), false);
  assert.equal(vm.scopedAll.some((i) => i.adhocId === dayItem.id), false);

  // Week mode shows both
  facade.setShopScope('week');
  vm = facade.getShopViewModel();
  assert.ok(vm.scopedAll.some((i) => i.adhocId === tripItem.id));
  assert.ok(vm.scopedAll.some((i) => i.adhocId === dayItem.id));

  // Delete tripItem removes it cleanly
  const del = facade.deleteAdhocItem(tripItem.id);
  assert.equal(del.ok, true);
  assert.equal(facade.getShopViewModel().scopedAll.some((i) => i.adhocId === tripItem.id), false);
});

test('Shopping List budget math, store stats, filters, and detail view include Ad-hoc items', () => {
  const facade = makeFacade();
  facade.setShopScope('trip1');
  const beforeVm = facade.getShopViewModel();

  const created = facade.createAdhocItem({
    name: 'Màng bọc thực phẩm',
    cat: 'Đồ gia dụng',
    qtyLabel: '1 hộp',
    estimatedPrice: 45000,
    actualPrice: 40000, // actual price overrides estimated price
    store: 'supermarket',
    scopeType: 'trip',
    tripId: 'trip1'
  });
  assert.equal(created.ok, true);
  const item = created.adhocItem;

  const afterVm = facade.getShopViewModel();
  assert.equal(afterVm.totalItems, beforeVm.totalItems + 1);
  assert.equal(afterVm.totalBudget, beforeVm.totalBudget + 40000);
  assert.equal(afterVm.remainBudget, beforeVm.remainBudget + 40000);

  // Store stats updated
  const beforeSm = beforeVm.storeStats.find((s) => s.key === 'supermarket');
  const afterSm = afterVm.storeStats.find((s) => s.key === 'supermarket');
  assert.equal(afterSm.count, beforeSm.count + 1);
  assert.equal(afterSm.subtotal, beforeSm.subtotal + 40000);

  // Category list includes custom ad-hoc category
  assert.ok(facade.getShoppingCategories().includes('Đồ gia dụng'));

  // Detail lookup works
  const detail = facade.getItemDetail(`adhoc_${item.id}`, false);
  assert.ok(detail);
  assert.equal(detail.isAdhoc, true);
  assert.equal(detail.base.activePrice, 40000);

  // Check off via toggleShopItem updates spent/remaining and adhocItem.isChecked
  facade.toggleShopItem(`adhoc_${item.id}`);
  const checkedVm = facade.getShopViewModel();
  assert.equal(checkedVm.doneItems, beforeVm.doneItems + 1);
  assert.equal(checkedVm.spentBudget, beforeVm.spentBudget + 40000);
  assert.equal(checkedVm.remainBudget, beforeVm.remainBudget);
  assert.equal(facade.getAdhocItemById(item.id).isChecked, true);

  // Filters: store, category, search, hideChecked
  facade.setStoreFilter('supermarket');
  facade.setCategoryFilter('Đồ gia dụng');
  facade.setSearchQuery('màng bọc');
  assert.equal(facade.getShopViewModel().filtered.length, 1);

  facade.toggleHideChecked();
  assert.equal(facade.getShopViewModel().filtered.length, 0);

  facade.toggleHideChecked();
  facade.setStoreFilter('kfm');
  assert.equal(facade.getShopViewModel().filtered.length, 0);
});

test('resetWeek clears check-offs on Ad-hoc Shopping Items without deleting them (even on non-default Menu Plan)', () => {
  const facade = makeFacade();
  const plans = facade.getMenuPresets();
  if (plans.length > 1) {
    facade.setActiveMenu(plans[1].id);
  }

  const created = facade.createAdhocItem({
    name: 'Túi zip bảo quản',
    cat: 'Khác',
    qtyLabel: '1 hộp',
    estimatedPrice: 28000,
    store: 'kfm',
    scopeType: 'trip',
    tripId: 'trip1',
    isChecked: true
  });
  assert.equal(created.ok, true);
  const adhocId = created.adhocItem.id;
  assert.equal(facade.getState().checkedShop[`adhoc_${adhocId}`], true);

  // Editing an already-checked item without passing isChecked preserves checked state
  const validatedEdit = facade.validateAdhocItemInput(
    {
      name: 'Túi zip lớn',
      cat: 'Khác',
      qtyLabel: '2 hộp',
      estimatedPrice: 32000,
      store: 'kfm',
      scopeType: 'trip',
      tripId: 'trip1'
    },
    { existing: facade.getAdhocItemById(adhocId), partial: false }
  );
  assert.equal(validatedEdit.ok, true);
  assert.equal(validatedEdit.value.isChecked, true);
  const edited = facade.updateAdhocItem(adhocId, validatedEdit.value, { partial: false });
  assert.equal(edited.ok, true);
  assert.equal(edited.adhocItem.isChecked, true);
  assert.equal(facade.getState().checkedShop[`adhoc_${adhocId}`], true);

  facade.resetWeek();

  // Ad-hoc item still exists, but check-off is cleared
  assert.equal(facade.getAdhocItems().length, 1);
  assert.equal(facade.getAdhocItemById(adhocId).isChecked, false);
  assert.equal(facade.getState().checkedShop[`adhoc_${adhocId}`], undefined);
});
