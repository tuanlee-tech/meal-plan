/* Pure, DOM-free Domain Layer, WorkspaceRepository Boundary & MealFacade
 * Works in browser classic <script defer>, single-file bundle, and Node.js.
 */

function fmtNum(n) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
}

function fmtScaled(n, scale = 1) {
  return fmtNum(+(n * scale).toFixed(1));
}

function fmtVnd(amount) {
  return Math.round(amount).toLocaleString('vi-VN') + 'đ';
}

function fmtQty(amount, unit) {
  const noSpace = unit === 'g' || unit === 'ml';
  return `${fmtNum(amount)}${noSpace ? '' : ' '}${unit}`;
}

function formatPackQty(packs, packLabel) {
  if (packs <= 0) return '0';
  if (packs === 1) return packLabel;
  return `${packs} x ${packLabel.replace(/^1\s+/, '')}`;
}

function fmtMarketQty(qty, item) {
  const shell = item?.hasShellRatio ? ' (cả vỏ)' : '';
  return `${fmtQty(qty, item?.packUnit || 'g')}${shell}`;
}

function createLocalStorageWorkspaceRepository(options = {}) {
  const storageKey = options.storageKey || 'meal_plan_vn_v7';
  const legacyStorageKey = options.legacyStorageKey || 'meal_plan_vn_v6';
  const storage = options.storage !== undefined
    ? options.storage
    : (typeof globalThis !== 'undefined' && globalThis.localStorage ? globalThis.localStorage : null);

  return {
    load() {
      if (!storage) return null;
      try {
        const saved = storage.getItem(storageKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          return parsed && typeof parsed === 'object' ? parsed : null;
        }
        const prev = storage.getItem(legacyStorageKey);
        if (prev) {
          const parsed = JSON.parse(prev);
          if (parsed && typeof parsed === 'object') {
            return {
              darkMode: typeof parsed.darkMode === 'boolean' ? parsed.darkMode : null,
              activeTab: ['shop', 'menu', 'prep', 'guide'].includes(parsed.activeTab) ? parsed.activeTab : 'shop',
              activeDay: parsed.activeDay
            };
          }
        }
      } catch (e) {}
      return null;
    },
    save(workspaceState) {
      if (!storage) return;
      try {
        storage.setItem(storageKey, JSON.stringify(workspaceState));
      } catch (e) {}
    }
  };
}

const PERSISTED_WORKSPACE_STATE_KEYS = Object.freeze([
  'activeTab',
  'activeMenuId',
  'shopMode',
  'shopDay',
  'showInStock',
  'storeFilter',
  'shopFilter',
  'hideChecked',
  'checkedShop',
  'purchasedOverrides',
  'catalogOverrides',
  'activeDay',
  'showWeekTable',
  'checkedPrep',
  'dismissedOnboarding',
  'pantryExpanded',
  'customTargets',
  'lastScaleUndo',
  'darkMode'
]);

function extractPersistedWorkspaceState(state) {
  const src = state && typeof state === 'object' ? state : {};
  const out = {};
  for (const key of PERSISTED_WORKSPACE_STATE_KEYS) {
    if (src[key] !== undefined) {
      out[key] = JSON.parse(JSON.stringify(src[key]));
    }
  }
  return out;
}

