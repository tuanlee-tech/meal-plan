import { generateId } from './crypto.mjs';
import { SYSTEM_TEMPLATE, buildMenuShoppingItems, MacroEngine } from './template.mjs';

const VALID_TABS = new Set(['shop', 'menu', 'prep', 'guide']);

export const DEFAULT_WORKSPACE_STATE = Object.freeze({
  activeTab: 'shop',
  activeMenuId: SYSTEM_TEMPLATE.menuPlans[0]?.id || 'com_nha',
  shopMode: SYSTEM_TEMPLATE.shoppingTrips[0]?.id || 'trip1',
  shopDay: 'T2',
  showInStock: false,
  storeFilter: 'all',
  shopFilter: 'Tất cả',
  hideChecked: false,
  checkedShop: {},
  purchasedOverrides: {},
  catalogOverrides: {},
  activeDay: 'T2',
  showWeekTable: false,
  checkedPrep: {},
  dismissedOnboarding: false,
  pantryExpanded: false,
  customTargets: null,
  lastScaleUndo: null,
  darkMode: null
});

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeCheckedMap(raw) {
  if (!isPlainObject(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v) out[String(k)] = true;
  }
  return out;
}

function sanitizePurchasedOverrides(raw) {
  if (!isPlainObject(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!isPlainObject(v)) continue;
    const qty = Number(v.qty);
    if (!Number.isFinite(qty) || qty < 0) continue;
    const price = v.price === null || v.price === undefined
      ? null
      : (Number.isFinite(Number(v.price)) && Number(v.price) >= 0 ? Math.round(Number(v.price)) : null);
    out[String(k)] = { qty: +qty.toFixed(2), price };
  }
  return out;
}

function sanitizeCatalogOverrides(raw) {
  if (!isPlainObject(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!isPlainObject(v)) continue;
    const entry = {};
    if (v.packPrice !== undefined && v.packPrice !== null && Number.isFinite(Number(v.packPrice))) {
      entry.packPrice = Math.max(0, Math.round(Number(v.packPrice)));
    }
    if (v.packSize !== undefined && v.packSize !== null && Number.isFinite(Number(v.packSize)) && Number(v.packSize) > 0) {
      entry.packSize = Number(v.packSize);
    }
    if (typeof v.packLabel === 'string' && v.packLabel.trim()) {
      entry.packLabel = v.packLabel.trim().slice(0, 80);
    }
    if (typeof v.store === 'string' && v.store.trim()) {
      entry.store = v.store.trim().slice(0, 60);
    }
    if (Object.keys(entry).length > 0) {
      out[String(k)] = entry;
    }
  }
  return out;
}