function createCloudCacheStorage(options = {}) {
  const storageKey = options.storageKey || 'meal_plan_cloud_cache_v1';
  const storage = options.storage !== undefined
    ? options.storage
    : (typeof globalThis !== 'undefined' && globalThis.localStorage ? globalThis.localStorage : null);

  return {
    load() {
      if (!storage) return null;
      try {
        const raw = storage.getItem(storageKey);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (e) {
        return null;
      }
    },
    save(payload) {
      if (!storage) return;
      try {
        storage.setItem(storageKey, JSON.stringify(payload));
      } catch (e) {}
    },
    clear() {
      if (!storage) return;
      try {
        storage.removeItem(storageKey);
      } catch (e) {}
    }
  };
}

function createInMemoryWorkspaceRepository(initialState = null) {
  let snapshot = initialState ? JSON.parse(JSON.stringify(initialState)) : null;
  return {
    load() {
      return snapshot ? JSON.parse(JSON.stringify(snapshot)) : null;
    },
    save(workspaceState) {
      snapshot = JSON.parse(JSON.stringify(workspaceState));
    }
  };
}

const VALID_STORE_TONES = Object.freeze(['orange', 'emerald', 'sky', 'amber', 'rose', 'purple', 'neutral']);

function formatTripFullLabel(label, days, orderedWeekDays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']) {
  const cleanLabel = typeof label === 'string' ? label.trim() : '';
  const idxMap = new Map(orderedWeekDays.map((id, idx) => [id, idx]));
  const ordered = [...(Array.isArray(days) ? days : [])]
    .filter((d) => idxMap.has(d))
    .sort((a, b) => idxMap.get(a) - idxMap.get(b));
  if (!ordered.length) return cleanLabel;
  if (ordered.length === 1) return `${cleanLabel} (${ordered[0]})`;

  let isContiguous = true;
  for (let i = 1; i < ordered.length; i++) {
    if (idxMap.get(ordered[i]) !== idxMap.get(ordered[i - 1]) + 1) {
      isContiguous = false;
      break;
    }
  }
  const rangeText = isContiguous
    ? `${ordered[0]} – ${ordered[ordered.length - 1]}`
    : ordered.join(', ');
  return `${cleanLabel} (${rangeText})`;
}

const createMealFacade = (() => {
  const VALID_TABS = new Set(['shop', 'menu', 'prep', 'guide']);
  const DEFAULT_ALL_STORE = Object.freeze({
    id: 'all',
    label: 'Tất cả nơi mua',
    short: 'Tất cả',
    tone: 'neutral',
    isLooseWeight: false
  });
  const DEFAULT_PANTRY_STORE = Object.freeze({
    id: 'pantry',
    label: 'Tủ đồ khô',
    short: 'Đồ khô',
    tone: 'purple',
    isLooseWeight: false
  });

  function resolveNodeFallback() {
    if (typeof require === 'function' && typeof module !== 'undefined' && module.exports) {
      try { return require('./data.js'); } catch (e) {}
    }
    return null;
  }

  function resolveTodayDayId(dayIds) {
    const map = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const candidate = map[new Date().getDay()] || 'T2';
    return dayIds.includes(candidate) ? candidate : (dayIds[0] || 'T2');
  }

  return function initMealFacade(config = {}) {
    const nodeData = (
      typeof MacroEngine === 'undefined' ||
      typeof buildMenuShoppingItems === 'undefined'
    ) ? resolveNodeFallback() : null;

    let template = config.template || (typeof SYSTEM_TEMPLATE !== 'undefined' ? SYSTEM_TEMPLATE : nodeData?.SYSTEM_TEMPLATE);
    if (!template) {
      throw new Error('createMealFacade requires a System Template.');
    }

    const repository = config.repository || createInMemoryWorkspaceRepository();
    const nutritionGuide = config.nutritionGuide || (typeof NUTRITION_GUIDE !== 'undefined' ? NUTRITION_GUIDE : nodeData?.NUTRITION_GUIDE) || { articles: [] };
    const macroEngine = config.macroEngine || (typeof MacroEngine !== 'undefined' ? MacroEngine : nodeData?.MacroEngine);
    const buildShoppingItemsFn = config.buildShoppingItems || (typeof buildMenuShoppingItems !== 'undefined' ? buildMenuShoppingItems : nodeData?.buildMenuShoppingItems);
    const isSystemDarkFn = typeof config.isSystemDark === 'function' ? config.isSystemDark : () => false;
    const articles = Array.isArray(nutritionGuide.articles) ? nutritionGuide.articles : [];

    let mode = config.mode || 'local';
    let workspaceMeta = config.meta ? { ...config.meta } : null;

    let defaultTargets;
    let macroTargetPresets;
    let days;
    let dayIds;
    let dayLabelMap;
    let dayPeriods;
    let foodCategories;
    let mealImages;
    let foodItems;
    let foodMap;
    let shoppingCategories;
    let stores;
    let storeMetaMap;
    let shoppingTrips;
    let adhocItems;
    let kitchenTimerPresets;
    let menuPlans;
    let defaultMenuId;
    let defaultTripId;
    let todayId;

    function rebuildStoreAndTripMaps() {
      stores = [...stores].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      storeMetaMap = {
        all: DEFAULT_ALL_STORE,
        ...Object.fromEntries(stores.map((s) => [s.id, s])),
        pantry: DEFAULT_PANTRY_STORE
      };
      shoppingTrips = [...shoppingTrips].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      defaultTripId = shoppingTrips[0]?.id || 'week';
      template.stores = stores;
      template.shoppingTrips = shoppingTrips;
    }

    function ensurePlanIds(plans) {
      return plans.map((plan) => ({
        ...plan,
        mealPlan: (plan.mealPlan || []).map((day) => ({
          ...day,
          meals: (day.meals || []).map((meal, mIdx) => {
            const mealId = meal.id || `${plan.id}__${day.id}__m${mIdx}`;
            return {
              ...meal,
              id: mealId,
              items: (meal.items || []).map((it, eIdx) => ({
                ...it,
                id: it.id || `${mealId}__e${eIdx}`
              }))
            };
          })
        }))
      }));
    }

    function getAdhocCheckKey(id) {
      return `adhoc_${id}`;
    }

    function computeShoppingCategories() {
      const nonPantryCategories = new Set(foodItems.filter((f) => !f.isPantry && !f.isArchived).map((f) => f.cat));
      const baseCats = nonPantryCategories.size > 0
        ? foodCategories.filter((c) => nonPantryCategories.has(c))
        : [...foodCategories];
      const seen = new Set(baseCats);
      for (const a of adhocItems) {
        if (a.cat && !seen.has(a.cat)) {
          seen.add(a.cat);
          baseCats.push(a.cat);
        }
      }
      return baseCats;
    }

    function syncAdhocCheckedState() {
      if (!state || !state.checkedShop) return;
      for (const item of adhocItems) {
        const key = getAdhocCheckKey(item.id);
        if (item.isChecked) state.checkedShop[key] = true;
        else delete state.checkedShop[key];
      }
    }

    function buildAdhocShopRow(item) {
      const checkKey = getAdhocCheckKey(item.id);
      const hasActualPrice = item.actualPrice != null;
      const activePrice = hasActualPrice ? item.actualPrice : item.estimatedPrice;
      const trip = item.scopeType === 'trip' ? shoppingTrips.find((t) => t.id === item.tripId) : null;
      const scopeLabel = item.scopeType === 'trip'
        ? (trip ? trip.fullLabel : (item.tripId || 'Đợt đi chợ'))
        : getDayLabel(item.dayId);
      const scopeShort = item.scopeType === 'trip'
        ? (trip ? trip.label : (item.tripId || ''))
        : (item.dayId || '');

      const lines = [
        `Món mua thêm (ngoài thực đơn) · Phạm vi: ${scopeLabel}`,
        `Số lượng: ${item.qtyLabel}`,
        hasActualPrice
          ? `Giá thực tế: ${fmtVnd(item.actualPrice)} (dự kiến: ${fmtVnd(item.estimatedPrice)})`
          : `Giá dự kiến: ${fmtVnd(item.estimatedPrice)}`
      ];
      if (item.note) {
        lines.push(`Ghi chú: ${item.note}`);
      }

      let shortNote = '';
      if (hasActualPrice) {
        shortNote = `Thực tế (dự kiến ${fmtVnd(item.estimatedPrice)})`;
      } else if (item.note) {
        shortNote = item.note;
      } else if (state.shopMode === 'week' && scopeShort) {
        shortNote = scopeShort;
      }

      return {
        id: checkKey,
        adhocId: item.id,
        isAdhoc: true,
        checkKey,
        name: item.name,
        cat: item.cat,
        store: item.store,
        img: '',
        activeQty: item.qtyLabel,
        activePrice,
        estimatedPrice: item.estimatedPrice,
        actualPrice: item.actualPrice,
        hasActualPrice,
        scopeType: item.scopeType,
        tripId: item.tripId,
        dayId: item.dayId,
        scopeLabel,
        note: item.note || '',
        shortNote,
        lines
      };
    }

    function buildScopedAdhocItems() {
      if (!adhocItems.length) return [];
      if (state.shopMode === 'week') {
        return adhocItems.map(buildAdhocShopRow);
      }
      if (state.shopMode === 'day') {
        return adhocItems
          .filter((item) => item.scopeType === 'day' && item.dayId === state.shopDay)
          .map(buildAdhocShopRow);
      }
      const trip = shoppingTrips.find((t) => t.id === state.shopMode);
      if (!trip) return [];
      const tripDays = new Set(trip.days || []);
      return adhocItems
        .filter((item) => (
          (item.scopeType === 'trip' && item.tripId === trip.id) ||
          (item.scopeType === 'day' && tripDays.has(item.dayId))
        ))
        .map(buildAdhocShopRow);
    }

    function bindTemplate(nextTemplate) {
      template = nextTemplate;
      defaultTargets = template.defaultTargets || { kcal: 1750, p: 145, c: 165, f: 60 };
      macroTargetPresets = template.macroTargetPresets || (macroEngine?.PRESETS || []);
      days = Array.isArray(template.days) ? template.days.map((d) => ({ ...d })) : [];
      dayIds = days.map((d) => d.id);
      dayLabelMap = Object.fromEntries(days.map((d) => [d.id, d.label]));
      dayPeriods = days.map((d) => ({ id: d.id, label: d.short || d.id, fullLabel: `Ngày ${d.short || d.id}`, days: [d.id] }));
      foodCategories = Array.isArray(template.foodCategories) ? [...template.foodCategories] : [];
      mealImages = template.media?.mealImages || {};
      foodItems = Array.isArray(template.foodItems) ? JSON.parse(JSON.stringify(template.foodItems)) : [];
      foodMap = Object.fromEntries(foodItems.map((f) => [f.id, f]));

      stores = Array.isArray(template.stores) ? JSON.parse(JSON.stringify(template.stores)) : [];
      shoppingTrips = Array.isArray(template.shoppingTrips) ? JSON.parse(JSON.stringify(template.shoppingTrips)) : [];
      adhocItems = Array.isArray(template.adhocItems) ? JSON.parse(JSON.stringify(template.adhocItems)) : [];
      shoppingCategories = computeShoppingCategories();
      rebuildStoreAndTripMaps();
      kitchenTimerPresets = [...(template.kitchenTimerPresets || [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      menuPlans = Array.isArray(template.menuPlans) ? ensurePlanIds(JSON.parse(JSON.stringify(template.menuPlans))) : [];
      defaultMenuId = menuPlans[0]?.id || 'default';
      todayId = config.todayDayId && dayIds.includes(config.todayDayId)
        ? config.todayDayId
        : resolveTodayDayId(dayIds);
    }
    bindTemplate(template);

    const getStoreMeta = (storeId) => storeMetaMap[storeId] || DEFAULT_PANTRY_STORE;
    const isLooseWeightStore = (storeId) => !!getStoreMeta(storeId).isLooseWeight;
    const getDayLabel = (dayId) => dayLabelMap[dayId] || dayId;
    const resolveMealImage = (imgKey) => mealImages[imgKey] || mealImages.chicken || Object.values(mealImages)[0] || '';

    /* --- Nutrition Subsystem --- */
    const Nutrition = {
      getTodayDayId: () => todayId,
      getMealTotals(meal) {
        return meal.items.reduce((acc, it) => ({
          kcal: +(acc.kcal + it.kcal).toFixed(1),
          p: +(acc.p + it.p).toFixed(1),
          c: +(acc.c + it.c).toFixed(1),
          f: +(acc.f + it.f).toFixed(1)
        }), { kcal: 0, p: 0, c: 0, f: 0 });
      },
      getDayTotals(day) {
        return day.meals.reduce((acc, m) => {
          const t = Nutrition.getMealTotals(m);
          return {
            kcal: +(acc.kcal + t.kcal).toFixed(1),
            p: +(acc.p + t.p).toFixed(1),
            c: +(acc.c + t.c).toFixed(1),
            f: +(acc.f + t.f).toFixed(1)
          };
        }, { kcal: 0, p: 0, c: 0, f: 0 });
      },
      getWeeklyAverage(plan) {
        const targetPlan = plan || menuPlans[0]?.mealPlan || [];
        const denom = Math.max(1, targetPlan.length);
        return targetPlan.reduce((acc, d) => {
          const t = Nutrition.getDayTotals(d);
          return {
            kcal: acc.kcal + t.kcal / denom,
            p: acc.p + t.p / denom,
            c: acc.c + t.c / denom,
            f: acc.f + t.f / denom
          };
        }, { kcal: 0, p: 0, c: 0, f: 0 });
      }
    };

    /* --- State & Repository Subsystem --- */
    const makeDefaultState = () => ({
      activeTab: 'shop',
      activeMenuId: defaultMenuId,
      shopMode: defaultTripId,
      shopDay: todayId,
      showInStock: false,
      storeFilter: 'all',
      shopFilter: 'Tất cả',
      hideChecked: false,
      searchQuery: '',
      checkedShop: {},
      purchasedOverrides: {},
      catalogOverrides: {},
      catalogFilter: 'Tất cả',
      catalogSearch: '',
      editingCatalogId: null,
      activeDay: todayId,
      showWeekTable: false,
      checkedPrep: {},
      activeProfile: 'male_recomp',
      guideSubTab: 'profiles',
      checkedLifestyle: {},
      dismissedOnboarding: false,
      pantryExpanded: false,
      customTargets: null,
      lastScaleUndo: null,
      darkMode: null
    });

    let state = makeDefaultState();

    const isValidShopMode = (modeValue) => (
      modeValue === 'week' ||
      modeValue === 'day' ||
      shoppingTrips.some((t) => t.id === modeValue)
    );

    function normalizeState(parsed, baseState = makeDefaultState()) {
      const next = { ...baseState };
      if (parsed && typeof parsed === 'object') {
        const rawCustom = parsed.customTargets;
        const validCustom = rawCustom && typeof rawCustom === 'object' && macroEngine
          ? macroEngine.validateMacroInput(rawCustom.kcal, rawCustom.p)
          : null;
        return {
          ...next,
          ...parsed,
          activeTab: VALID_TABS.has(parsed.activeTab) ? parsed.activeTab : next.activeTab,
          activeMenuId: menuPlans.some((m) => m.id === parsed.activeMenuId) ? parsed.activeMenuId : defaultMenuId,
          shopMode: isValidShopMode(parsed.shopMode) ? parsed.shopMode : defaultTripId,
          storeFilter: parsed.storeFilter === 'all' || stores.some((s) => s.id === parsed.storeFilter) ? (parsed.storeFilter || 'all') : 'all',
          activeDay: dayIds.includes(parsed.activeDay) ? parsed.activeDay : todayId,
          shopDay: dayIds.includes(parsed.shopDay) ? parsed.shopDay : todayId,
          checkedShop: parsed.checkedShop && typeof parsed.checkedShop === 'object' ? { ...parsed.checkedShop } : {},
          purchasedOverrides: parsed.purchasedOverrides && typeof parsed.purchasedOverrides === 'object' ? JSON.parse(JSON.stringify(parsed.purchasedOverrides)) : {},
          catalogOverrides: parsed.catalogOverrides && typeof parsed.catalogOverrides === 'object' ? JSON.parse(JSON.stringify(parsed.catalogOverrides)) : {},
          checkedPrep: parsed.checkedPrep && typeof parsed.checkedPrep === 'object' ? { ...parsed.checkedPrep } : {},
          customTargets: validCustom && validCustom.ok ? { kcal: validCustom.kcal, p: validCustom.p } : null,
          lastScaleUndo: (
            parsed.lastScaleUndo &&
            typeof parsed.lastScaleUndo === 'object' &&
            menuPlans.some((m) => m.id === parsed.lastScaleUndo.menuPlanId) &&
            Array.isArray(parsed.lastScaleUndo.entries) &&
            parsed.lastScaleUndo.entries.length > 0
          ) ? JSON.parse(JSON.stringify(parsed.lastScaleUndo)) : null,
          editingCatalogId: null
        };
      }
      return next;
    }

    const Store = {
      init() {
        const parsed = repository.load();
        state = normalizeState(parsed, makeDefaultState());
        if (config.initialTab && VALID_TABS.has(config.initialTab)) {
          state.activeTab = config.initialTab;
        }
      },
      get: () => state,
      save() {
        if (mode === 'guest') return;
        repository.save({ ...state, editingCatalogId: null });
      },
      patch(partial) {
        Object.assign(state, partial);
        Store.save();
      }
    };
    Store.init();

    /* --- Theme State Helper (no DOM writes) --- */
    const Theme = {
      isDark() {
        if (typeof state.darkMode === 'boolean') return state.darkMode;
        return !!isSystemDarkFn();
      },
      toggle() {
        Store.patch({ darkMode: !Theme.isDark() });
        return state.darkMode;
      }
    };

    /* --- Catalog Subsystem --- */
    const Catalog = {
      getEffectiveFood(food) {
        const ov = state.catalogOverrides?.[food.id];
        if (!ov) return { ...food, isOverridden: false };
        return {
          ...food,
          packPrice: ov.packPrice != null ? ov.packPrice : food.packPrice,
          packSize: ov.packSize != null && ov.packSize > 0 ? ov.packSize : food.packSize,
          packLabel: ov.packLabel ? ov.packLabel : food.packLabel,
          store: ov.store ? ov.store : food.store,
          isOverridden: true
        };
      },
      getEffectiveShopItem(item) {
        const ov = item.foodId ? state.catalogOverrides?.[item.foodId] : null;
        const packSize = ov && ov.packSize > 0 ? ov.packSize : item.packSize;
        const packPrice = ov && ov.packPrice != null ? ov.packPrice : item.packPrice;
        const packLabel = ov && ov.packLabel ? ov.packLabel : item.packLabel;
        const store = ov && ov.store && ov.store !== 'pantry' && storeMetaMap[ov.store] ? ov.store : item.store;
        const totalNeed = Object.values(item.dayUsage || {}).reduce((s, v) => s + (v || 0), 0);
        const isLoose = isLooseWeightStore(store);
        const weekQtyLabel = isLoose
          ? fmtMarketQty(totalNeed, item)
          : formatPackQty(totalNeed > 0 ? Math.ceil(totalNeed / packSize) : 1, packLabel);
        const weekPrice = isLoose
          ? Math.round((totalNeed / packSize) * packPrice)
          : (totalNeed > 0 ? Math.ceil(totalNeed / packSize) : 1) * packPrice;
        return {
          ...item,
          store,
          packSize,
          packPrice,
          packLabel,
          week: {
            qty: weekQtyLabel,
            price: weekPrice
          },
          isCatalogOverridden: !!ov
        };
      },
      getPantryStaples() {
        return foodItems
          .filter((f) => f.isPantry && !f.isArchived)
          .map(Catalog.getEffectiveFood);
      },
      getActiveFoods() {
        return foodItems
          .filter((f) => !f.isArchived)
          .map(Catalog.getEffectiveFood);
      },
      validateFoodInput(raw, { existing = null, partial = false } = {}) {
        const VALID_ROLES = new Set(['protein', 'carb', 'fat', 'dairy', 'fixed']);
        const src = raw && typeof raw === 'object' ? raw : {};
        const merged = partial && existing ? { ...existing, ...src } : src;
        const fieldErrors = {};
        const toNum = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

        const name = typeof merged.name === 'string' ? merged.name.trim() : '';
        if (!name || name.length > 100) fieldErrors.name = 'Tên thực phẩm phải từ 1 đến 100 ký tự.';

        const cat = typeof merged.cat === 'string' ? merged.cat.trim() : '';
        if (!cat || cat.length > 60) fieldErrors.cat = 'Vui lòng chọn nhóm thực phẩm hợp lệ.';

        const macroRole = typeof merged.macroRole === 'string' ? merged.macroRole.trim() : '';
        if (!VALID_ROLES.has(macroRole)) fieldErrors.macroRole = 'Vai trò macro phải là protein, carb, fat, dairy hoặc fixed.';

        const baseQty = toNum(merged.baseQty);
        if (!Number.isFinite(baseQty) || baseQty <= 0) fieldErrors.baseQty = 'Định lượng chuẩn phải lớn hơn 0.';

        const baseUnit = typeof merged.baseUnit === 'string' ? merged.baseUnit.trim() : '';
        if (!baseUnit || baseUnit.length > 20) fieldErrors.baseUnit = 'Vui lòng nhập đơn vị dinh dưỡng.';

        const kcal = toNum(merged.kcal);
        const p = toNum(merged.p);
        const c = toNum(merged.c);
        const f = toNum(merged.f);
        if (!Number.isFinite(kcal) || kcal < 0) fieldErrors.kcal = 'Kcal không được âm.';
        if (!Number.isFinite(p) || p < 0) fieldErrors.p = 'Đạm (P) không được âm.';
        if (!Number.isFinite(c) || c < 0) fieldErrors.c = 'Carb (C) không được âm.';
        if (!Number.isFinite(f) || f < 0) fieldErrors.f = 'Fat (F) không được âm.';

        const packSize = toNum(merged.packSize);
        if (!Number.isFinite(packSize) || packSize <= 0) fieldErrors.packSize = 'Kích cỡ pack phải lớn hơn 0.';

        const packUnit = typeof merged.packUnit === 'string' ? merged.packUnit.trim() : '';
        if (!packUnit || packUnit.length > 20) fieldErrors.packUnit = 'Vui lòng nhập đơn vị pack.';

        const packLabel = typeof merged.packLabel === 'string' ? merged.packLabel.trim() : '';
        if (!packLabel || packLabel.length > 80) fieldErrors.packLabel = 'Vui lòng nhập quy cách hiển thị (tối đa 80 ký tự).';

        const packPrice = toNum(merged.packPrice);
        if (!Number.isFinite(packPrice) || packPrice < 0) fieldErrors.packPrice = 'Giá pack không được âm.';

        const isPantry = Boolean(merged.isPantry);
        const isArchived = Boolean(merged.isArchived);
        const estimated = Boolean(merged.estimated);
        const validStoreIds = new Set(stores.map((s) => s.id));
        const store = typeof merged.store === 'string' ? merged.store.trim() : '';
        if (isPantry) {
          if (store !== 'pantry' && !validStoreIds.has(store)) fieldErrors.store = 'Cửa hàng không hợp lệ.';
        } else if (!store || store === 'pantry' || !validStoreIds.has(store)) {
          fieldErrors.store = 'Vui lòng chọn nơi mua hợp lệ cho thực phẩm đi chợ.';
        }

        let buyRatio = undefined;
        if (merged.buyRatio !== undefined && merged.buyRatio !== null && merged.buyRatio !== '') {
          const parsedRatio = toNum(merged.buyRatio);
          if (!Number.isFinite(parsedRatio) || parsedRatio <= 0) fieldErrors.buyRatio = 'Tỷ lệ mua phải lớn hơn 0.';
          else buyRatio = parsedRatio;
        }

        const img = typeof merged.img === 'string' ? merged.img.trim() : '';
        const errKeys = Object.keys(fieldErrors);
        if (errKeys.length > 0) {
          return { ok: false, error: fieldErrors[errKeys[0]], fieldErrors };
        }
        const value = {
          name,
          cat,
          macroRole,
          baseQty: +baseQty.toFixed(2),
          baseUnit,
          kcal: +kcal.toFixed(1),
          p: +p.toFixed(1),
          c: +c.toFixed(1),
          f: +f.toFixed(1),
          packSize: +packSize.toFixed(2),
          packUnit,
          packLabel,
          packPrice: Math.round(packPrice),
          store,
          isPantry,
          isArchived,
          estimated,
          img
        };
        if (buyRatio !== undefined) value.buyRatio = buyRatio;
        return { ok: true, value };
      },
      recomputeDerived() {
        foodMap = Object.fromEntries(foodItems.map((f) => [f.id, f]));
        shoppingCategories = computeShoppingCategories();

        for (const plan of menuPlans) {
          for (const day of plan.mealPlan || []) {
            for (const meal of day.meals || []) {
              for (const entry of meal.items || []) {
                const food = foodMap[entry.foodId];
                if (!food) continue;
                const ratio = food.baseQty > 0 ? entry.qty / food.baseQty : 0;
                entry.kcal = +(food.kcal * ratio).toFixed(1);
                entry.p = +(food.p * ratio).toFixed(1);
                entry.c = +(food.c * ratio).toFixed(1);
                entry.f = +(food.f * ratio).toFixed(1);
              }
            }
          }
          plan.shoppingItems = buildShoppingItemsFn(plan.mealPlan, {
            foodMap,
            dayIds,
            stores,
            shoppingTrips,
            categories: shoppingCategories
          });
        }
        effectivePresetCache.clear();
      },
      getBuiltInImages() {
        const seen = new Set();
        const options = [{ img: '', label: 'Biểu tượng nhóm' }];
        for (const f of foodItems) {
          if (f.img && !seen.has(f.img)) {
            seen.add(f.img);
            options.push({ img: f.img, label: f.name });
          }
        }
        return options;
      },
      getReferences(foodId) {
        const references = [];
        let totalEntries = 0;
        for (const plan of menuPlans) {
          for (const day of plan.mealPlan || []) {
            for (const meal of day.meals || []) {
              const count = (meal.items || []).filter((it) => it.foodId === foodId).length;
              if (count > 0) {
                totalEntries += count;
                references.push({
                  menuPlanId: plan.id,
                  menuPlanName: plan.name,
                  dayId: day.id,
                  mealType: meal.type,
                  mealTitle: meal.title,
                  entryCount: count
                });
              }
            }
          }
        }
        return { totalEntries, references };
      },
      createFoodItem(input) {
        const checked = Catalog.validateFoodInput(input, { partial: false });
        if (!checked.ok) return { ok: false, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
        const id = `food_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const food = { id, shopId: id, sourceTemplateId: null, ...checked.value };
        foodItems.push(food);
        Catalog.recomputeDerived();
        return { ok: true, food: { ...food } };
      },
      updateFoodItem(foodId, input, { partial = false } = {}) {
        const idx = foodItems.findIndex((f) => f.id === foodId);
        if (idx < 0) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy thực phẩm.' };
        const existing = foodItems[idx];
        const checked = Catalog.validateFoodInput(input, { existing, partial });
        if (!checked.ok) return { ok: false, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
        const updated = { ...existing, ...checked.value, id: existing.id, shopId: existing.shopId || existing.id };
        foodItems[idx] = updated;
        if (state.catalogOverrides && Object.prototype.hasOwnProperty.call(state.catalogOverrides, foodId)) {
          const nextOv = { ...state.catalogOverrides };
          delete nextOv[foodId];
          state.catalogOverrides = nextOv;
          Store.save();
        }
        Catalog.recomputeDerived();
        return { ok: true, food: { ...updated } };
      },
      toggleFoodPantry(foodId) {
        const existing = foodMap[foodId];
        if (!existing) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy thực phẩm.' };
        const nextPantry = !existing.isPantry;
        const fallbackStore = stores[0]?.id || 'kfm';
        const nextStore = nextPantry ? 'pantry' : (existing.store === 'pantry' ? fallbackStore : existing.store);
        return Catalog.updateFoodItem(foodId, { isPantry: nextPantry, store: nextStore }, { partial: true });
      },
      archiveFoodItem(foodId, archived = true) {
        return Catalog.updateFoodItem(foodId, { isArchived: Boolean(archived) }, { partial: true });
      },
      deleteFoodItem(foodId, { replaceWithFoodId = null } = {}) {
        const idx = foodItems.findIndex((f) => f.id === foodId);
        if (idx < 0) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy thực phẩm.' };
        const { totalEntries, references } = Catalog.getReferences(foodId);
        if (totalEntries > 0 && !replaceWithFoodId) {
          return {
            ok: false,
            code: 'FOOD_ITEM_REFERENCED',
            error: `Thực phẩm đang được dùng trong ${totalEntries} bữa ăn.`,
            totalEntries,
            references
          };
        }
        if (totalEntries > 0 && replaceWithFoodId) {
          if (replaceWithFoodId === foodId) {
            return { ok: false, code: 'INVALID_REPLACEMENT', error: 'Không thể chọn chính thực phẩm đang xóa.' };
          }
          const replacement = foodMap[replaceWithFoodId];
          if (!replacement || replacement.isArchived) {
            return { ok: false, code: 'INVALID_REPLACEMENT', error: 'Thực phẩm thay thế không hợp lệ hoặc đã lưu trữ.' };
          }
          for (const plan of menuPlans) {
            for (const day of plan.mealPlan || []) {
              for (const meal of day.meals || []) {
                for (const entry of meal.items || []) {
                  if (entry.foodId === foodId) {
                    entry.foodId = replaceWithFoodId;
                  }
                }
              }
            }
          }
        }
        foodItems.splice(idx, 1);
        if (state.catalogOverrides && Object.prototype.hasOwnProperty.call(state.catalogOverrides, foodId)) {
          const nextOv = { ...state.catalogOverrides };
          delete nextOv[foodId];
          state.catalogOverrides = nextOv;
          Store.save();
        }
        Catalog.recomputeDerived();
        return { ok: true, deletedId: foodId, replacedWithFoodId: totalEntries > 0 ? replaceWithFoodId : null };
      },
      getOverrideCount() {
        return Object.keys(state.catalogOverrides || {}).length;
      },
      saveOverride(foodId, payload) {
        const next = { ...(state.catalogOverrides || {}), [foodId]: payload };
        Store.patch({ catalogOverrides: next, editingCatalogId: null });
      },
      resetOverride(foodId) {
        const next = { ...(state.catalogOverrides || {}) };
        delete next[foodId];
        Store.patch({ catalogOverrides: next, editingCatalogId: null });
      },
      resetAll() {
        Store.patch({ catalogOverrides: {}, editingCatalogId: null });
      }
    };

    /* --- Menu Subsystem --- */
    const effectivePresetCache = new Map();

    const Menu = {
      getPresets: () => menuPlans,
      getDefaultTargetsWithPct() {
        const pPct = Math.round(((defaultTargets.p * 4) / defaultTargets.kcal) * 100);
        const fPct = Math.round(((defaultTargets.f * 9) / defaultTargets.kcal) * 100);
        return {
          ...defaultTargets,
          pPct,
          fPct,
          cPct: Math.max(0, 100 - pPct - fPct),
          isCustom: false
        };
      },
      getActiveTargets() {
        if (!state.customTargets) {
          return Menu.getDefaultTargetsWithPct();
        }
        const computed = macroEngine.computeAutoMacroTargets(state.customTargets.kcal, state.customTargets.p);
        if (!computed.valid) {
          return Menu.getDefaultTargetsWithPct();
        }
        return { ...computed, isCustom: true };
      },
      getEffectivePreset(presetId) {
        // ADR-0002: Menu Plans are never silently transformed at read time.
        const rawPreset = menuPlans.find((m) => m.id === presetId) || menuPlans[0];
        return {
          ...rawPreset,
          actualAvg: Nutrition.getWeeklyAverage(rawPreset.mealPlan),
          isConstrained: false,
          isCustomScaled: false
        };
      },
      getActivePreset() {
        return Menu.getEffectivePreset(state.activeMenuId);
      },
      getTargetGap(presetId = state.activeMenuId) {
        const preset = Menu.getEffectivePreset(presetId);
        const target = Menu.getActiveTargets();
        const avg = preset.actualAvg || Nutrition.getWeeklyAverage(preset.mealPlan);
        const deltaKcal = Math.round(target.kcal - avg.kcal);
        const deltaP = +(target.p - avg.p).toFixed(1);
        const deltaC = +(target.c - avg.c).toFixed(1);
        const deltaF = +(target.f - avg.f).toFixed(1);
        return {
          target,
          actualAvg: {
            kcal: +avg.kcal.toFixed(1),
            p: +avg.p.toFixed(1),
            c: +avg.c.toFixed(1),
            f: +avg.f.toFixed(1)
          },
          deltaKcal,
          deltaP,
          deltaC,
          deltaF,
          needsScale: Math.abs(deltaKcal) >= 30 || Math.abs(deltaP) >= 5
        };
      },
      previewCustomTargets(rawKcal, rawP, presetId = state.activeMenuId) {
        const computed = macroEngine.computeAutoMacroTargets(rawKcal, rawP);
        if (!computed.valid) {
          return { ...computed, preset: null, currentAvg: null, previewAvg: null, isConstrained: false, weeklyTotal: 0, baseWeeklyTotal: 0, budgetDelta: 0, changedCount: 0, changes: [] };
        }
        const rawPreset = menuPlans.find((m) => m.id === presetId) || menuPlans[0];
        const isDefault = computed.kcal === defaultTargets.kcal && computed.p === defaultTargets.p;
        const currentAvgRaw = Nutrition.getWeeklyAverage(rawPreset.mealPlan);
        const currentAvg = {
          kcal: +currentAvgRaw.kcal.toFixed(1),
          p: +currentAvgRaw.p.toFixed(1),
          c: +currentAvgRaw.c.toFixed(1),
          f: +currentAvgRaw.f.toFixed(1)
        };
        const baseWeeklyTotal = (rawPreset.shoppingItems || [])
          .map(Catalog.getEffectiveShopItem)
          .reduce((s, it) => s + it.week.price, 0);

        const scaled = macroEngine.scaleMealPlan(rawPreset.mealPlan, computed, foodMap);
        const shopItems = buildShoppingItemsFn(scaled.mealPlan, {
          foodMap,
          dayIds,
          stores,
          shoppingTrips,
          categories: shoppingCategories
        }).map(Catalog.getEffectiveShopItem);
        const weeklyTotal = shopItems.reduce((s, it) => s + it.week.price, 0);

        const changes = [];
        for (let dIdx = 0; dIdx < rawPreset.mealPlan.length; dIdx++) {
          const origDay = rawPreset.mealPlan[dIdx];
          const nextDay = scaled.mealPlan[dIdx];
          for (let mIdx = 0; mIdx < origDay.meals.length; mIdx++) {
            const origMeal = origDay.meals[mIdx];
            const nextMeal = nextDay.meals[mIdx];
            for (let eIdx = 0; eIdx < origMeal.items.length; eIdx++) {
              const origIt = origMeal.items[eIdx];
              const nextIt = nextMeal.items[eIdx];
              if (nextIt.qty !== origIt.qty) {
                const food = foodMap[origIt.foodId];
                changes.push({
                  entryId: origIt.id,
                  foodId: origIt.foodId,
                  foodName: food ? food.name : origIt.name,
                  unit: food ? food.baseUnit : 'g',
                  dayId: origDay.id,
                  mealTitle: origMeal.title,
                  oldQty: origIt.qty,
                  newQty: nextIt.qty,
                  newName: nextIt.name
                });
              }
            }
          }
        }

        return {
          ...computed,
          isDefault,
          preset: rawPreset,
          currentAvg,
          previewAvg: scaled.actualAvg,
          isConstrained: scaled.isConstrained,
          weeklyTotal,
          baseWeeklyTotal,
          budgetDelta: weeklyTotal - baseWeeklyTotal,
          changedCount: changes.length,
          changes
        };
      },
      applyMacroScale(rawKcal, rawP, { presetId = state.activeMenuId, saveTarget = true } = {}) {
        const computed = macroEngine.computeAutoMacroTargets(rawKcal, rawP);
        if (!computed.valid) return { ok: false, error: computed.error };
        const rawPreset = menuPlans.find((m) => m.id === presetId) || menuPlans[0];
        if (!rawPreset) return { ok: false, error: 'Không tìm thấy bộ thực đơn.' };

        const scaled = macroEngine.scaleMealPlan(rawPreset.mealPlan, computed, foodMap);
        const undoEntries = [];
        for (let dIdx = 0; dIdx < rawPreset.mealPlan.length; dIdx++) {
          const origDay = rawPreset.mealPlan[dIdx];
          const nextDay = scaled.mealPlan[dIdx];
          for (let mIdx = 0; mIdx < origDay.meals.length; mIdx++) {
            const origMeal = origDay.meals[mIdx];
            const nextMeal = nextDay.meals[mIdx];
            for (let eIdx = 0; eIdx < origMeal.items.length; eIdx++) {
              const origIt = origMeal.items[eIdx];
              const nextIt = nextMeal.items[eIdx];
              if (nextIt.qty !== origIt.qty || nextIt.name !== origIt.name) {
                undoEntries.push({ id: origIt.id, qty: origIt.qty, name: origIt.name });
                origIt.qty = nextIt.qty;
                origIt.name = nextIt.name;
              }
            }
          }
        }

        if (saveTarget) {
          state.customTargets = (computed.kcal === defaultTargets.kcal && computed.p === defaultTargets.p)
            ? null
            : { kcal: computed.kcal, p: computed.p };
        }
        if (undoEntries.length > 0) {
          state.lastScaleUndo = {
            menuPlanId: rawPreset.id,
            appliedAt: new Date().toISOString(),
            target: { kcal: computed.kcal, p: computed.p, c: computed.c, f: computed.f },
            entries: undoEntries
          };
        }
        Store.save();
        Catalog.recomputeDerived();
        return {
          ok: true,
          changedCount: undoEntries.length,
          actualAvg: scaled.actualAvg,
          isConstrained: scaled.isConstrained,
          canUndo: Boolean(state.lastScaleUndo && state.lastScaleUndo.menuPlanId === rawPreset.id)
        };
      },
      getLastScaleUndo(presetId = state.activeMenuId) {
        return state.lastScaleUndo && state.lastScaleUndo.menuPlanId === presetId
          ? state.lastScaleUndo
          : null;
      },
      undoLastMacroScale(presetId = state.activeMenuId) {
        const undo = Menu.getLastScaleUndo(presetId);
        if (!undo) {
          return { ok: false, code: 'NO_UNDO_AVAILABLE', error: 'Không có lần cân chỉnh nào để hoàn tác.' };
        }
        const rawPreset = menuPlans.find((m) => m.id === presetId);
        if (!rawPreset) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
        const restoreMap = new Map(undo.entries.map((e) => [e.id, e]));
        let restoredCount = 0;
        for (const day of rawPreset.mealPlan) {
          for (const meal of day.meals) {
            for (const entry of meal.items) {
              const prev = restoreMap.get(entry.id);
              if (prev) {
                entry.qty = prev.qty;
                entry.name = prev.name;
                restoredCount += 1;
              }
            }
          }
        }
        state.lastScaleUndo = null;
        Store.save();
        Catalog.recomputeDerived();
        return { ok: true, restoredCount };
      },
      setCustomTargets(rawKcal, rawP) {
        const v = macroEngine.validateMacroInput(rawKcal, rawP);
        if (!v.ok) return v;
        if (v.kcal === defaultTargets.kcal && v.p === defaultTargets.p) {
          Store.patch({ customTargets: null });
        } else {
          Store.patch({ customTargets: { kcal: v.kcal, p: v.p } });
        }
        effectivePresetCache.clear();
        return { ok: true, kcal: v.kcal, p: v.p };
      },
      resetCustomTargets() {
        Store.patch({ customTargets: null });
        effectivePresetCache.clear();
      },
      scopeKey(rawKey) {
        return state.activeMenuId === defaultMenuId ? rawKey : `${state.activeMenuId}__${rawKey}`;
      },
      belongsToActiveMenu(key) {
        if (state.activeMenuId === defaultMenuId) {
          return !menuPlans.some((m) => m.id !== defaultMenuId && key.startsWith(`${m.id}__`));
        }
        return key.startsWith(`${state.activeMenuId}__`);
      },
      getPresetStats(preset) {
        const effective = Menu.getEffectivePreset(preset.id);
        const items = effective.shoppingItems.map(Catalog.getEffectiveShopItem);
        const weeklyTotal = items.reduce((s, it) => s + it.week.price, 0);
        const avg = effective.actualAvg || Nutrition.getWeeklyAverage(effective.mealPlan);
        return { weeklyTotal, itemCount: items.length, avgKcal: Math.round(avg.kcal), avgP: Math.round(avg.p) };
      },
      setActiveMenu(menuId) {
        if (!menuPlans.some((m) => m.id === menuId)) return;
        if (state.activeMenuId === menuId) return;
        Store.patch({
          activeMenuId: menuId,
          storeFilter: 'all',
          shopFilter: 'Tất cả',
          searchQuery: '',
          hideChecked: false
        });
      }
    };

    /* --- Inventory Subsystem (Data-Driven FIFO Engine) --- */
    const Inventory = {
      computePeriods(periods, targetIdx, keyFn, modeKind) {
        const toBuy = [];
        const inStock = [];
        const targetPeriod = periods[targetIdx];
        const activeItems = Menu.getActivePreset().shoppingItems;

        activeItems.forEach((rawItem) => {
          const item = Catalog.getEffectiveShopItem(rawItem);
          const u = item.dayUsage || {};
          let stock = 0;
          const sources = [];
          const earlierUnbought = [];

          for (let i = 0; i <= targetIdx; i++) {
            const period = periods[i];
            const need = period.days.reduce((s, d) => s + (u[d] || 0), 0);
            const beforeStock = stock;
            const fromStock = Math.min(stock, need);

            const fromSources = [];
            let remToTake = fromStock;
            while (remToTake > 0 && sources.length > 0) {
              const take = Math.min(sources[0].remain, remToTake);
              fromSources.push(sources[0].label);
              sources[0].remain -= take;
              remToTake -= take;
              if (sources[0].remain <= 0) sources.shift();
            }

            const shortfall = Math.max(0, need - fromStock);
            const checkKey = keyFn(period, item);
            const isBought = !!state.checkedShop[checkKey];
            const override = state.purchasedOverrides?.[checkKey];
            const hasOverride = override !== undefined;

            const isLoose = isLooseWeightStore(item.store);
            const plannedPacks = isLoose
              ? (shortfall > 0 ? +(shortfall / item.packSize).toFixed(2) : 0)
              : (shortfall > 0 ? Math.ceil(shortfall / item.packSize) : 0);
            const plannedQty = isLoose ? shortfall : plannedPacks * item.packSize;
            const plannedPrice = isLoose
              ? Math.round((plannedQty / item.packSize) * item.packPrice)
              : plannedPacks * item.packPrice;

            const srcLabels = [...new Set(fromSources)];
            const futurePeriods = periods.slice(i + 1)
              .filter((fp) => fp.days.some((d) => (u[d] || 0) > 0))
              .map((fp) => fp.label);

            if (i < targetIdx) {
              let addedAmt = 0;
              if (isBought) {
                addedAmt = hasOverride ? Math.max(0, override.qty) : plannedQty;
              } else if (shortfall > 0) {
                earlierUnbought.push(period.label);
              }

              const totalAvail = beforeStock + addedAmt;
              const leftoverFromNew = Math.max(0, (fromStock + addedAmt) - need);
              stock = Math.max(0, totalAvail - need);
              if (leftoverFromNew > 0) {
                sources.push({ label: period.label, remain: leftoverFromNew });
              }
              continue;
            }

            if (need === 0 && !hasOverride) continue;

            if (shortfall > 0 || hasOverride) {
              const actualQty = hasOverride ? Math.max(0, override.qty) : plannedQty;
              const autoPrice = Math.round((actualQty / item.packSize) * item.packPrice);
              const actualPrice = hasOverride
                ? (override.price != null ? override.price : autoPrice)
                : plannedPrice;

              const packQtyLabel = isLoose
                ? fmtMarketQty(plannedQty, item)
                : formatPackQty(plannedPacks, item.packLabel);
              const activeQtyLabel = hasOverride
                ? fmtMarketQty(actualQty, item)
                : packQtyLabel;

              const afterStock = Math.max(0, (beforeStock - fromStock) + actualQty - shortfall);
              const unmet = Math.max(0, shortfall - actualQty);

              const lines = [];
              const scopeWord = modeKind === 'trip' ? period.label : 'hôm nay';
              if (fromStock > 0) {
                lines.push(`Đã có ${fmtQty(fromStock, item.packUnit)} từ ${srcLabels.join(', ')}, mua thêm ${packQtyLabel}`);
              }
              if (need > 0) {
                lines.push(`Cần dùng ${scopeWord}: ${fmtQty(need, item.packUnit)}`);
              }
              if (hasOverride) {
                lines.push(`Thực tế đã nhập: ${fmtQty(actualQty, item.packUnit)} (${fmtVnd(actualPrice)}) · Quy định: ${packQtyLabel}`);
                if (unmet > 0) {
                  lines.push(`Thiếu ${fmtQty(unmet, item.packUnit)} so với định lượng ${scopeWord}`);
                } else if (afterStock > 0) {
                  lines.push(`Còn dư ${fmtQty(afterStock, item.packUnit)}${futurePeriods.length ? ` cho ${futurePeriods.join(', ')}` : ''}`);
                }
              } else {
                if (earlierUnbought.length > 0 && fromStock === 0) {
                  lines.push(`Chưa đánh dấu mua ở ${earlierUnbought.join(', ')}`);
                }
                if (afterStock > 0) {
                  const nextText = futurePeriods.length ? ` cho ${futurePeriods.join(', ')}` : '';
                  lines.push(`Chưa dùng hết: ${fmtQty(afterStock, item.packUnit)}${nextText}`);
                } else if (isLoose && plannedQty > 0) {
                  lines.push(`Mua cân lẻ tại ${getStoreMeta(item.store).short} vừa đủ dùng cho ${scopeWord}`);
                } else if (plannedPacks > 0) {
                  lines.push(`Dùng hết trọn pack trong ${scopeWord}`);
                }
              }

              let shortNote = '';
              if (hasOverride) {
                if (unmet > 0) shortNote = `Thiếu ${fmtQty(unmet, item.packUnit)}`;
                else if (afterStock > 0) shortNote = `Dư ${fmtQty(afterStock, item.packUnit)}${futurePeriods.length ? ` cho ${futurePeriods.join(', ')}` : ''}`;
                else shortNote = `Khớp đủ ${scopeWord}`;
              } else if (earlierUnbought.length > 0 && fromStock === 0) {
                shortNote = `Chưa mua ở ${earlierUnbought.join(', ')}`;
              } else if (afterStock > 0) {
                shortNote = `Dư ${fmtQty(afterStock, item.packUnit)}${futurePeriods.length ? ` cho ${futurePeriods.join(', ')}` : ''}`;
              } else {
                shortNote = '';
              }

              toBuy.push({
                ...item,
                checkKey,
                scopeLabel: targetPeriod.fullLabel,
                need,
                fromStock,
                fromSourceLabels: srcLabels,
                plannedPacks,
                plannedQty,
                plannedPrice,
                actualQty,
                hasOverride,
                overridePrice: hasOverride ? override.price : null,
                afterStock,
                futurePeriods,
                shortNote,
                activeQty: activeQtyLabel,
                activePrice: actualPrice,
                lines
              });
            } else if (need > 0) {
              const afterStock = Math.max(0, beforeStock - fromStock);
              const scopeWord = modeKind === 'trip' ? targetPeriod.label : 'hôm nay';
              const lines = [
                `Trừ ${fmtQty(need, item.packUnit)} từ pack đã mua (${srcLabels.join(', ')})`,
                afterStock > 0
                  ? `Tồn kho: ${fmtQty(beforeStock, item.packUnit)}, còn ${fmtQty(afterStock, item.packUnit)}${futurePeriods.length ? ` (cho ${futurePeriods.join(', ')})` : ''}`
                  : `Tồn kho: ${fmtQty(beforeStock, item.packUnit)}, dùng hết trọn pack sau ${scopeWord}`
              ];
              inStock.push({
                ...item,
                checkKey,
                scopeLabel: targetPeriod.fullLabel,
                need,
                beforeStock,
                afterStock,
                fromSourceLabels: srcLabels,
                futurePeriods,
                shortNote: afterStock > 0
                  ? `Từ ${srcLabels.join(', ')} (còn ${fmtQty(afterStock, item.packUnit)})`
                  : `Từ ${srcLabels.join(', ')} (hết sau ${scopeWord})`,
                activeQty: `Trừ ${fmtQty(need, item.packUnit)}`,
                activePrice: 0,
                lines
              });
            }
          }
        });

        return { toBuy, inStock };
      },
      getScoped() {
        const adhocRows = buildScopedAdhocItems();
        if (state.shopMode === 'day') {
          const idx = Math.max(0, dayIds.indexOf(state.shopDay));
          const computed = Inventory.computePeriods(dayPeriods, idx, (p, it) => Menu.scopeKey(`day_${p.id}_${it.id}`), 'day');
          return { toBuy: [...computed.toBuy, ...adhocRows], inStock: computed.inStock };
        }
        const tripIdx = shoppingTrips.findIndex((t) => t.id === state.shopMode);
        if (tripIdx >= 0) {
          const computed = Inventory.computePeriods(shoppingTrips, tripIdx, (p, it) => Menu.scopeKey(`${p.id}_${it.id}`), 'trip');
          return { toBuy: [...computed.toBuy, ...adhocRows], inStock: computed.inStock };
        }

        const activeItems = Menu.getActivePreset().shoppingItems;
        const res = activeItems.map((rawItem) => {
          const item = Catalog.getEffectiveShopItem(rawItem);
          const checkKey = Menu.scopeKey(`week_${item.id}`);
          const totalNeed = Object.values(item.dayUsage || {}).reduce((s, v) => s + (v || 0), 0);
          const isLoose = isLooseWeightStore(item.store);
          const plannedPacks = isLoose
            ? (totalNeed > 0 ? +(totalNeed / item.packSize).toFixed(2) : 0)
            : (totalNeed > 0 ? Math.ceil(totalNeed / item.packSize) : 1);
          const plannedQty = isLoose ? totalNeed : plannedPacks * item.packSize;
          const plannedPrice = isLoose
            ? Math.round((plannedQty / item.packSize) * item.packPrice)
            : plannedPacks * item.packPrice;
          const override = state.purchasedOverrides?.[checkKey];
          const hasOverride = override !== undefined;
          const actualQty = hasOverride ? Math.max(0, override.qty) : plannedQty;
          const autoPrice = Math.round((actualQty / item.packSize) * item.packPrice);
          const activePrice = hasOverride
            ? (override.price != null ? override.price : autoPrice)
            : plannedPrice;
          const activeQty = hasOverride
            ? fmtMarketQty(actualQty, item)
            : (isLoose ? fmtMarketQty(plannedQty, item) : formatPackQty(plannedPacks, item.packLabel));

          return {
            ...item,
            checkKey,
            scopeLabel: 'Cả tuần (T2 – CN)',
            need: totalNeed,
            plannedPacks,
            plannedQty,
            plannedPrice,
            actualQty,
            hasOverride,
            overridePrice: hasOverride ? override.price : null,
            activeQty,
            activePrice,
            shortNote: hasOverride ? `QĐ: ${fmtQty(plannedQty, item.packUnit)}` : ''
          };
        });

        return { toBuy: [...res, ...adhocRows], inStock: [] };
      },
      filter(list, applyHideChecked = true) {
        const q = (state.searchQuery || '').trim().toLowerCase();
        return list.filter((item) => {
          if (state.storeFilter !== 'all' && item.store !== state.storeFilter) return false;
          if (state.shopFilter !== 'Tất cả' && item.cat !== state.shopFilter) return false;
          if (applyHideChecked && state.hideChecked && state.checkedShop[item.checkKey]) return false;
          if (q) {
            const text = `${item.name} ${item.activeQty} ${(item.lines || []).join(' ')} ${getStoreMeta(item.store).label}`.toLowerCase();
            if (!text.includes(q)) return false;
          }
          return true;
        });
      },
      getActiveFilterCount() {
        let count = 0;
        if (state.shopMode === 'week' || state.shopMode === 'day') count += 1;
        if (state.shopFilter !== 'Tất cả') count += 1;
        if (state.hideChecked) count += 1;
        if ((state.searchQuery || '').trim()) count += 1;
        return count;
      }
    };

    /* --- Stores & Shopping Trips Subsystem --- */
    const STORE_TONE_SET = new Set(VALID_STORE_TONES);
    const RESERVED_STORE_IDS = new Set(['all', 'pantry']);
    const RESERVED_TRIP_IDS = new Set(['week', 'day']);

    function syncStoreAndTripBindings() {
      rebuildStoreAndTripMaps();
      let stateChanged = false;
      if (state.storeFilter !== 'all' && !storeMetaMap[state.storeFilter]) {
        state.storeFilter = 'all';
        stateChanged = true;
      }
      if (!isValidShopMode(state.shopMode)) {
        state.shopMode = defaultTripId;
        stateChanged = true;
      }
      if (stateChanged) Store.save();
      Catalog.recomputeDerived();
    }

    const Stores = {
      validateInput(raw, { existing = null, partial = false } = {}) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const merged = partial && existing ? { ...existing, ...src } : src;
        const fieldErrors = {};

        const label = typeof merged.label === 'string' ? merged.label.trim() : '';
        if (!label || label.length > 80) fieldErrors.label = 'Tên cửa hàng phải từ 1 đến 80 ký tự.';

        const short = typeof merged.short === 'string' ? merged.short.trim() : '';
        if (!short || short.length > 30) fieldErrors.short = 'Tên ngắn gọn phải từ 1 đến 30 ký tự.';

        const tone = typeof merged.tone === 'string' ? merged.tone.trim() : '';
        if (!STORE_TONE_SET.has(tone)) fieldErrors.tone = 'Màu hiển thị không hợp lệ.';

        const isLooseWeight = Boolean(merged.isLooseWeight);
        const errKeys = Object.keys(fieldErrors);
        if (errKeys.length > 0) {
          return { ok: false, error: fieldErrors[errKeys[0]], fieldErrors };
        }
        return { ok: true, value: { label, short, tone, isLooseWeight } };
      },
      getReferences(storeId) {
        const foods = foodItems
          .filter((f) => f.store === storeId)
          .map((f) => ({ id: f.id, name: f.name, cat: f.cat, isPantry: Boolean(f.isPantry), isArchived: Boolean(f.isArchived) }));
        const matchedAdhoc = adhocItems
          .filter((a) => a.store === storeId)
          .map((a) => ({ id: a.id, name: a.name || '' }));
        return {
          foodCount: foods.length,
          adhocCount: matchedAdhoc.length,
          totalReferences: foods.length + matchedAdhoc.length,
          foods,
          adhocItems: matchedAdhoc
        };
      },
      create(input) {
        const checked = Stores.validateInput(input, { partial: false });
        if (!checked.ok) return { ok: false, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
        let id = `store_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        while (RESERVED_STORE_IDS.has(id)) id = `store_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const maxOrder = stores.reduce((m, s) => Math.max(m, s.sortOrder ?? 0), 0);
        const store = { id, ...checked.value, sortOrder: maxOrder + 1 };
        stores.push(store);
        syncStoreAndTripBindings();
        return { ok: true, store: { ...store } };
      },
      update(storeId, input, { partial = false } = {}) {
        const idx = stores.findIndex((s) => s.id === storeId);
        if (idx < 0) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy cửa hàng.' };
        const existing = stores[idx];
        const checked = Stores.validateInput(input, { existing, partial });
        if (!checked.ok) return { ok: false, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
        const updated = { ...existing, ...checked.value, id: existing.id, sortOrder: existing.sortOrder };
        stores[idx] = updated;
        syncStoreAndTripBindings();
        return { ok: true, store: { ...updated } };
      },
      reorder(storeIds) {
        if (!Array.isArray(storeIds) || storeIds.length !== stores.length) {
          return { ok: false, code: 'VALIDATION_ERROR', error: 'Danh sách thứ tự cửa hàng không hợp lệ.' };
        }
        const byId = new Map(stores.map((s) => [s.id, s]));
        const seen = new Set();
        const next = [];
        for (const id of storeIds) {
          if (!byId.has(id) || seen.has(id)) {
            return { ok: false, code: 'VALIDATION_ERROR', error: 'Thứ tự cửa hàng phải chứa đầy đủ và không trùng lặp.' };
          }
          seen.add(id);
          next.push({ ...byId.get(id), sortOrder: next.length + 1 });
        }
        stores = next;
        syncStoreAndTripBindings();
        return { ok: true, stores: [...stores] };
      },
      remove(storeId, { replaceWithStoreId = null } = {}) {
        const target = stores.find((s) => s.id === storeId);
        if (!target) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy cửa hàng.' };
        if (stores.length <= 1) {
          return { ok: false, code: 'LAST_STORE_BLOCKED', error: 'Không thể xóa cửa hàng cuối cùng.' };
        }
        const refs = Stores.getReferences(storeId);
        const cleanRep = typeof replaceWithStoreId === 'string' && replaceWithStoreId.trim() ? replaceWithStoreId.trim() : null;
        if (refs.totalReferences > 0 && !cleanRep) {
          return {
            ok: false,
            code: 'STORE_REFERENCED',
            error: `Cửa hàng đang được gán cho ${refs.totalReferences} mục.`,
            ...refs
          };
        }
        if (cleanRep) {
          if (cleanRep === storeId || !stores.some((s) => s.id === cleanRep)) {
            return { ok: false, code: 'INVALID_REPLACEMENT', error: 'Cửa hàng thay thế không hợp lệ.' };
          }
          for (const f of foodItems) {
            if (f.store === storeId) f.store = cleanRep;
          }
          for (const a of adhocItems) {
            if (a.store === storeId) a.store = cleanRep;
          }
        }
        if (state.catalogOverrides && typeof state.catalogOverrides === 'object') {
          const nextOv = { ...state.catalogOverrides };
          let ovChanged = false;
          for (const [k, ov] of Object.entries(nextOv)) {
            if (ov && ov.store === storeId) {
              if (cleanRep) nextOv[k] = { ...ov, store: cleanRep };
              else {
                const copy = { ...ov };
                delete copy.store;
                if (Object.keys(copy).length > 0) nextOv[k] = copy;
                else delete nextOv[k];
              }
              ovChanged = true;
            }
          }
          if (ovChanged) {
            state.catalogOverrides = nextOv;
            Store.save();
          }
        }
        stores = stores.filter((s) => s.id !== storeId).map((s, idx) => ({ ...s, sortOrder: idx + 1 }));
        syncStoreAndTripBindings();
        return { ok: true, deletedId: storeId, replacedWithStoreId: refs.totalReferences > 0 ? cleanRep : null };
      }
    };

    const Trips = {
      validateSchedule(rawTrips) {
        if (!Array.isArray(rawTrips) || rawTrips.length === 0) {
          return { ok: false, error: 'Cần ít nhất 1 đợt đi chợ.' };
        }
        if (rawTrips.length > dayIds.length) {
          return { ok: false, error: `Tối đa ${dayIds.length} đợt đi chợ trong một tuần.` };
        }
        const idxMap = new Map(dayIds.map((id, idx) => [id, idx]));
        const seenIds = new Set();
        const seenDays = new Map();
        const normalized = [];

        for (let i = 0; i < rawTrips.length; i++) {
          const raw = rawTrips[i] && typeof rawTrips[i] === 'object' ? rawTrips[i] : {};
          const label = typeof raw.label === 'string' ? raw.label.trim() : '';
          if (!label || label.length > 40) {
            return { ok: false, error: `Tên đợt đi chợ #${i + 1} phải từ 1 đến 40 ký tự.` };
          }
          const id = typeof raw.id === 'string' && raw.id.trim()
            ? raw.id.trim()
            : `trip_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 5)}`;
          if (RESERVED_TRIP_IDS.has(id) || seenIds.has(id)) {
            return { ok: false, error: `Mã đợt đi chợ "${id}" không hợp lệ hoặc bị trùng.` };
          }
          seenIds.add(id);

          if (!Array.isArray(raw.days) || raw.days.length === 0) {
            return { ok: false, error: `Đợt "${label}" cần được gán ít nhất 1 ngày.` };
          }
          const tripDays = [];
          for (const d of raw.days) {
            if (!idxMap.has(d)) return { ok: false, error: `Ngày "${d}" không hợp lệ.` };
            if (seenDays.has(d)) {
              return { ok: false, error: `Ngày ${d} bị trùng giữa "${seenDays.get(d)}" và "${label}".` };
            }
            seenDays.set(d, label);
            tripDays.push(d);
          }
          tripDays.sort((a, b) => idxMap.get(a) - idxMap.get(b));
          const explicitFull = typeof raw.fullLabel === 'string' && raw.fullLabel.trim() ? raw.fullLabel.trim() : '';
          normalized.push({
            id,
            label,
            fullLabel: explicitFull || formatTripFullLabel(label, tripDays, dayIds),
            days: tripDays,
            sortOrder: i + 1
          });
        }

        const missing = dayIds.filter((d) => !seenDays.has(d));
        if (missing.length > 0) {
          return { ok: false, error: `Lịch đi chợ còn thiếu ngày: ${missing.join(', ')}.` };
        }
        return { ok: true, value: normalized };
      },
      save(rawTrips, { reassignTripMap = null } = {}) {
        const checked = Trips.validateSchedule(rawTrips);
        if (!checked.ok) return { ok: false, code: 'VALIDATION_ERROR', error: checked.error };
        shoppingTrips = checked.value;
        const validTripIds = new Set(shoppingTrips.map((t) => t.id));
        for (const item of adhocItems) {
          if (item.scopeType === 'trip' && (!item.tripId || !validTripIds.has(item.tripId))) {
            const mapped = reassignTripMap?.get(item.tripId);
            item.tripId = mapped && validTripIds.has(mapped) ? mapped : shoppingTrips[0].id;
          }
        }
        template.adhocItems = adhocItems;
        syncStoreAndTripBindings();
        return { ok: true, shoppingTrips: [...shoppingTrips] };
      },
      remove(tripId, { mergeIntoTripId = null } = {}) {
        const idx = shoppingTrips.findIndex((t) => t.id === tripId);
        if (idx < 0) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy đợt đi chợ.' };
        if (shoppingTrips.length <= 1) {
          return { ok: false, code: 'LAST_TRIP_BLOCKED', error: 'Không thể xóa đợt đi chợ cuối cùng.' };
        }
        const target = shoppingTrips[idx];
        const remaining = shoppingTrips.filter((t) => t.id !== tripId);
        const mergeTarget = mergeIntoTripId
          ? remaining.find((t) => t.id === mergeIntoTripId)
          : (shoppingTrips[idx - 1] || remaining[0]);
        if (!mergeTarget) {
          return { ok: false, code: 'INVALID_MERGE_TARGET', error: 'Đợt nhận gộp ngày không hợp lệ.' };
        }
        const idxMap = new Map(dayIds.map((id, i) => [id, i]));
        const nextTrips = remaining.map((t) => {
          if (t.id !== mergeTarget.id) return { id: t.id, label: t.label, days: t.days };
          const mergedDays = [...new Set([...t.days, ...target.days])].sort((a, b) => idxMap.get(a) - idxMap.get(b));
          return { id: t.id, label: t.label, days: mergedDays };
        });
        return Trips.save(nextTrips, { reassignTripMap: new Map([[tripId, mergeTarget.id]]) });
      }
    };

    /* --- Ad-hoc Shopping Items Subsystem --- */
    const Adhoc = {
      validateInput(raw, { existing = null, partial = false } = {}) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const merged = partial && existing ? { ...existing, ...src } : src;
        const fieldErrors = {};

        const parsePrice = (v) => {
          if (typeof v === 'string' && v.trim() === '') return NaN;
          if (v === null || v === undefined || typeof v === 'boolean') return NaN;
          const n = Number(v);
          return Number.isFinite(n) && n >= 0 ? Math.round(n) : NaN;
        };

        const name = typeof merged.name === 'string' ? merged.name.trim() : '';
        if (!name || name.length > 100) fieldErrors.name = 'Tên món phải từ 1 đến 100 ký tự.';

        const cat = typeof merged.cat === 'string' ? merged.cat.trim() : '';
        if (!cat || cat.length > 60) fieldErrors.cat = 'Vui lòng chọn hoặc nhập nhóm hợp lệ.';

        const qtyLabel = typeof merged.qtyLabel === 'string' ? merged.qtyLabel.trim() : '';
        if (!qtyLabel || qtyLabel.length > 60) fieldErrors.qtyLabel = 'Vui lòng nhập số lượng / đơn vị.';

        const estimatedPrice = parsePrice(merged.estimatedPrice === undefined ? 0 : merged.estimatedPrice);
        if (!Number.isFinite(estimatedPrice)) fieldErrors.estimatedPrice = 'Giá dự kiến phải là số không âm.';

        let actualPrice = null;
        if (merged.actualPrice !== undefined && merged.actualPrice !== null && !(typeof merged.actualPrice === 'string' && merged.actualPrice.trim() === '')) {
          const parsedActual = parsePrice(merged.actualPrice);
          if (!Number.isFinite(parsedActual)) fieldErrors.actualPrice = 'Giá thực tế phải là số không âm.';
          else actualPrice = parsedActual;
        }

        const validStoreIds = new Set(stores.map((s) => s.id));
        const store = typeof merged.store === 'string' ? merged.store.trim() : '';
        if (!store || RESERVED_STORE_IDS.has(store) || !validStoreIds.has(store)) {
          fieldErrors.store = 'Vui lòng chọn nơi mua hợp lệ.';
        }

        const scopeType = typeof merged.scopeType === 'string' ? merged.scopeType.trim() : '';
        let tripId = null;
        let dayId = null;
        if (scopeType === 'trip') {
          const candidateTrip = typeof merged.tripId === 'string' ? merged.tripId.trim() : '';
          if (!candidateTrip || !shoppingTrips.some((t) => t.id === candidateTrip)) {
            fieldErrors.tripId = 'Vui lòng chọn đợt đi chợ hợp lệ.';
          } else {
            tripId = candidateTrip;
          }
        } else if (scopeType === 'day') {
          const candidateDay = typeof merged.dayId === 'string' ? merged.dayId.trim() : '';
          if (!candidateDay || !dayIds.includes(candidateDay)) {
            fieldErrors.dayId = 'Vui lòng chọn ngày đi chợ hợp lệ.';
          } else {
            dayId = candidateDay;
          }
        } else {
          fieldErrors.scopeType = 'Phạm vi phải là đợt đi chợ hoặc theo ngày.';
        }

        const note = typeof merged.note === 'string' ? merged.note.trim().slice(0, 160) : '';
        const isChecked = src.isChecked !== undefined
          ? Boolean(src.isChecked)
          : (existing ? Boolean(existing.isChecked) : false);

        const errKeys = Object.keys(fieldErrors);
        if (errKeys.length > 0) {
          return { ok: false, error: fieldErrors[errKeys[0]], fieldErrors };
        }
        return {
          ok: true,
          value: { name, cat, qtyLabel, estimatedPrice, actualPrice, store, scopeType, tripId, dayId, note, isChecked }
        };
      },
      create(input) {
        const checked = Adhoc.validateInput(input, { partial: false });
        if (!checked.ok) return { ok: false, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
        const id = `adhoc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const now = new Date().toISOString();
        const maxOrder = adhocItems.reduce((m, a) => Math.max(m, a.sortOrder ?? 0), 0);
        const adhocItem = { id, ...checked.value, sortOrder: maxOrder + 1, createdAt: now, updatedAt: now };
        adhocItems.push(adhocItem);
        template.adhocItems = adhocItems;
        const key = getAdhocCheckKey(id);
        if (adhocItem.isChecked) state.checkedShop[key] = true;
        else delete state.checkedShop[key];
        shoppingCategories = computeShoppingCategories();
        Store.save();
        return { ok: true, adhocItem: { ...adhocItem } };
      },
      update(id, input, { partial = false } = {}) {
        const idx = adhocItems.findIndex((a) => a.id === id);
        if (idx < 0) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy món mua thêm.' };
        const existing = adhocItems[idx];
        const checked = Adhoc.validateInput(input, { existing, partial });
        if (!checked.ok) return { ok: false, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
        const updated = { ...existing, ...checked.value, id: existing.id, updatedAt: new Date().toISOString() };
        adhocItems[idx] = updated;
        template.adhocItems = adhocItems;
        const key = getAdhocCheckKey(id);
        if (updated.isChecked) state.checkedShop[key] = true;
        else delete state.checkedShop[key];
        shoppingCategories = computeShoppingCategories();
        Store.save();
        return { ok: true, adhocItem: { ...updated } };
      },
      toggle(id) {
        const existing = adhocItems.find((a) => a.id === id);
        if (!existing) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy món mua thêm.' };
        return Adhoc.update(id, { isChecked: !existing.isChecked }, { partial: true });
      },
      remove(id) {
        const idx = adhocItems.findIndex((a) => a.id === id);
        if (idx < 0) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy món mua thêm.' };
        adhocItems.splice(idx, 1);
        template.adhocItems = adhocItems;
        delete state.checkedShop[getAdhocCheckKey(id)];
        shoppingCategories = computeShoppingCategories();
        Store.save();
        return { ok: true, deletedId: id };
      }
    };

    /* --- Menu Plan, Meal & Meal Entry CRUD Subsystem --- */
    const VALID_MENU_TONES = new Set(['emerald', 'sky', 'amber', 'orange', 'rose', 'purple', 'neutral']);

    function formatEntryName(food, qty) {
      const sp = food.baseUnit === 'g' || food.baseUnit === 'ml' ? '' : ' ';
      return `${food.name} (${qty}${sp}${food.baseUnit})`;
    }

    const MenuCrud = {
      getBuiltInMealImages() {
        const options = [{ key: '', img: '', label: 'Biểu tượng mặc định' }];
        for (const [key, img] of Object.entries(mealImages || {})) {
          options.push({ key, img, label: key });
        }
        return options;
      },
      validateMenuPlanInput(raw, { existing = null, partial = false } = {}) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const merged = partial && existing ? { ...existing, ...src } : src;
        const name = typeof merged.name === 'string' ? merged.name.trim() : '';
        if (!name || name.length > 40) return { ok: false, error: 'Tên ngắn thực đơn phải từ 1 đến 40 ký tự.' };
        const rawFull = typeof merged.fullName === 'string' ? merged.fullName.trim() : '';
        const fullName = rawFull || name;
        if (!fullName || fullName.length > 80) return { ok: false, error: 'Tên đầy đủ thực đơn phải từ 1 đến 80 ký tự.' };
        const subtitle = typeof merged.subtitle === 'string' ? merged.subtitle.trim().slice(0, 160) : '';
        const tone = merged.tone ? String(merged.tone).trim() : 'emerald';
        if (!VALID_MENU_TONES.has(tone)) return { ok: false, error: 'Màu hiển thị không hợp lệ.' };
        const heroImg = typeof merged.heroImg === 'string' ? merged.heroImg.trim() : '';
        const highlights = Array.isArray(merged.highlights)
          ? merged.highlights.map((h) => String(h || '').trim()).filter(Boolean).slice(0, 6)
          : [];
        return { ok: true, value: { name, fullName, subtitle, tone, heroImg, highlights } };
      },
      createMenuPlan(input) {
        const checked = MenuCrud.validateMenuPlanInput(input, { partial: false });
        if (!checked.ok) return { ok: false, code: 'VALIDATION_ERROR', error: checked.error };
        const id = `plan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const plan = {
          id,
          sourceTemplateId: null,
          ...checked.value,
          mealPlan: days.map((d) => ({ id: d.id, short: d.short, label: d.label, tag: '', meals: [] })),
          shoppingItems: [],
          prepSteps: []
        };
        menuPlans.push(plan);
        template.menuPlans = menuPlans;
        Catalog.recomputeDerived();
        return { ok: true, menuPlan: plan };
      },
      duplicateMenuPlan(sourceId, input = {}) {
        const source = menuPlans.find((m) => m.id === sourceId);
        if (!source) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
        const id = `plan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const clone = JSON.parse(JSON.stringify(source));
        clone.id = id;
        clone.sourceTemplateId = null;
        clone.name = (typeof input.name === 'string' && input.name.trim() ? input.name.trim() : `${source.name} (bản sao)`).slice(0, 40);
        clone.fullName = (typeof input.fullName === 'string' && input.fullName.trim() ? input.fullName.trim() : `${source.fullName} (bản sao)`).slice(0, 80);
        clone.mealPlan = clone.mealPlan.map((d) => ({
          ...d,
          meals: (d.meals || []).map((m, mIdx) => {
            const newMealId = `${id}__${d.id}__m${mIdx}`;
            return {
              ...m,
              id: newMealId,
              items: (m.items || []).map((it, eIdx) => ({ ...it, id: `${newMealId}__e${eIdx}` }))
            };
          })
        }));
        menuPlans.push(clone);
        template.menuPlans = menuPlans;
        Catalog.recomputeDerived();
        return { ok: true, menuPlan: clone };
      },
      updateMenuPlan(planId, input, { partial = false } = {}) {
        const idx = menuPlans.findIndex((m) => m.id === planId);
        if (idx < 0) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
        const checked = MenuCrud.validateMenuPlanInput(input, { existing: menuPlans[idx], partial });
        if (!checked.ok) return { ok: false, code: 'VALIDATION_ERROR', error: checked.error };
        Object.assign(menuPlans[idx], checked.value);
        return { ok: true, menuPlan: menuPlans[idx] };
      },
      deleteMenuPlan(planId) {
        const idx = menuPlans.findIndex((m) => m.id === planId);
        if (idx < 0) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
        if (menuPlans.length <= 1) {
          return { ok: false, code: 'LAST_MENU_PLAN_BLOCKED', error: 'Không thể xóa bộ thực đơn cuối cùng.' };
        }
        const oldDefaultMenuId = defaultMenuId;
        menuPlans.splice(idx, 1);
        defaultMenuId = menuPlans[0]?.id || 'default';
        template.menuPlans = menuPlans;
        let stateChanged = false;
        if (state.checkedPrep && typeof state.checkedPrep === 'object') {
          const nextCheckedPrep = {};
          if (planId !== oldDefaultMenuId) {
            const deletedPrefix = `${planId}__`;
            for (const [k, v] of Object.entries(state.checkedPrep)) {
              if (!k.startsWith(deletedPrefix) && v) nextCheckedPrep[k] = true;
            }
          } else {
            const remainingPrefixes = menuPlans.map((m) => `${m.id}__`);
            const newDefaultPrefix = `${defaultMenuId}__`;
            for (const [k, v] of Object.entries(state.checkedPrep)) {
              if (!v) continue;
              if (k.startsWith(newDefaultPrefix)) {
                nextCheckedPrep[k.slice(newDefaultPrefix.length)] = true;
              } else if (remainingPrefixes.some((pfx) => k.startsWith(pfx))) {
                nextCheckedPrep[k] = true;
              }
            }
          }
          state.checkedPrep = nextCheckedPrep;
          stateChanged = true;
        }
        if (state.activeMenuId === planId) {
          state.activeMenuId = defaultMenuId;
          stateChanged = true;
        }
        if (state.lastScaleUndo && state.lastScaleUndo.menuPlanId === planId) {
          state.lastScaleUndo = null;
          stateChanged = true;
        }
        if (stateChanged) Store.save();
        Catalog.recomputeDerived();
        return { ok: true, deletedId: planId };
      },
      validateMealInput(raw, { existing = null, partial = false } = {}) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const merged = partial && existing ? { ...existing, ...src } : src;
        const dayId = typeof merged.dayId === 'string' ? merged.dayId.trim() : '';
        if (!dayIds.includes(dayId)) return { ok: false, error: 'Ngày áp dụng không hợp lệ.' };
        const type = typeof merged.type === 'string' ? merged.type.trim() : '';
        if (!type || type.length > 24) return { ok: false, error: 'Loại bữa phải từ 1 đến 24 ký tự.' };
        const title = typeof merged.title === 'string' ? merged.title.trim() : '';
        if (!title || title.length > 100) return { ok: false, error: 'Tên bữa ăn phải từ 1 đến 100 ký tự.' };
        const method = typeof merged.method === 'string' ? merged.method.trim().slice(0, 80) : '';
        const imgKey = merged.imgKey ? String(merged.imgKey).trim() : '';
        return { ok: true, value: { dayId, type, title, method, imgKey } };
      },
      createMeal(planId, input) {
        const plan = menuPlans.find((m) => m.id === planId);
        if (!plan) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
        const checked = MenuCrud.validateMealInput(input, { partial: false });
        if (!checked.ok) return { ok: false, code: 'VALIDATION_ERROR', error: checked.error };
        const day = plan.mealPlan.find((d) => d.id === checked.value.dayId);
        if (!day) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy ngày.' };
        const meal = {
          id: `meal_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          type: checked.value.type,
          title: checked.value.title,
          method: checked.value.method,
          imgKey: checked.value.imgKey,
          items: []
        };
        day.meals.push(meal);
        Catalog.recomputeDerived();
        return { ok: true, meal };
      },
      updateMeal(planId, mealId, input, { partial = false } = {}) {
        const plan = menuPlans.find((m) => m.id === planId);
        if (!plan) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
        let srcDay = null;
        let srcIdx = -1;
        for (const d of plan.mealPlan) {
          const i = d.meals.findIndex((m) => m.id === mealId);
          if (i >= 0) { srcDay = d; srcIdx = i; break; }
        }
        if (!srcDay) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bữa ăn.' };
        const meal = srcDay.meals[srcIdx];
        const checked = MenuCrud.validateMealInput(input, {
          existing: { dayId: srcDay.id, type: meal.type, title: meal.title, method: meal.method || '', imgKey: meal.imgKey || '' },
          partial
        });
        if (!checked.ok) return { ok: false, code: 'VALIDATION_ERROR', error: checked.error };
        meal.type = checked.value.type;
        meal.title = checked.value.title;
        meal.method = checked.value.method;
        meal.imgKey = checked.value.imgKey;
        if (checked.value.dayId !== srcDay.id) {
          const dstDay = plan.mealPlan.find((d) => d.id === checked.value.dayId);
          if (dstDay) {
            srcDay.meals.splice(srcIdx, 1);
            dstDay.meals.push(meal);
          }
        }
        Catalog.recomputeDerived();
        return { ok: true, meal };
      },
      deleteMeal(planId, mealId) {
        const plan = menuPlans.find((m) => m.id === planId);
        if (!plan) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
        for (const d of plan.mealPlan) {
          const i = d.meals.findIndex((m) => m.id === mealId);
          if (i >= 0) {
            d.meals.splice(i, 1);
            Catalog.recomputeDerived();
            return { ok: true, deletedId: mealId };
          }
        }
        return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bữa ăn.' };
      },
      reorderDayMeals(planId, dayId, mealIds) {
        const plan = menuPlans.find((m) => m.id === planId);
        const day = plan?.mealPlan.find((d) => d.id === dayId);
        if (!day) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy ngày.' };
        if (!Array.isArray(mealIds) || mealIds.length !== day.meals.length) {
          return { ok: false, code: 'VALIDATION_ERROR', error: 'Danh sách bữa ăn không hợp lệ.' };
        }
        const byId = new Map(day.meals.map((m) => [m.id, m]));
        const next = [];
        for (const id of mealIds) {
          if (!byId.has(id)) return { ok: false, code: 'VALIDATION_ERROR', error: 'Mã bữa ăn không khớp.' };
          next.push(byId.get(id));
        }
        day.meals = next;
        return { ok: true };
      },
      swapMeals(planId, mealIdA, mealIdB) {
        const plan = menuPlans.find((m) => m.id === planId);
        if (!plan) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
        let locA = null;
        let locB = null;
        for (const d of plan.mealPlan) {
          const ia = d.meals.findIndex((m) => m.id === mealIdA);
          if (ia >= 0) locA = { day: d, idx: ia };
          const ib = d.meals.findIndex((m) => m.id === mealIdB);
          if (ib >= 0) locB = { day: d, idx: ib };
        }
        if (!locA || !locB || mealIdA === mealIdB) {
          return { ok: false, code: 'VALIDATION_ERROR', error: 'Không thể hoán đổi hai bữa ăn này.' };
        }
        const tmp = locA.day.meals[locA.idx];
        locA.day.meals[locA.idx] = locB.day.meals[locB.idx];
        locB.day.meals[locB.idx] = tmp;
        Catalog.recomputeDerived();
        return { ok: true };
      },
      addMealEntry(planId, mealId, input) {
        const plan = menuPlans.find((m) => m.id === planId);
        if (!plan) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
        let meal = null;
        for (const d of plan.mealPlan) {
          const found = d.meals.find((m) => m.id === mealId);
          if (found) { meal = found; break; }
        }
        if (!meal) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bữa ăn.' };
        const food = foodMap[input?.foodId];
        if (!food || food.isArchived) return { ok: false, code: 'INVALID_FOOD', error: 'Thực phẩm không hợp lệ hoặc đã lưu trữ.' };
        const qty = Number(input?.qty);
        if (!Number.isFinite(qty) || qty <= 0) return { ok: false, code: 'VALIDATION_ERROR', error: 'Số lượng phải lớn hơn 0.' };
        const cleanQty = +qty.toFixed(2);
        const ratio = food.baseQty > 0 ? cleanQty / food.baseQty : 0;
        const entry = {
          id: `ent_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          foodId: food.id,
          qty: cleanQty,
          name: (typeof input?.name === 'string' && input.name.trim()) || formatEntryName(food, cleanQty),
          kcal: +(food.kcal * ratio).toFixed(1),
          p: +(food.p * ratio).toFixed(1),
          c: +(food.c * ratio).toFixed(1),
          f: +(food.f * ratio).toFixed(1)
        };
        meal.items.push(entry);
        Catalog.recomputeDerived();
        return { ok: true, entry };
      },
      updateMealEntry(planId, mealId, entryId, input) {
        const plan = menuPlans.find((m) => m.id === planId);
        if (!plan) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
        let meal = null;
        for (const d of plan.mealPlan) {
          const found = d.meals.find((m) => m.id === mealId);
          if (found) { meal = found; break; }
        }
        const entry = meal?.items.find((it) => it.id === entryId);
        if (!entry) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy nguyên liệu.' };
        const nextFoodId = input?.foodId || entry.foodId;
        const food = foodMap[nextFoodId];
        if (!food) return { ok: false, code: 'INVALID_FOOD', error: 'Thực phẩm không hợp lệ.' };
        const qty = input?.qty !== undefined ? Number(input.qty) : entry.qty;
        if (!Number.isFinite(qty) || qty <= 0) return { ok: false, code: 'VALIDATION_ERROR', error: 'Số lượng phải lớn hơn 0.' };
        const cleanQty = +qty.toFixed(2);
        const prevQty = entry.qty;
        const prevFoodId = entry.foodId;
        entry.foodId = nextFoodId;
        entry.qty = cleanQty;
        if (typeof input?.name === 'string' && input.name.trim()) {
          entry.name = input.name.trim();
        } else if (nextFoodId !== prevFoodId) {
          entry.name = formatEntryName(food, cleanQty);
        } else if (cleanQty !== prevQty) {
          entry.name = macroEngine.formatScaledItemName(entry.name, prevQty, cleanQty, food);
        }
        Catalog.recomputeDerived();
        return { ok: true, entry };
      },
      removeMealEntry(planId, mealId, entryId) {
        const plan = menuPlans.find((m) => m.id === planId);
        if (!plan) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
        for (const d of plan.mealPlan) {
          const meal = d.meals.find((m) => m.id === mealId);
          if (!meal) continue;
          const idx = meal.items.findIndex((it) => it.id === entryId);
          if (idx >= 0) {
            meal.items.splice(idx, 1);
            Catalog.recomputeDerived();
            return { ok: true, deletedId: entryId };
          }
        }
        return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy nguyên liệu.' };
      }
    };

    /* --- Prep Steps CRUD Subsystem (scoped to Menu Plan) --- */
    const PrepCrud = {
      validateInput(raw, { existing = null, partial = false } = {}) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const merged = partial && existing ? { ...existing, ...src } : src;
        const fieldErrors = {};

        const time = typeof merged.time === 'string' ? merged.time.trim() : '';
        if (!time || time.length > 40) fieldErrors.time = 'Mốc thời gian phải từ 1 đến 40 ký tự.';

        const title = typeof merged.title === 'string' ? merged.title.trim() : '';
        if (!title || title.length > 120) fieldErrors.title = 'Tiêu đề bước sơ chế phải từ 1 đến 120 ký tự.';

        const bullets = Array.isArray(merged.bullets)
          ? merged.bullets.map((b) => (typeof b === 'string' ? b.trim().slice(0, 240) : '')).filter(Boolean).slice(0, 20)
          : [];
        if (!bullets.length) fieldErrors.bullets = 'Vui lòng nhập ít nhất 1 hướng dẫn chi tiết.';

        const tip = typeof merged.tip === 'string' ? merged.tip.trim().slice(0, 240) : '';
        const errKeys = Object.keys(fieldErrors);
        if (errKeys.length > 0) {
          return { ok: false, error: fieldErrors[errKeys[0]], fieldErrors };
        }
        return { ok: true, value: { time, title, bullets, tip } };
      },
      create(planId, input) {
        const plan = menuPlans.find((m) => m.id === planId);
        if (!plan) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
        const checked = PrepCrud.validateInput(input, { partial: false });
        if (!checked.ok) return { ok: false, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
        const id = `prep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const prepStep = { id, ...checked.value };
        if (!Array.isArray(plan.prepSteps)) plan.prepSteps = [];
        plan.prepSteps.push(prepStep);
        template.menuPlans = menuPlans;
        Store.save();
        return { ok: true, prepStep: { ...prepStep, bullets: [...prepStep.bullets] } };
      },
      update(planId, stepId, input, { partial = false } = {}) {
        const plan = menuPlans.find((m) => m.id === planId);
        if (!plan || !Array.isArray(plan.prepSteps)) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
        const idx = plan.prepSteps.findIndex((s) => s.id === stepId);
        if (idx < 0) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bước sơ chế.' };
        const existing = plan.prepSteps[idx];
        const checked = PrepCrud.validateInput(input, { existing, partial });
        if (!checked.ok) return { ok: false, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
        const updated = { id: existing.id, ...checked.value };
        plan.prepSteps[idx] = updated;
        template.menuPlans = menuPlans;
        Store.save();
        return { ok: true, prepStep: { ...updated, bullets: [...updated.bullets] } };
      },
      reorder(planId, stepIds) {
        const plan = menuPlans.find((m) => m.id === planId);
        if (!plan || !Array.isArray(plan.prepSteps)) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
        if (!Array.isArray(stepIds) || stepIds.length !== plan.prepSteps.length) {
          return { ok: false, code: 'VALIDATION_ERROR', error: 'Danh sách thứ tự bước sơ chế không hợp lệ.' };
        }
        const byId = new Map(plan.prepSteps.map((s) => [s.id, s]));
        const seen = new Set();
        const next = [];
        for (const id of stepIds) {
          if (!byId.has(id) || seen.has(id)) {
            return { ok: false, code: 'VALIDATION_ERROR', error: 'Thứ tự bước sơ chế phải chứa đầy đủ và không trùng lặp.' };
          }
          seen.add(id);
          next.push(byId.get(id));
        }
        plan.prepSteps = next;
        template.menuPlans = menuPlans;
        Store.save();
        return { ok: true, prepSteps: [...plan.prepSteps] };
      },
      remove(planId, stepId) {
        const plan = menuPlans.find((m) => m.id === planId);
        if (!plan || !Array.isArray(plan.prepSteps)) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn.' };
        const idx = plan.prepSteps.findIndex((s) => s.id === stepId);
        if (idx < 0) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bước sơ chế.' };
        plan.prepSteps.splice(idx, 1);
        template.menuPlans = menuPlans;
        const prefixedKey = `${planId}__${stepId}`;
        if (state.checkedPrep && typeof state.checkedPrep === 'object') {
          const nextCheckedPrep = { ...state.checkedPrep };
          let changed = false;
          if (Object.prototype.hasOwnProperty.call(nextCheckedPrep, prefixedKey)) {
            delete nextCheckedPrep[prefixedKey];
            changed = true;
          }
          if (planId === defaultMenuId && Object.prototype.hasOwnProperty.call(nextCheckedPrep, stepId)) {
            delete nextCheckedPrep[stepId];
            changed = true;
          }
          if (changed) state.checkedPrep = nextCheckedPrep;
        }
        Store.save();
        return { ok: true, deletedId: stepId };
      }
    };

    /* --- Kitchen Timer Presets CRUD Subsystem --- */
    const TimerCrud = {
      validateInput(raw, { existing = null, partial = false } = {}) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const merged = partial && existing ? { ...existing, ...src } : src;
        const fieldErrors = {};

        const short = typeof merged.short === 'string' ? merged.short.trim() : '';
        if (!short || short.length > 20) fieldErrors.short = 'Nhãn ngắn phải từ 1 đến 20 ký tự.';

        const label = typeof merged.label === 'string' ? merged.label.trim() : '';
        if (!label || label.length > 80) fieldErrors.label = 'Tên đầy đủ phải từ 1 đến 80 ký tự.';

        const rawSec = merged.seconds;
        const seconds = typeof rawSec === 'boolean' || rawSec === null || rawSec === undefined || (typeof rawSec === 'string' && rawSec.trim() === '')
          ? NaN
          : Number(rawSec);
        if (!Number.isFinite(seconds) || !Number.isInteger(seconds) || seconds < 1 || seconds > 86400) {
          fieldErrors.seconds = 'Thời lượng phải là số nguyên từ 1 đến 86400 giây.';
        }

        const errKeys = Object.keys(fieldErrors);
        if (errKeys.length > 0) {
          return { ok: false, error: fieldErrors[errKeys[0]], fieldErrors };
        }
        return { ok: true, value: { short, label, seconds } };
      },
      create(input) {
        const checked = TimerCrud.validateInput(input, { partial: false });
        if (!checked.ok) return { ok: false, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
        const id = `timer_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const maxOrder = kitchenTimerPresets.reduce((m, p) => Math.max(m, p.sortOrder ?? 0), 0);
        const timerPreset = { id, ...checked.value, sortOrder: maxOrder + 1 };
        kitchenTimerPresets.push(timerPreset);
        template.kitchenTimerPresets = kitchenTimerPresets;
        Store.save();
        return { ok: true, timerPreset: { ...timerPreset } };
      },
      update(presetId, input, { partial = false } = {}) {
        const idx = kitchenTimerPresets.findIndex((p) => p.id === presetId);
        if (idx < 0) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy mốc đồng hồ.' };
        const existing = kitchenTimerPresets[idx];
        const checked = TimerCrud.validateInput(input, { existing, partial });
        if (!checked.ok) return { ok: false, code: 'VALIDATION_ERROR', error: checked.error, fieldErrors: checked.fieldErrors };
        const updated = { ...existing, ...checked.value, id: existing.id, sortOrder: existing.sortOrder };
        kitchenTimerPresets[idx] = updated;
        template.kitchenTimerPresets = kitchenTimerPresets;
        Store.save();
        return { ok: true, timerPreset: { ...updated } };
      },
      reorder(presetIds) {
        if (!Array.isArray(presetIds) || presetIds.length !== kitchenTimerPresets.length) {
          return { ok: false, code: 'VALIDATION_ERROR', error: 'Danh sách thứ tự mốc đồng hồ không hợp lệ.' };
        }
        const byId = new Map(kitchenTimerPresets.map((p) => [p.id, p]));
        const seen = new Set();
        const next = [];
        for (const id of presetIds) {
          if (!byId.has(id) || seen.has(id)) {
            return { ok: false, code: 'VALIDATION_ERROR', error: 'Thứ tự mốc đồng hồ phải chứa đầy đủ và không trùng lặp.' };
          }
          seen.add(id);
          next.push({ ...byId.get(id), sortOrder: next.length + 1 });
        }
        kitchenTimerPresets = next;
        template.kitchenTimerPresets = kitchenTimerPresets;
        Store.save();
        return { ok: true, timerPresets: [...kitchenTimerPresets] };
      },
      remove(presetId) {
        const idx = kitchenTimerPresets.findIndex((p) => p.id === presetId);
        if (idx < 0) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy mốc đồng hồ.' };
        kitchenTimerPresets = kitchenTimerPresets
          .filter((p) => p.id !== presetId)
          .map((p, i) => ({ ...p, sortOrder: i + 1 }));
        template.kitchenTimerPresets = kitchenTimerPresets;
        Store.save();
        return { ok: true, deletedId: presetId };
      }
    };

    /* --- Selective System Template Import & Workspace Restore --- */
    const TemplateSync = {
      getDiff(latestTemplate) {
        if (!latestTemplate || typeof latestTemplate !== 'object') {
          return { workspaceVersion: template.version, latestVersion: template.version, hasUpdate: false, newFoodItems: [], newMenuPlans: [], restorableMenuPlans: [] };
        }
        const existingFoodKeys = new Set();
        for (const f of foodItems) {
          if (f.sourceTemplateId) existingFoodKeys.add(f.sourceTemplateId);
          existingFoodKeys.add(f.id);
        }
        const existingPlanKeys = new Set();
        for (const m of menuPlans) {
          if (m.sourceTemplateId) existingPlanKeys.add(m.sourceTemplateId);
          existingPlanKeys.add(m.id);
        }
        const newFoodItems = (latestTemplate.foodItems || [])
          .filter((f) => !existingFoodKeys.has(f.id))
          .map((f) => ({ id: f.id, name: f.name, cat: f.cat, macroRole: f.macroRole, packLabel: f.packLabel, packPrice: f.packPrice, isPantry: Boolean(f.isPantry) }));
        const newMenuPlans = (latestTemplate.menuPlans || [])
          .filter((m) => !existingPlanKeys.has(m.id))
          .map((m) => ({ id: m.id, name: m.name, fullName: m.fullName || m.name, subtitle: m.subtitle || '', tone: m.tone || 'emerald' }));
        const restorableMenuPlans = (latestTemplate.menuPlans || []).map((m) => ({
          id: m.id,
          name: m.name,
          fullName: m.fullName || m.name,
          existsInWorkspace: existingPlanKeys.has(m.id)
        }));
        return {
          workspaceVersion: template.version,
          latestVersion: latestTemplate.version,
          hasUpdate: template.version !== latestTemplate.version,
          newFoodItems,
          newMenuPlans,
          restorableMenuPlans
        };
      },
      importSelected(latestTemplate, { foodIds = [], menuPlanIds = [], acknowledgeVersion = true } = {}) {
        if (!latestTemplate || typeof latestTemplate !== 'object') {
          return { ok: false, code: 'INVALID_TEMPLATE', error: 'System Template không hợp lệ.' };
        }
        const templateFoodMap = new Map((latestTemplate.foodItems || []).map((f) => [f.id, f]));
        const templatePlanMap = new Map((latestTemplate.menuPlans || []).map((m) => [m.id, m]));
        const existingFoodIds = new Set(foodItems.map((f) => f.id));
        const foodByTemplateKey = new Map();
        for (const f of foodItems) {
          if (f.sourceTemplateId) foodByTemplateKey.set(f.sourceTemplateId, f.id);
          if (!foodByTemplateKey.has(f.id)) foodByTemplateKey.set(f.id, f.id);
        }
        const existingPlanIds = new Set(menuPlans.map((m) => m.id));
        const existingPlanKeys = new Set();
        for (const m of menuPlans) {
          if (m.sourceTemplateId) existingPlanKeys.add(m.sourceTemplateId);
          existingPlanKeys.add(m.id);
        }
        const validStoreIds = new Set(stores.map((s) => s.id));
        const fallbackStoreId = stores[0]?.id || 'kfm';

        const importedFoodIds = [];
        const autoImportedDependencyFoodIds = [];
        const importedMenuPlanIds = [];

        const ensureFood = (tplFoodId, isDep = false) => {
          if (foodByTemplateKey.has(tplFoodId)) return foodByTemplateKey.get(tplFoodId);
          const tf = templateFoodMap.get(tplFoodId);
          if (!tf) return null;
          const newId = existingFoodIds.has(tf.id)
            ? `food_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
            : tf.id;
          const store = tf.isPantry && tf.store === 'pantry'
            ? 'pantry'
            : (validStoreIds.has(tf.store) ? tf.store : fallbackStoreId);
          foodItems.push({ ...JSON.parse(JSON.stringify(tf)), id: newId, shopId: newId, sourceTemplateId: tf.id, store });
          existingFoodIds.add(newId);
          foodByTemplateKey.set(tf.id, newId);
          if (isDep) autoImportedDependencyFoodIds.push(newId);
          else importedFoodIds.push(newId);
          return newId;
        };

        for (const fId of [...new Set(foodIds)]) ensureFood(fId, false);

        for (const pId of [...new Set(menuPlanIds)]) {
          if (existingPlanKeys.has(pId)) continue;
          const tp = templatePlanMap.get(pId);
          if (!tp) continue;
          for (const d of tp.mealPlan || []) {
            for (const m of d.meals || []) {
              for (const it of m.items || []) {
                if (it.foodId) ensureFood(it.foodId, true);
              }
            }
          }
          const newPlanId = existingPlanIds.has(tp.id)
            ? `plan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
            : tp.id;
          const clone = JSON.parse(JSON.stringify(tp));
          clone.id = newPlanId;
          clone.sourceTemplateId = tp.id;
          clone.mealPlan = (clone.mealPlan || []).map((d) => ({
            ...d,
            meals: (d.meals || []).map((m, mIdx) => {
              const newMealId = `${newPlanId}__${d.id}__m${mIdx}`;
              return {
                ...m,
                id: newMealId,
                items: (m.items || []).map((it, eIdx) => ({
                  ...it,
                  id: `${newMealId}__e${eIdx}`,
                  foodId: foodByTemplateKey.get(it.foodId) || it.foodId
                }))
              };
            })
          }));
          menuPlans.push(clone);
          existingPlanIds.add(newPlanId);
          existingPlanKeys.add(tp.id);
          importedMenuPlanIds.push(newPlanId);
        }

        if (acknowledgeVersion || importedFoodIds.length > 0 || importedMenuPlanIds.length > 0) {
          template.version = latestTemplate.version;
          if (workspaceMeta) workspaceMeta.templateVersion = latestTemplate.version;
        }
        template.foodItems = foodItems;
        template.menuPlans = menuPlans;
        Catalog.recomputeDerived();
        Store.save();
        return { ok: true, importedFoodIds, importedMenuPlanIds, autoImportedDependencyFoodIds, templateVersion: template.version };
      },
      restoreMenuPlan(latestTemplate, templateMenuPlanId, { targetPlanId = null } = {}) {
        const tp = (latestTemplate?.menuPlans || []).find((m) => m.id === templateMenuPlanId);
        if (!tp) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy bộ thực đơn trong System Template.' };

        const templateFoodMap = new Map((latestTemplate.foodItems || []).map((f) => [f.id, f]));
        const existingFoodIds = new Set(foodItems.map((f) => f.id));
        const foodByTemplateKey = new Map();
        for (const f of foodItems) {
          if (f.sourceTemplateId) foodByTemplateKey.set(f.sourceTemplateId, f.id);
          if (!foodByTemplateKey.has(f.id)) foodByTemplateKey.set(f.id, f.id);
        }
        const validStoreIds = new Set(stores.map((s) => s.id));
        const fallbackStoreId = stores[0]?.id || 'kfm';
        const autoImportedDependencyFoodIds = [];

        for (const d of tp.mealPlan || []) {
          for (const m of d.meals || []) {
            for (const it of m.items || []) {
              if (!it.foodId || foodByTemplateKey.has(it.foodId)) continue;
              const tf = templateFoodMap.get(it.foodId);
              if (!tf) continue;
              const newId = existingFoodIds.has(tf.id)
                ? `food_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
                : tf.id;
              const store = tf.isPantry && tf.store === 'pantry'
                ? 'pantry'
                : (validStoreIds.has(tf.store) ? tf.store : fallbackStoreId);
              foodItems.push({ ...JSON.parse(JSON.stringify(tf)), id: newId, shopId: newId, sourceTemplateId: tf.id, store });
              existingFoodIds.add(newId);
              foodByTemplateKey.set(tf.id, newId);
              autoImportedDependencyFoodIds.push(newId);
            }
          }
        }

        const existingIdx = targetPlanId
          ? menuPlans.findIndex((m) => m.id === targetPlanId)
          : menuPlans.findIndex((m) => m.sourceTemplateId === tp.id || m.id === tp.id);
        const restoredPlanId = existingIdx >= 0 ? menuPlans[existingIdx].id : tp.id;

        const clone = JSON.parse(JSON.stringify(tp));
        clone.id = restoredPlanId;
        clone.sourceTemplateId = tp.id;
        clone.mealPlan = (clone.mealPlan || []).map((d) => ({
          ...d,
          meals: (d.meals || []).map((m, mIdx) => {
            const newMealId = `${restoredPlanId}__${d.id}__m${mIdx}`;
            return {
              ...m,
              id: newMealId,
              items: (m.items || []).map((it, eIdx) => ({
                ...it,
                id: `${newMealId}__e${eIdx}`,
                foodId: foodByTemplateKey.get(it.foodId) || it.foodId
              }))
            };
          })
        }));

        if (existingIdx >= 0) {
          menuPlans[existingIdx] = clone;
          if (state.checkedPrep && typeof state.checkedPrep === 'object') {
            const nextCheckedPrep = {};
            if (restoredPlanId === defaultMenuId) {
              const otherPrefixes = menuPlans.filter((m) => m.id !== restoredPlanId).map((m) => `${m.id}__`);
              for (const [k, v] of Object.entries(state.checkedPrep)) {
                if (v && otherPrefixes.some((pfx) => k.startsWith(pfx))) nextCheckedPrep[k] = true;
              }
            } else {
              const pfx = `${restoredPlanId}__`;
              for (const [k, v] of Object.entries(state.checkedPrep)) {
                if (v && !k.startsWith(pfx)) nextCheckedPrep[k] = true;
              }
            }
            state.checkedPrep = nextCheckedPrep;
          }
        } else {
          menuPlans.push(clone);
        }
        if (state.lastScaleUndo && state.lastScaleUndo.menuPlanId === restoredPlanId) {
          state.lastScaleUndo = null;
        }
        template.foodItems = foodItems;
        template.menuPlans = menuPlans;
        Catalog.recomputeDerived();
        Store.save();
        return { ok: true, restoredMenuPlanId: restoredPlanId, autoImportedDependencyFoodIds };
      },
      resetToTemplate(latestTemplate) {
        if (!latestTemplate || typeof latestTemplate !== 'object') {
          return { ok: false, code: 'INVALID_TEMPLATE', error: 'System Template không hợp lệ.' };
        }
        bindTemplate(JSON.parse(JSON.stringify(latestTemplate)));
        if (workspaceMeta) workspaceMeta.templateVersion = latestTemplate.version;
        state = makeDefaultState();
        effectivePresetCache.clear();
        Store.save();
        return { ok: true, reset: true, templateVersion: template.version };
      }
    };

    /* --- Public Facade API --- */
    return {
      getState: Store.get,
      getMode: () => mode,
      isReadOnly: () => mode === 'guest',
      getWorkspaceMeta: () => (workspaceMeta ? { ...workspaceMeta } : null),
      exportPersistedState: () => extractPersistedWorkspaceState(state),
      restoreState(snapshot) {
        state = normalizeState(snapshot, makeDefaultState());
        effectivePresetCache.clear();
      },
      hydrateWorkspace({ template: nextTemplate, state: nextState, meta = null, mode: nextMode } = {}) {
        if (nextTemplate) {
          bindTemplate(nextTemplate);
        }
        if (nextMode) {
          mode = nextMode;
        }
        workspaceMeta = meta ? { ...meta } : null;
        state = normalizeState(nextState || null, makeDefaultState());
        syncAdhocCheckedState();
        effectivePresetCache.clear();
      },
      getTodayDayId: Nutrition.getTodayDayId,
      getTemplateVersion: () => template.version,
      getDays: () => days,
      getDayLabel,
      getStores: () => stores,
      getStoreMeta,
      isLooseWeightStore,
      getShoppingTrips: () => shoppingTrips,
      getKitchenTimerPresets: () => [...kitchenTimerPresets],
      getFoodCategories: () => foodCategories,
      getShoppingCategories: () => shoppingCategories,
      getDefaultTargets: () => defaultTargets,
      getMacroTargetPresets: () => macroTargetPresets,
      getFoodCount: () => foodItems.length,
      getFoodById: (id) => foodMap[id] || null,
      getActiveFoods: Catalog.getActiveFoods,
      getPantryStaples: Catalog.getPantryStaples,
      resolveMealImage,
      isDark: Theme.isDark,
      getEffectiveFood: Catalog.getEffectiveFood,
      getEffectiveShopItem: Catalog.getEffectiveShopItem,
      getOverrideCount: Catalog.getOverrideCount,
      getScopedShoppingData: Inventory.getScoped,
      getActiveFilterCount: Inventory.getActiveFilterCount,
      getMenuPresets: Menu.getPresets,
      getActivePreset: Menu.getActivePreset,
      getPresetStats: Menu.getPresetStats,
      setActiveMenu: Menu.setActiveMenu,
      getActiveTargets: Menu.getActiveTargets,
      previewCustomTargets: Menu.previewCustomTargets,
      setCustomTargets: Menu.setCustomTargets,
      resetCustomTargets: Menu.resetCustomTargets,

      getHeaderMeta() {
        const preset = Menu.getActivePreset();
        if (state.activeTab === 'shop') {
          const trip = shoppingTrips.find((t) => t.id === state.shopMode);
          const sub = trip
            ? `${preset.name} · ${trip.fullLabel}`
            : state.shopMode === 'week'
              ? `${preset.name} · Cả tuần`
              : `${preset.name} · ${getDayLabel(state.shopDay)}`;
          return { title: 'Đi chợ', subtitle: sub };
        }
        if (state.activeTab === 'menu') {
          const isToday = state.activeDay === todayId;
          return { title: 'Thực đơn', subtitle: `${preset.name} · ${isToday ? 'Hôm nay' : getDayLabel(state.activeDay)}` };
        }
        if (state.activeTab === 'prep') {
          const steps = preset.prepSteps;
          const done = steps.filter((s) => state.checkedPrep[Menu.scopeKey(s.id)]).length;
          return { title: 'Sơ chế', subtitle: `${preset.name} · ${done}/${steps.length} bước` };
        }
        return { title: 'Cẩm nang', subtitle: 'Dinh dưỡng kiểu Việt' };
      },

      getShopViewModel() {
        const scopedData = Inventory.getScoped();
        const scopedAll = scopedData.toBuy;
        const scopedByStore = scopedAll.filter((it) => state.storeFilter === 'all' || it.store === state.storeFilter);
        const filtered = Inventory.filter(scopedData.toBuy, true);
        const filteredInStock = Inventory.filter(scopedData.inStock, false);

        const totalItems = scopedByStore.length;
        const doneItems = scopedByStore.filter((it) => state.checkedShop[it.checkKey]).length;
        const pct = totalItems ? Math.round((doneItems / totalItems) * 100) : 100;
        const totalBudget = scopedByStore.reduce((s, it) => s + it.activePrice, 0);
        const spentBudget = scopedByStore.filter((it) => state.checkedShop[it.checkKey]).reduce((s, it) => s + it.activePrice, 0);
        const remainBudget = Math.max(0, totalBudget - spentBudget);

        const storeStats = ['all', ...stores.map((s) => s.id)].map((sk) => {
          const items = sk === 'all' ? scopedAll : scopedAll.filter((i) => i.store === sk);
          const meta = getStoreMeta(sk);
          return {
            key: sk,
            label: meta.short,
            tone: meta.tone,
            count: items.length,
            subtotal: items.reduce((s, i) => s + i.activePrice, 0),
            active: state.storeFilter === sk
          };
        });

        const groups = {};
        filtered.forEach((item) => {
          if (!groups[item.cat]) groups[item.cat] = [];
          groups[item.cat].push(item);
        });

        const activeTripIdx = shoppingTrips.findIndex((t) => t.id === state.shopMode);
        const isTripMode = activeTripIdx >= 0;
        const activeTrip = isTripMode ? shoppingTrips[activeTripIdx] : null;
        const isLaterTrip = activeTripIdx > 0;
        const previousTripLabel = isLaterTrip ? shoppingTrips[activeTripIdx - 1].label : '';
        const inStockSourceLabels = [...new Set(filteredInStock.flatMap((it) => it.fromSourceLabels || []))];

        return {
          scopedAll,
          filtered,
          filteredInStock,
          groups,
          totalItems,
          doneItems,
          pct,
          totalBudget,
          spentBudget,
          remainBudget,
          storeStats,
          filterCount: Inventory.getActiveFilterCount(),
          catalogOverrideCount: Catalog.getOverrideCount(),
          shoppingTrips,
          activeTrip,
          activeTripIdx,
          isTripMode,
          isLaterTrip,
          previousTripLabel,
          inStockSourceLabels,
          isNoBuyScope: (state.shopMode === 'day' || isLaterTrip) && scopedAll.length === 0,
          days,
          pantryStaples: Catalog.getPantryStaples(),
          todayId
        };
      },

      getMenuViewModel() {
        const preset = Menu.getActivePreset();
        const plan = preset.mealPlan;
        const activeDayObj = plan.find((d) => d.id === state.activeDay) || plan[0];
        return {
          preset,
          mealPlan: plan,
          activeDayObj,
          todayId,
          isViewingToday: activeDayObj.id === todayId,
          totals: Nutrition.getDayTotals(activeDayObj),
          weeklyAvg: Nutrition.getWeeklyAverage(plan),
          targetGap: Menu.getTargetGap(preset.id),
          lastScaleUndo: Menu.getLastScaleUndo(preset.id),
          dayTotalsMap: Object.fromEntries(plan.map((d) => [d.id, Nutrition.getDayTotals(d)]))
        };
      },

      getPrepViewModel() {
        const preset = Menu.getActivePreset();
        const steps = preset.prepSteps;
        const doneCount = steps.filter((s) => state.checkedPrep[Menu.scopeKey(s.id)]).length;
        const total = steps.length;
        return {
          preset,
          doneCount,
          total,
          pct: total > 0 ? Math.round((doneCount / total) * 100) : 0,
          timerPresets: kitchenTimerPresets,
          steps: steps.map((step, idx) => ({
            ...step,
            stepNum: String(idx + 1).padStart(2, '0'),
            done: !!state.checkedPrep[Menu.scopeKey(step.id)]
          }))
        };
      },

      getGuideViewModel() {
        return {
          articles,
          foodCount: foodItems.length
        };
      },

      getMealDetail(dayId, mealIdx) {
        const plan = Menu.getActivePreset().mealPlan;
        const day = plan.find((d) => d.id === dayId);
        if (!day || !day.meals[mealIdx]) return null;
        const meal = day.meals[mealIdx];
        return {
          day,
          meal,
          totals: Nutrition.getMealTotals(meal),
          imgSrc: resolveMealImage(meal.imgKey)
        };
      },

      getItemDetail(itemId, isInStock = false) {
        const scoped = Inventory.getScoped();
        const scopedItem = (isInStock ? scoped.inStock : scoped.toBuy).find((i) => i.id === itemId);
        if (!scopedItem) return null;
        if (scopedItem.isAdhoc) {
          const adhocItem = adhocItems.find((a) => a.id === scopedItem.adhocId) || null;
          return { scopedItem, base: scopedItem, food: null, adhocItem, isAdhoc: true, isInStock: false };
        }
        const rawBase = Menu.getActivePreset().shoppingItems.find((i) => i.id === itemId);
        if (!rawBase) return null;
        const base = Catalog.getEffectiveShopItem(rawBase);
        const food = base.foodId ? foodMap[base.foodId] : null;
        return { scopedItem, base, food, isAdhoc: false, isInStock };
      },

      getCatalogViewModel() {
        const q = (state.catalogSearch || '').trim().toLowerCase();
        const allEffective = foodItems.map(Catalog.getEffectiveFood);
        const activeFoods = allEffective.filter((f) => !f.isArchived);
        const archivedCount = allEffective.filter((f) => f.isArchived).length;
        const pantryCount = activeFoods.filter((f) => f.isPantry).length;
        const foods = allEffective.filter((f) => {
          if (state.catalogFilter === 'Đã lưu trữ') {
            if (!f.isArchived) return false;
          } else {
            if (f.isArchived) return false;
            if (state.catalogFilter === 'Đồ khô') {
              if (!f.isPantry) return false;
            } else if (state.catalogFilter === 'Giá ước lượng') {
              if (!f.estimated || f.isOverridden) return false;
            } else if (state.catalogFilter !== 'Tất cả' && f.cat !== state.catalogFilter) {
              return false;
            }
          }
          if (q) {
            const hay = `${f.name} ${f.cat} ${f.packLabel} ${f.macroRole || ''} ${getStoreMeta(f.store).label}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
        const estimatedCount = activeFoods.filter((f) => f.estimated && !f.isOverridden).length;
        return {
          foods,
          totalCount: foodItems.length,
          activeCount: activeFoods.length,
          pantryCount,
          archivedCount,
          overrideCount: Catalog.getOverrideCount(),
          estimatedCount
        };
      },

      getArticleDetail(articleId) {
        return articles.find((a) => a.id === articleId) || null;
      },

      /* --- Commands --- */
      setShopScope(mode, day) {
        const patch = { shopMode: isValidShopMode(mode) ? mode : defaultTripId };
        if (day && dayIds.includes(day)) patch.shopDay = day;
        Store.patch(patch);
      },
      setStoreFilter(store) {
        Store.patch({ storeFilter: store });
      },
      setCategoryFilter(cat) {
        Store.patch({ shopFilter: cat });
      },
      setSearchQuery(q) {
        Store.patch({ searchQuery: q });
      },
      toggleHideChecked() {
        Store.patch({ hideChecked: !state.hideChecked });
      },
      resetShopFilters() {
        Store.patch({
          shopMode: defaultTripId,
          shopDay: todayId,
          storeFilter: 'all',
          shopFilter: 'Tất cả',
          hideChecked: false,
          searchQuery: ''
        });
      },
      toggleShopItem(checkKey) {
        const next = !state.checkedShop[checkKey];
        if (next) state.checkedShop[checkKey] = true;
        else delete state.checkedShop[checkKey];
        if (typeof checkKey === 'string' && checkKey.startsWith('adhoc_')) {
          const adhocId = checkKey.slice(6);
          const item = adhocItems.find((a) => a.id === adhocId);
          if (item) item.isChecked = next;
        }
        Store.save();
        return next;
      },
      savePurchaseOverride(checkKey, qty, price) {
        state.purchasedOverrides[checkKey] = { qty, price };
        state.checkedShop[checkKey] = qty > 0;
        Store.save();
      },
      resetPurchaseOverride(checkKey) {
        delete state.purchasedOverrides[checkKey];
        Store.save();
      },
      toggleInStock() {
        Store.patch({ showInStock: !state.showInStock });
      },
      togglePantry() {
        Store.patch({ pantryExpanded: !state.pantryExpanded });
      },
      dismissOnboarding() {
        Store.patch({ dismissedOnboarding: true });
      },
      showOnboarding() {
        Store.patch({ dismissedOnboarding: false, activeTab: 'shop' });
      },
      setActiveDay(dayId) {
        if (dayIds.includes(dayId)) Store.patch({ activeDay: dayId });
      },
      jumpToToday() {
        Store.patch({ activeDay: todayId });
      },
      toggleWeekTable() {
        Store.patch({ showWeekTable: !state.showWeekTable });
      },
      togglePrepStep(id) {
        const k = Menu.scopeKey(id);
        state.checkedPrep[k] = !state.checkedPrep[k];
        Store.save();
      },
      resetWeek() {
        const filterOutActive = (obj) => Object.fromEntries(
          Object.entries(obj || {}).filter(([k]) => !Menu.belongsToActiveMenu(k))
        );
        const nextCheckedShop = Object.fromEntries(
          Object.entries(state.checkedShop || {}).filter(([k]) => !Menu.belongsToActiveMenu(k) && !k.startsWith('adhoc_'))
        );
        for (const item of adhocItems) {
          item.isChecked = false;
        }
        template.adhocItems = adhocItems;
        Store.patch({
          checkedShop: nextCheckedShop,
          purchasedOverrides: filterOutActive(state.purchasedOverrides),
          checkedPrep: filterOutActive(state.checkedPrep),
          checkedLifestyle: {},
          hideChecked: false,
          searchQuery: ''
        });
      },
      toggleTheme: Theme.toggle,
      setCatalogFilter(cat) {
        Store.patch({ catalogFilter: cat });
      },
      setCatalogSearch(q) {
        state.catalogSearch = q;
        Store.save();
      },
      setEditingCatalogId(id) {
        state.editingCatalogId = id;
      },
      saveCatalogOverride: Catalog.saveOverride,
      resetCatalogOverride: Catalog.resetOverride,
      resetAllCatalogOverrides: Catalog.resetAll,
      validateFoodItemInput: Catalog.validateFoodInput,
      getBuiltInFoodImages: Catalog.getBuiltInImages,
      getFoodReferences: Catalog.getReferences,
      createFoodItem: Catalog.createFoodItem,
      updateFoodItem: Catalog.updateFoodItem,
      toggleFoodPantry: Catalog.toggleFoodPantry,
      archiveFoodItem: Catalog.archiveFoodItem,
      deleteFoodItem: Catalog.deleteFoodItem,
      getStoreTones: () => VALID_STORE_TONES,
      validateStoreInput: Stores.validateInput,
      getStoreReferences: Stores.getReferences,
      createStore: Stores.create,
      updateStore: Stores.update,
      reorderStores: Stores.reorder,
      deleteStore: Stores.remove,
      validateShoppingTrips: Trips.validateSchedule,
      saveShoppingTrips: Trips.save,
      deleteShoppingTrip: Trips.remove,
      getAdhocItems: () => adhocItems.map((a) => ({ ...a })),
      getAdhocItemById: (id) => {
        const found = adhocItems.find((a) => a.id === id);
        return found ? { ...found } : null;
      },
      validateAdhocItemInput: Adhoc.validateInput,
      createAdhocItem: Adhoc.create,
      updateAdhocItem: Adhoc.update,
      toggleAdhocItem: Adhoc.toggle,
      deleteAdhocItem: Adhoc.remove,
      getBuiltInMealImages: MenuCrud.getBuiltInMealImages,
      validateMenuPlanInput: MenuCrud.validateMenuPlanInput,
      createMenuPlan: MenuCrud.createMenuPlan,
      duplicateMenuPlan: MenuCrud.duplicateMenuPlan,
      updateMenuPlan: MenuCrud.updateMenuPlan,
      deleteMenuPlan: MenuCrud.deleteMenuPlan,
      validateMealInput: MenuCrud.validateMealInput,
      createMeal: MenuCrud.createMeal,
      updateMeal: MenuCrud.updateMeal,
      deleteMeal: MenuCrud.deleteMeal,
      reorderDayMeals: MenuCrud.reorderDayMeals,
      swapMeals: MenuCrud.swapMeals,
      addMealEntry: MenuCrud.addMealEntry,
      updateMealEntry: MenuCrud.updateMealEntry,
      removeMealEntry: MenuCrud.removeMealEntry,
      getTargetGap: Menu.getTargetGap,
      previewMacroScale: Menu.previewCustomTargets,
      applyMacroScale: Menu.applyMacroScale,
      getLastScaleUndo: Menu.getLastScaleUndo,
      undoLastMacroScale: Menu.undoLastMacroScale,
      validatePrepStepInput: PrepCrud.validateInput,
      createPrepStep: PrepCrud.create,
      updatePrepStep: PrepCrud.update,
      reorderPrepSteps: PrepCrud.reorder,
      deletePrepStep: PrepCrud.remove,
      validateTimerPresetInput: TimerCrud.validateInput,
      createTimerPreset: TimerCrud.create,
      updateTimerPreset: TimerCrud.update,
      reorderTimerPresets: TimerCrud.reorder,
      deleteTimerPreset: TimerCrud.remove,
      getTemplateDiff: TemplateSync.getDiff,
      importFromSystemTemplate: TemplateSync.importSelected,
      restoreTemplateMenuPlan: TemplateSync.restoreMenuPlan,
      resetWorkspaceToTemplate: TemplateSync.resetToTemplate,
      setTab(nextTab) {
        if (VALID_TABS.has(nextTab)) Store.patch({ activeTab: nextTab });
      }
    };
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    VALID_STORE_TONES,
    formatTripFullLabel,
    fmtNum,
    fmtScaled,
    fmtVnd,
    fmtQty,
    formatPackQty,
    fmtMarketQty,
    PERSISTED_WORKSPACE_STATE_KEYS,
    extractPersistedWorkspaceState,
    createCloudCacheStorage,
    createLocalStorageWorkspaceRepository,
    createInMemoryWorkspaceRepository,
    createMealFacade
  };
}