export function sanitizeWorkspaceState(raw, validContext = {}) {
  const src = isPlainObject(raw) ? raw : {};
  const menuIds = validContext.menuIds || SYSTEM_TEMPLATE.menuPlans.map((m) => m.id);
  const tripIds = validContext.tripIds || SYSTEM_TEMPLATE.shoppingTrips.map((t) => t.id);
  const storeIds = validContext.storeIds || SYSTEM_TEMPLATE.stores.map((s) => s.id);
  const dayIds = validContext.dayIds || SYSTEM_TEMPLATE.days.map((d) => d.id);
  const defaultMenuId = menuIds[0] || DEFAULT_WORKSPACE_STATE.activeMenuId;
  const defaultTripId = tripIds[0] || DEFAULT_WORKSPACE_STATE.shopMode;
  const defaultDayId = dayIds[0] || 'T2';

  const rawCustom = isPlainObject(src.customTargets) ? src.customTargets : null;
  let customTargets = null;
  if (rawCustom) {
    const check = MacroEngine.validateMacroInput(rawCustom.kcal, rawCustom.p);
    if (check && check.ok) {
      customTargets = { kcal: check.kcal, p: check.p };
    }
  }

  const isValidShopMode = (mode) => mode === 'week' || mode === 'day' || tripIds.includes(mode);
  const rawStoreFilter = typeof src.storeFilter === 'string' && src.storeFilter.trim() ? src.storeFilter.trim().slice(0, 60) : 'all';
  const storeFilter = rawStoreFilter === 'all' || storeIds.includes(rawStoreFilter) ? rawStoreFilter : 'all';

  const rawUndo = isPlainObject(src.lastScaleUndo) ? src.lastScaleUndo : null;
  let lastScaleUndo = null;
  if (
    rawUndo &&
    typeof rawUndo.menuPlanId === 'string' &&
    menuIds.includes(rawUndo.menuPlanId) &&
    Array.isArray(rawUndo.entries) &&
    rawUndo.entries.length > 0 &&
    isPlainObject(rawUndo.target)
  ) {
    const cleanEntries = rawUndo.entries
      .filter((e) => isPlainObject(e) && typeof e.id === 'string' && Number.isFinite(Number(e.qty)) && Number(e.qty) > 0)
      .map((e) => ({ id: e.id, qty: Number(e.qty), name: typeof e.name === 'string' ? e.name : '' }));
    if (cleanEntries.length > 0) {
      lastScaleUndo = {
        menuPlanId: rawUndo.menuPlanId,
        appliedAt: typeof rawUndo.appliedAt === 'string' ? rawUndo.appliedAt : '',
        target: {
          kcal: Number(rawUndo.target.kcal) || 0,
          p: Number(rawUndo.target.p) || 0,
          c: Number(rawUndo.target.c) || 0,
          f: Number(rawUndo.target.f) || 0
        },
        entries: cleanEntries
      };
    }
  }

  return {
    activeTab: VALID_TABS.has(src.activeTab) ? src.activeTab : DEFAULT_WORKSPACE_STATE.activeTab,
    activeMenuId: menuIds.includes(src.activeMenuId) ? src.activeMenuId : defaultMenuId,
    shopMode: isValidShopMode(src.shopMode) ? src.shopMode : defaultTripId,
    shopDay: dayIds.includes(src.shopDay) ? src.shopDay : defaultDayId,
    showInStock: Boolean(src.showInStock),
    storeFilter,
    shopFilter: typeof src.shopFilter === 'string' && src.shopFilter.trim() ? src.shopFilter.trim().slice(0, 60) : 'Tất cả',
    hideChecked: Boolean(src.hideChecked),
    checkedShop: sanitizeCheckedMap(src.checkedShop),
    purchasedOverrides: sanitizePurchasedOverrides(src.purchasedOverrides),
    catalogOverrides: sanitizeCatalogOverrides(src.catalogOverrides),
    activeDay: dayIds.includes(src.activeDay) ? src.activeDay : defaultDayId,
    showWeekTable: Boolean(src.showWeekTable),
    checkedPrep: sanitizeCheckedMap(src.checkedPrep),
    dismissedOnboarding: Boolean(src.dismissedOnboarding),
    pantryExpanded: Boolean(src.pantryExpanded),
    customTargets,
    lastScaleUndo,
    darkMode: typeof src.darkMode === 'boolean' ? src.darkMode : null
  };
}

function chunkedInsertStatements(db, table, columns, rows) {
  if (!rows.length) return [];
  const maxRowsPerStmt = Math.max(1, Math.floor(90 / columns.length));
  const rowPlaceholder = `(${columns.map(() => '?').join(', ')})`;
  const colList = columns.join(', ');
  const statements = [];

  for (let i = 0; i < rows.length; i += maxRowsPerStmt) {
    const slice = rows.slice(i, i + maxRowsPerStmt);
    const placeholders = slice.map(() => rowPlaceholder).join(', ');
    const bindings = [];
    for (const row of slice) {
      for (const val of row) {
        bindings.push(val === undefined ? null : val);
      }
    }
    statements.push(
      db.prepare(`INSERT INTO ${table} (${colList}) VALUES ${placeholders}`).bind(...bindings)
    );
  }
  return statements;
}

export async function findWorkspaceRowByUserId(db, userId) {
  return db
    .prepare('SELECT id, user_id, template_version, state_json, created_at, updated_at FROM workspaces WHERE user_id = ?')
    .bind(userId)
    .first();
}

export function buildWorkspaceSeedStatements(db, workspaceId, template = SYSTEM_TEMPLATE) {
  const statements = [];

  statements.push(
    ...chunkedInsertStatements(
      db,
      'workspace_stores',
      ['workspace_id', 'id', 'label', 'short', 'tone', 'is_loose_weight', 'sort_order'],
      template.stores.map((s, idx) => [
        workspaceId,
        s.id,
        s.label,
        s.short,
        s.tone,
        s.isLooseWeight ? 1 : 0,
        s.sortOrder ?? idx + 1
      ])
    )
  );

  statements.push(
    ...chunkedInsertStatements(
      db,
      'workspace_shopping_trips',
      ['workspace_id', 'id', 'label', 'full_label', 'days_json', 'sort_order'],
      template.shoppingTrips.map((t, idx) => [
        workspaceId,
        t.id,
        t.label,
        t.fullLabel,
        JSON.stringify(t.days || []),
        t.sortOrder ?? idx + 1
      ])
    )
  );

  statements.push(
    ...chunkedInsertStatements(
      db,
      'workspace_timer_presets',
      ['workspace_id', 'id', 'seconds', 'short', 'label', 'sort_order'],
      template.kitchenTimerPresets.map((p, idx) => [
        workspaceId,
        p.id,
        p.seconds,
        p.short,
        p.label,
        p.sortOrder ?? idx + 1
      ])
    )
  );

  statements.push(
    ...chunkedInsertStatements(
      db,
      'workspace_food_items',
      [
        'workspace_id', 'id', 'source_template_id', 'name', 'cat', 'macro_role',
        'base_qty', 'base_unit', 'kcal', 'p', 'c', 'f',
        'shop_id', 'store_id', 'pack_size', 'pack_unit', 'pack_label', 'pack_price',
        'buy_ratio', 'has_shell_ratio', 'is_pantry', 'estimated', 'img', 'sort_order'
      ],
      template.foodItems.map((f, idx) => [
        workspaceId,
        f.id,
        f.id,
        f.name,
        f.cat,
        f.macroRole,
        f.baseQty,
        f.baseUnit,
        f.kcal,
        f.p,
        f.c,
        f.f,
        f.shopId ?? null,
        f.store,
        f.packSize,
        f.packUnit,
        f.packLabel,
        Math.round(f.packPrice),
        f.buyRatio != null ? f.buyRatio : null,
        f.buyRatio && f.buyRatio > 1.01 ? 1 : 0,
        f.isPantry ? 1 : 0,
        f.estimated ? 1 : 0,
        f.img || '',
        idx + 1
      ])
    )
  );

  const menuPlanRows = [];
  const mealRows = [];
  const entryRows = [];
  const prepRows = [];

  template.menuPlans.forEach((plan, pIdx) => {
    const daysMeta = (plan.mealPlan || []).map((d) => ({
      id: d.id,
      short: d.short || d.id,
      label: d.label || d.id,
      tag: d.tag || ''
    }));
    menuPlanRows.push([
      workspaceId,
      plan.id,
      plan.id,
      plan.name,
      plan.fullName || plan.name,
      plan.subtitle || '',
      plan.tone || 'emerald',
      plan.heroImg || '',
      JSON.stringify(plan.highlights || []),
      JSON.stringify(daysMeta),
      pIdx + 1
    ]);

    (plan.mealPlan || []).forEach((day) => {
      (day.meals || []).forEach((meal, mIdx) => {
        const mealId = `${plan.id}__${day.id}__m${mIdx}`;
        mealRows.push([
          workspaceId,
          mealId,
          plan.id,
          day.id,
          meal.type,
          meal.title,
          meal.method || '',
          meal.imgKey || '',
          mIdx + 1
        ]);
        (meal.items || []).forEach((entry, eIdx) => {
          const entryId = `${mealId}__e${eIdx}`;
          entryRows.push([
            workspaceId,
            entryId,
            mealId,
            entry.foodId,
            entry.qty,
            entry.name,
            eIdx + 1
          ]);
        });
      });
    });

    (plan.prepSteps || []).forEach((step, sIdx) => {
      const stepId = `${plan.id}__${step.id}`;
      prepRows.push([
        workspaceId,
        stepId,
        plan.id,
        step.time,
        step.title,
        JSON.stringify(step.bullets || []),
        step.tip || '',
        sIdx + 1
      ]);
    });
  });

  statements.push(
    ...chunkedInsertStatements(
      db,
      'workspace_menu_plans',
      [
        'workspace_id', 'id', 'source_template_id', 'name', 'full_name', 'subtitle',
        'tone', 'hero_img', 'highlights_json', 'days_meta_json', 'sort_order'
      ],
      menuPlanRows
    )
  );
  statements.push(
    ...chunkedInsertStatements(
      db,
      'workspace_meals',
      ['workspace_id', 'id', 'menu_plan_id', 'day_id', 'meal_type', 'title', 'method', 'img_key', 'sort_order'],
      mealRows
    )
  );
  statements.push(
    ...chunkedInsertStatements(
      db,
      'workspace_meal_entries',
      ['workspace_id', 'id', 'meal_id', 'food_id', 'qty', 'display_name', 'sort_order'],
      entryRows
    )
  );
  statements.push(
    ...chunkedInsertStatements(
      db,
      'workspace_prep_steps',
      ['workspace_id', 'id', 'menu_plan_id', 'time_window', 'title', 'bullets_json', 'tip', 'sort_order'],
      prepRows
    )
  );

  return statements;
}

export async function forkPersonalWorkspace(db, userId, template = SYSTEM_TEMPLATE) {
  const workspaceId = generateId('ws');
  const now = new Date().toISOString();
  const initialState = sanitizeWorkspaceState(DEFAULT_WORKSPACE_STATE, {
    menuIds: template.menuPlans.map((m) => m.id),
    tripIds: template.shoppingTrips.map((t) => t.id),
    storeIds: template.stores.map((s) => s.id),
    dayIds: template.days.map((d) => d.id)
  });

  const statements = [
    db
      .prepare(
        'INSERT INTO workspaces (id, user_id, template_version, state_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .bind(workspaceId, userId, template.version, JSON.stringify(initialState), now, now),
    ...buildWorkspaceSeedStatements(db, workspaceId, template)
  ];

  try {
    await db.batch(statements);
    return workspaceId;
  } catch (err) {
    // Handle idempotent race if another request forked the workspace concurrently
    const existing = await findWorkspaceRowByUserId(db, userId);
    if (existing) {
      return existing.id;
    }
    throw err;
  }
}

export async function ensurePersonalWorkspaceForUser(db, userId) {
  const existing = await findWorkspaceRowByUserId(db, userId);
  if (existing) {
    const workspace = await loadPersonalWorkspace(db, existing.id);
    return { workspace, isNewWorkspace: false };
  }
  const workspaceId = await forkPersonalWorkspace(db, userId, SYSTEM_TEMPLATE);
  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return { workspace, isNewWorkspace: true };
}

function safeJsonParse(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function stripPlanPrefix(planId, rawId) {
  const prefix = `${planId}__`;
  return rawId.startsWith(prefix) ? rawId.slice(prefix.length) : rawId;
}

export async function loadPersonalWorkspace(db, workspaceId) {
  const wsRow = await db
    .prepare('SELECT id, user_id, template_version, state_json, created_at, updated_at FROM workspaces WHERE id = ?')
    .bind(workspaceId)
    .first();

  if (!wsRow) return null;

  const [storeRes, tripRes, timerRes, foodRes, planRes, mealRes, entryRes, prepRes, adhocRes] = await Promise.all([
    db.prepare('SELECT id, label, short, tone, is_loose_weight, sort_order FROM workspace_stores WHERE workspace_id = ? ORDER BY sort_order ASC, id ASC').bind(workspaceId).all(),
    db.prepare('SELECT id, label, full_label, days_json, sort_order FROM workspace_shopping_trips WHERE workspace_id = ? ORDER BY sort_order ASC, id ASC').bind(workspaceId).all(),
    db.prepare('SELECT id, seconds, short, label, sort_order FROM workspace_timer_presets WHERE workspace_id = ? ORDER BY sort_order ASC, id ASC').bind(workspaceId).all(),
    db.prepare('SELECT id, source_template_id, name, cat, macro_role, base_qty, base_unit, kcal, p, c, f, shop_id, store_id, pack_size, pack_unit, pack_label, pack_price, buy_ratio, is_pantry, is_archived, estimated, img, sort_order FROM workspace_food_items WHERE workspace_id = ? ORDER BY sort_order ASC, id ASC').bind(workspaceId).all(),
    db.prepare('SELECT id, source_template_id, name, full_name, subtitle, tone, hero_img, highlights_json, days_meta_json, sort_order FROM workspace_menu_plans WHERE workspace_id = ? ORDER BY sort_order ASC, id ASC').bind(workspaceId).all(),
    db.prepare('SELECT id, menu_plan_id, day_id, meal_type, title, method, img_key, sort_order FROM workspace_meals WHERE workspace_id = ? ORDER BY menu_plan_id ASC, day_id ASC, sort_order ASC, id ASC').bind(workspaceId).all(),
    db.prepare('SELECT id, meal_id, food_id, qty, display_name, sort_order FROM workspace_meal_entries WHERE workspace_id = ? ORDER BY meal_id ASC, sort_order ASC, id ASC').bind(workspaceId).all(),
    db.prepare('SELECT id, menu_plan_id, time_window, title, bullets_json, tip, sort_order FROM workspace_prep_steps WHERE workspace_id = ? ORDER BY menu_plan_id ASC, sort_order ASC, id ASC').bind(workspaceId).all(),
    db.prepare('SELECT id, name, cat, qty_label, estimated_price, actual_price, store_id, scope_type, trip_id, day_id, note, is_checked, sort_order, created_at, updated_at FROM workspace_adhoc_items WHERE workspace_id = ? ORDER BY sort_order ASC, created_at ASC, id ASC').bind(workspaceId).all()
  ]);

  const stores = (storeRes.results || []).map((r) => ({
    id: r.id,
    label: r.label,
    short: r.short,
    tone: r.tone,
    isLooseWeight: Boolean(r.is_loose_weight),
    sortOrder: r.sort_order
  }));

  const shoppingTrips = (tripRes.results || []).map((r) => ({
    id: r.id,
    label: r.label,
    fullLabel: r.full_label,
    days: safeJsonParse(r.days_json, []),
    sortOrder: r.sort_order
  }));

  const kitchenTimerPresets = (timerRes.results || []).map((r) => ({
    id: r.id,
    seconds: r.seconds,
    short: r.short,
    label: r.label,
    sortOrder: r.sort_order
  }));

  const foodItems = (foodRes.results || []).map((r) => {
    const item = {
      id: r.id,
      sourceTemplateId: r.source_template_id || null,
      name: r.name,
      cat: r.cat,
      macroRole: r.macro_role,
      baseQty: r.base_qty,
      baseUnit: r.base_unit,
      kcal: r.kcal,
      p: r.p,
      c: r.c,
      f: r.f,
      shopId: r.shop_id ?? null,
      store: r.store_id,
      packSize: r.pack_size,
      packUnit: r.pack_unit,
      packLabel: r.pack_label,
      packPrice: r.pack_price,
      isPantry: Boolean(r.is_pantry),
      isArchived: Boolean(r.is_archived),
      estimated: Boolean(r.estimated),
      img: r.img ?? ''
    };
    if (r.buy_ratio != null) {
      item.buyRatio = r.buy_ratio;
    }
    return item;
  });

  const foodMap = Object.fromEntries(foodItems.map((f) => [f.id, f]));
  const entriesByMeal = new Map();
  for (const r of entryRes.results || []) {
    const food = foodMap[r.food_id];
    const ratio = food && food.baseQty > 0 ? r.qty / food.baseQty : 0;
    const entry = {
      id: r.id,
      foodId: r.food_id,
      qty: r.qty,
      name: r.display_name,
      kcal: food ? +(food.kcal * ratio).toFixed(1) : 0,
      p: food ? +(food.p * ratio).toFixed(1) : 0,
      c: food ? +(food.c * ratio).toFixed(1) : 0,
      f: food ? +(food.f * ratio).toFixed(1) : 0
    };
    if (!entriesByMeal.has(r.meal_id)) entriesByMeal.set(r.meal_id, []);
    entriesByMeal.get(r.meal_id).push(entry);
  }

  const mealsByPlanDay = new Map();
  for (const r of mealRes.results || []) {
    const key = `${r.menu_plan_id}::${r.day_id}`;
    if (!mealsByPlanDay.has(key)) mealsByPlanDay.set(key, []);
    mealsByPlanDay.get(key).push({
      id: r.id,
      type: r.meal_type,
      title: r.title,
      method: r.method || '',
      imgKey: r.img_key || '',
      items: entriesByMeal.get(r.id) || []
    });
  }

  const prepByPlan = new Map();
  for (const r of prepRes.results || []) {
    if (!prepByPlan.has(r.menu_plan_id)) prepByPlan.set(r.menu_plan_id, []);
    prepByPlan.get(r.menu_plan_id).push({
      id: stripPlanPrefix(r.menu_plan_id, r.id),
      time: r.time_window,
      title: r.title,
      bullets: safeJsonParse(r.bullets_json, []),
      tip: r.tip || ''
    });
  }

  const dayIds = SYSTEM_TEMPLATE.days.map((d) => d.id);
  const nonPantryCategories = new Set(foodItems.filter((f) => !f.isPantry).map((f) => f.cat));
  const shoppingCategories = nonPantryCategories.size > 0
    ? SYSTEM_TEMPLATE.foodCategories.filter((c) => nonPantryCategories.has(c))
    : SYSTEM_TEMPLATE.foodCategories;

  const menuPlans = (planRes.results || []).map((r) => {
    const daysMeta = safeJsonParse(r.days_meta_json, []);
    const orderedDays = daysMeta.length ? daysMeta : SYSTEM_TEMPLATE.days;
    const mealPlan = orderedDays.map((d) => ({
      id: d.id,
      short: d.short || d.id,
      label: d.label || d.id,
      tag: d.tag || '',
      meals: mealsByPlanDay.get(`${r.id}::${d.id}`) || []
    }));
    const shoppingItems = buildMenuShoppingItems(mealPlan, {
      foodMap,
      dayIds,
      stores,
      shoppingTrips,
      categories: shoppingCategories
    });
    return {
      id: r.id,
      sourceTemplateId: r.source_template_id || null,
      name: r.name,
      fullName: r.full_name,
      subtitle: r.subtitle || '',
      tone: r.tone || 'emerald',
      heroImg: r.hero_img || '',
      highlights: safeJsonParse(r.highlights_json, []),
      mealPlan,
      shoppingItems,
      prepSteps: prepByPlan.get(r.id) || []
    };
  });

  const adhocItems = (adhocRes.results || []).map((r) => ({
    id: r.id,
    name: r.name,
    cat: r.cat,
    qtyLabel: r.qty_label,
    estimatedPrice: Number(r.estimated_price || 0),
    actualPrice: r.actual_price == null ? null : Number(r.actual_price),
    store: r.store_id,
    scopeType: r.scope_type,
    tripId: r.trip_id ?? null,
    dayId: r.day_id ?? null,
    note: r.note || '',
    isChecked: Boolean(r.is_checked),
    sortOrder: Number(r.sort_order || 0),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }));

  const data = {
    version: wsRow.template_version,
    defaultTargets: SYSTEM_TEMPLATE.defaultTargets,
    macroTargetPresets: SYSTEM_TEMPLATE.macroTargetPresets,
    days: SYSTEM_TEMPLATE.days,
    foodCategories: SYSTEM_TEMPLATE.foodCategories,
    stores,
    shoppingTrips,
    adhocItems,
    kitchenTimerPresets,
    media: SYSTEM_TEMPLATE.media,
    foodItems,
    menuPlans
  };

  const parsedState = safeJsonParse(wsRow.state_json, {});
  const state = sanitizeWorkspaceState(parsedState, {
    menuIds: menuPlans.map((m) => m.id),
    tripIds: shoppingTrips.map((t) => t.id),
    storeIds: stores.map((s) => s.id),
    dayIds
  });
  for (const item of adhocItems) {
    const checkKey = `adhoc_${item.id}`;
    if (item.isChecked) state.checkedShop[checkKey] = true;
    else delete state.checkedShop[checkKey];
  }

  return {
    id: wsRow.id,
    userId: wsRow.user_id,
    templateVersion: wsRow.template_version,
    createdAt: wsRow.created_at,
    updatedAt: wsRow.updated_at,
    state,
    data
  };
}

export async function savePersonalWorkspaceState(db, workspaceId, incomingState, { merge = false } = {}) {
  const wsRow = await db
    .prepare('SELECT id, template_version, state_json FROM workspaces WHERE id = ?')
    .bind(workspaceId)
    .first();
  if (!wsRow) return null;

  const [planRes, tripRes, storeRes] = await Promise.all([
    db.prepare('SELECT id FROM workspace_menu_plans WHERE workspace_id = ? ORDER BY sort_order ASC, id ASC').bind(workspaceId).all(),
    db.prepare('SELECT id FROM workspace_shopping_trips WHERE workspace_id = ? ORDER BY sort_order ASC, id ASC').bind(workspaceId).all(),
    db.prepare('SELECT id FROM workspace_stores WHERE workspace_id = ? ORDER BY sort_order ASC, id ASC').bind(workspaceId).all()
  ]);

  const validContext = {
    menuIds: (planRes.results || []).map((r) => r.id),
    tripIds: (tripRes.results || []).map((r) => r.id),
    storeIds: (storeRes.results || []).map((r) => r.id),
    dayIds: SYSTEM_TEMPLATE.days.map((d) => d.id)
  };

  const current = merge ? safeJsonParse(wsRow.state_json, {}) : {};
  const merged = merge ? { ...current, ...(isPlainObject(incomingState) ? incomingState : {}) } : incomingState;
  const sanitized = sanitizeWorkspaceState(merged, validContext);
  const updatedAt = new Date().toISOString();

  const adhocRes = await db
    .prepare('SELECT id, is_checked FROM workspace_adhoc_items WHERE workspace_id = ?')
    .bind(workspaceId)
    .all();

  const statements = [
    db
      .prepare('UPDATE workspaces SET state_json = ?, updated_at = ? WHERE id = ?')
      .bind(JSON.stringify(sanitized), updatedAt, workspaceId)
  ];

  for (const row of adhocRes.results || []) {
    const wantChecked = Boolean(sanitized.checkedShop[`adhoc_${row.id}`]);
    if (Boolean(row.is_checked) !== wantChecked) {
      statements.push(
        db
          .prepare('UPDATE workspace_adhoc_items SET is_checked = ?, updated_at = ? WHERE workspace_id = ? AND id = ?')
          .bind(wantChecked ? 1 : 0, updatedAt, workspaceId, row.id)
      );
    }
  }

  await db.batch(statements);

  return {
    id: wsRow.id,
    templateVersion: wsRow.template_version,
    updatedAt,
    state: sanitized
  };
}
