import { generateId } from './crypto.mjs';
import { SYSTEM_TEMPLATE } from './template.mjs';
import {
  DEFAULT_WORKSPACE_STATE,
  buildWorkspaceSeedStatements,
  loadPersonalWorkspace,
  sanitizeWorkspaceState
} from './workspace.mjs';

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
      for (const val of row) bindings.push(val === undefined ? null : val);
    }
    statements.push(
      db.prepare(`INSERT INTO ${table} (${colList}) VALUES ${placeholders}`).bind(...bindings)
    );
  }
  return statements;
}

function resolveStoreIdForTemplateFood(food, validStoreIds, fallbackStoreId) {
  if (food.isPantry && food.store === 'pantry') return 'pantry';
  if (food.store && validStoreIds.has(food.store)) return food.store;
  return fallbackStoreId;
}

function makeFoodInsertRow(workspaceId, foodId, f, storeId, sortOrder) {
  return [
    workspaceId,
    foodId,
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
    f.shopId ?? foodId,
    storeId,
    f.packSize,
    f.packUnit,
    f.packLabel,
    Math.round(f.packPrice),
    f.buyRatio != null ? f.buyRatio : null,
    f.buyRatio && f.buyRatio > 1.01 ? 1 : 0,
    f.isPantry ? 1 : 0,
    f.estimated ? 1 : 0,
    f.img || '',
    sortOrder
  ];
}

const FOOD_INSERT_COLUMNS = [
  'workspace_id', 'id', 'source_template_id', 'name', 'cat', 'macro_role',
  'base_qty', 'base_unit', 'kcal', 'p', 'c', 'f',
  'shop_id', 'store_id', 'pack_size', 'pack_unit', 'pack_label', 'pack_price',
  'buy_ratio', 'has_shell_ratio', 'is_pantry', 'estimated', 'img', 'sort_order'
];

function collectMenuPlanDependencies(tp) {
  const deps = new Set();
  for (const day of tp.mealPlan || []) {
    for (const meal of day.meals || []) {
      for (const entry of meal.items || []) {
        if (entry.foodId) deps.add(entry.foodId);
      }
    }
  }
  return deps;
}

function buildPlanContentRows(workspaceId, planId, tp, foodIdResolver) {
  const mealRows = [];
  const entryRows = [];
  const prepRows = [];

  (tp.mealPlan || []).forEach((day) => {
    (day.meals || []).forEach((meal, mIdx) => {
      const mealId = generateId(`meal_${mIdx}`);
      mealRows.push([
        workspaceId,
        mealId,
        planId,
        day.id,
        meal.type,
        meal.title,
        meal.method || '',
        meal.imgKey || '',
        mIdx + 1
      ]);
      (meal.items || []).forEach((entry, eIdx) => {
        const mappedFoodId = foodIdResolver(entry.foodId);
        if (!mappedFoodId) return;
        entryRows.push([
          workspaceId,
          generateId(`ent_${eIdx}`),
          mealId,
          mappedFoodId,
          entry.qty,
          entry.name,
          eIdx + 1
        ]);
      });
    });
  });

  (tp.prepSteps || []).forEach((step, sIdx) => {
    const localId = step.id || generateId('prep');
    prepRows.push([
      workspaceId,
      `${planId}__${localId}`,
      planId,
      step.time,
      step.title,
      JSON.stringify(step.bullets || []),
      step.tip || '',
      sIdx + 1
    ]);
  });

  return { mealRows, entryRows, prepRows };
}

export async function getWorkspaceTemplateDiff(db, workspaceId, template = SYSTEM_TEMPLATE) {
  const workspace = await loadPersonalWorkspace(db, workspaceId);
  if (!workspace) return null;

  const existingFoodKeys = new Set();
  for (const f of workspace.data.foodItems || []) {
    if (f.sourceTemplateId) existingFoodKeys.add(f.sourceTemplateId);
    existingFoodKeys.add(f.id);
  }
  const existingPlanKeys = new Set();
  for (const m of workspace.data.menuPlans || []) {
    if (m.sourceTemplateId) existingPlanKeys.add(m.sourceTemplateId);
    existingPlanKeys.add(m.id);
  }

  const newFoodItems = (template.foodItems || [])
    .filter((f) => !existingFoodKeys.has(f.id))
    .map((f) => ({
      id: f.id,
      name: f.name,
      cat: f.cat,
      macroRole: f.macroRole,
      packLabel: f.packLabel,
      packPrice: f.packPrice,
      isPantry: Boolean(f.isPantry)
    }));

  const newMenuPlans = (template.menuPlans || [])
    .filter((m) => !existingPlanKeys.has(m.id))
    .map((m) => ({
      id: m.id,
      name: m.name,
      fullName: m.fullName || m.name,
      subtitle: m.subtitle || '',
      tone: m.tone || 'emerald'
    }));

  const restorableMenuPlans = (template.menuPlans || []).map((m) => ({
    id: m.id,
    name: m.name,
    fullName: m.fullName || m.name,
    existsInWorkspace: existingPlanKeys.has(m.id)
  }));

  return {
    workspaceVersion: workspace.templateVersion,
    latestVersion: template.version,
    hasUpdate: workspace.templateVersion !== template.version,
    newFoodItems,
    newMenuPlans,
    restorableMenuPlans
  };
}

export async function importFromSystemTemplate(db, workspaceId, payload = {}, template = SYSTEM_TEMPLATE) {
  const workspace = await loadPersonalWorkspace(db, workspaceId);
  if (!workspace) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy Personal Workspace.' };
  }

  const requestedFoodIds = Array.isArray(payload.foodIds)
    ? [...new Set(payload.foodIds.map((id) => (typeof id === 'string' ? id.trim() : '')).filter(Boolean))]
    : [];
  const requestedPlanIds = Array.isArray(payload.menuPlanIds)
    ? [...new Set(payload.menuPlanIds.map((id) => (typeof id === 'string' ? id.trim() : '')).filter(Boolean))]
    : [];
  const acknowledgeVersion = Boolean(payload.acknowledgeVersion);

  const templateFoodMap = new Map((template.foodItems || []).map((f) => [f.id, f]));
  const templatePlanMap = new Map((template.menuPlans || []).map((m) => [m.id, m]));

  const existingFoodIds = new Set(workspace.data.foodItems.map((f) => f.id));
  const foodByTemplateKey = new Map();
  for (const f of workspace.data.foodItems) {
    if (f.sourceTemplateId) foodByTemplateKey.set(f.sourceTemplateId, f.id);
    if (!foodByTemplateKey.has(f.id)) foodByTemplateKey.set(f.id, f.id);
  }

  const existingPlanIds = new Set(workspace.data.menuPlans.map((m) => m.id));
  const existingPlanTemplateKeys = new Set();
  for (const m of workspace.data.menuPlans) {
    if (m.sourceTemplateId) existingPlanTemplateKeys.add(m.sourceTemplateId);
    existingPlanTemplateKeys.add(m.id);
  }

  const validStoreIds = new Set(workspace.data.stores.map((s) => s.id));
  const fallbackStoreId = workspace.data.stores[0]?.id || 'kfm';

  let nextFoodSort = workspace.data.foodItems.length;
  let nextPlanSort = workspace.data.menuPlans.length;

  const foodRows = [];
  const importedFoodIds = [];
  const autoImportedDependencyFoodIds = [];

  const ensureTemplateFood = (templateFoodId, isAutoDependency = false) => {
    if (foodByTemplateKey.has(templateFoodId)) {
      return foodByTemplateKey.get(templateFoodId);
    }
    const tf = templateFoodMap.get(templateFoodId);
    if (!tf) return null;
    const newId = existingFoodIds.has(tf.id) ? generateId('food') : tf.id;
    existingFoodIds.add(newId);
    foodByTemplateKey.set(tf.id, newId);
    nextFoodSort += 1;
    const storeId = resolveStoreIdForTemplateFood(tf, validStoreIds, fallbackStoreId);
    foodRows.push(makeFoodInsertRow(workspaceId, newId, tf, storeId, nextFoodSort));
    if (isAutoDependency) autoImportedDependencyFoodIds.push(newId);
    else importedFoodIds.push(newId);
    return newId;
  };

  for (const foodId of requestedFoodIds) {
    ensureTemplateFood(foodId, false);
  }

  const planRows = [];
  const allMealRows = [];
  const allEntryRows = [];
  const allPrepRows = [];
  const importedMenuPlanIds = [];

  for (const planId of requestedPlanIds) {
    if (existingPlanTemplateKeys.has(planId)) continue;
    const tp = templatePlanMap.get(planId);
    if (!tp) continue;

    for (const depFoodId of collectMenuPlanDependencies(tp)) {
      ensureTemplateFood(depFoodId, true);
    }

    const newPlanId = existingPlanIds.has(tp.id) ? generateId('plan') : tp.id;
    existingPlanIds.add(newPlanId);
    existingPlanTemplateKeys.add(tp.id);
    nextPlanSort += 1;

    const daysMeta = (tp.mealPlan || []).map((d) => ({
      id: d.id,
      short: d.short || d.id,
      label: d.label || d.id,
      tag: d.tag || ''
    }));
    planRows.push([
      workspaceId,
      newPlanId,
      tp.id,
      tp.name,
      tp.fullName || tp.name,
      tp.subtitle || '',
      tp.tone || 'emerald',
      tp.heroImg || '',
      JSON.stringify(tp.highlights || []),
      JSON.stringify(daysMeta),
      nextPlanSort
    ]);

    const { mealRows, entryRows, prepRows } = buildPlanContentRows(
      workspaceId,
      newPlanId,
      tp,
      (tplFoodId) => foodByTemplateKey.get(tplFoodId) || null
    );
    allMealRows.push(...mealRows);
    allEntryRows.push(...entryRows);
    allPrepRows.push(...prepRows);
    importedMenuPlanIds.push(newPlanId);
  }

  const shouldBumpVersion = acknowledgeVersion || importedFoodIds.length > 0 || importedMenuPlanIds.length > 0;
  const now = new Date().toISOString();
  const statements = [
    ...chunkedInsertStatements(db, 'workspace_food_items', FOOD_INSERT_COLUMNS, foodRows),
    ...chunkedInsertStatements(
      db,
      'workspace_menu_plans',
      [
        'workspace_id', 'id', 'source_template_id', 'name', 'full_name', 'subtitle',
        'tone', 'hero_img', 'highlights_json', 'days_meta_json', 'sort_order'
      ],
      planRows
    ),
    ...chunkedInsertStatements(
      db,
      'workspace_meals',
      ['workspace_id', 'id', 'menu_plan_id', 'day_id', 'meal_type', 'title', 'method', 'img_key', 'sort_order'],
      allMealRows
    ),
    ...chunkedInsertStatements(
      db,
      'workspace_meal_entries',
      ['workspace_id', 'id', 'meal_id', 'food_id', 'qty', 'display_name', 'sort_order'],
      allEntryRows
    ),
    ...chunkedInsertStatements(
      db,
      'workspace_prep_steps',
      ['workspace_id', 'id', 'menu_plan_id', 'time_window', 'title', 'bullets_json', 'tip', 'sort_order'],
      allPrepRows
    )
  ];

  if (shouldBumpVersion) {
    statements.push(
      db
        .prepare('UPDATE workspaces SET template_version = ?, updated_at = ? WHERE id = ?')
        .bind(template.version, now, workspaceId)
    );
  } else {
    statements.push(db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(now, workspaceId));
  }

  await db.batch(statements);
  const updatedWorkspace = await loadPersonalWorkspace(db, workspaceId);
  return {
    ok: true,
    importedFoodIds,
    importedMenuPlanIds,
    autoImportedDependencyFoodIds,
    templateVersion: updatedWorkspace.templateVersion,
    workspace: updatedWorkspace
  };
}

export async function restoreTemplateMenuPlan(db, workspaceId, payload = {}, template = SYSTEM_TEMPLATE) {
  if (payload.confirm !== true) {
    return {
      ok: false,
      status: 400,
      code: 'CONFIRMATION_REQUIRED',
      error: 'Vui lòng xác nhận khôi phục bộ thực đơn mẫu.'
    };
  }

  const templateMenuPlanId = typeof payload.templateMenuPlanId === 'string' ? payload.templateMenuPlanId.trim() : '';
  const tp = (template.menuPlans || []).find((m) => m.id === templateMenuPlanId);
  if (!tp) {
    return {
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      error: 'Không tìm thấy bộ thực đơn trong System Template.'
    };
  }

  const workspace = await loadPersonalWorkspace(db, workspaceId);
  if (!workspace) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Không tìm thấy Personal Workspace.' };
  }

  const targetPlanId = typeof payload.targetPlanId === 'string' && payload.targetPlanId.trim()
    ? payload.targetPlanId.trim()
    : null;
  const existingPlan = targetPlanId
    ? workspace.data.menuPlans.find((m) => m.id === targetPlanId)
    : workspace.data.menuPlans.find((m) => m.sourceTemplateId === tp.id || m.id === tp.id);

  const templateFoodMap = new Map((template.foodItems || []).map((f) => [f.id, f]));
  const existingFoodIds = new Set(workspace.data.foodItems.map((f) => f.id));
  const foodByTemplateKey = new Map();
  for (const f of workspace.data.foodItems) {
    if (f.sourceTemplateId) foodByTemplateKey.set(f.sourceTemplateId, f.id);
    if (!foodByTemplateKey.has(f.id)) foodByTemplateKey.set(f.id, f.id);
  }
  const validStoreIds = new Set(workspace.data.stores.map((s) => s.id));
  const fallbackStoreId = workspace.data.stores[0]?.id || 'kfm';

  let nextFoodSort = workspace.data.foodItems.length;
  const foodRows = [];
  const autoImportedDependencyFoodIds = [];
  for (const depFoodId of collectMenuPlanDependencies(tp)) {
    if (foodByTemplateKey.has(depFoodId)) continue;
    const tf = templateFoodMap.get(depFoodId);
    if (!tf) continue;
    const newId = existingFoodIds.has(tf.id) ? generateId('food') : tf.id;
    existingFoodIds.add(newId);
    foodByTemplateKey.set(tf.id, newId);
    nextFoodSort += 1;
    const storeId = resolveStoreIdForTemplateFood(tf, validStoreIds, fallbackStoreId);
    foodRows.push(makeFoodInsertRow(workspaceId, newId, tf, storeId, nextFoodSort));
    autoImportedDependencyFoodIds.push(newId);
  }

  const restoredPlanId = existingPlan ? existingPlan.id : (workspace.data.menuPlans.some((m) => m.id === tp.id) ? generateId('plan') : tp.id);
  const daysMeta = (tp.mealPlan || []).map((d) => ({
    id: d.id,
    short: d.short || d.id,
    label: d.label || d.id,
    tag: d.tag || ''
  }));
  const { mealRows, entryRows, prepRows } = buildPlanContentRows(
    workspaceId,
    restoredPlanId,
    tp,
    (tplFoodId) => foodByTemplateKey.get(tplFoodId) || null
  );

  const defaultPlanId = workspace.data.menuPlans[0]?.id || null;
  const nextState = { ...workspace.state };
  if (existingPlan && nextState.checkedPrep && typeof nextState.checkedPrep === 'object') {
    const nextCheckedPrep = {};
    if (restoredPlanId === defaultPlanId) {
      const otherPrefixes = workspace.data.menuPlans
        .filter((m) => m.id !== restoredPlanId)
        .map((m) => `${m.id}__`);
      for (const [k, v] of Object.entries(nextState.checkedPrep)) {
        if (v && otherPrefixes.some((pfx) => k.startsWith(pfx))) {
          nextCheckedPrep[k] = true;
        }
      }
    } else {
      const pfx = `${restoredPlanId}__`;
      for (const [k, v] of Object.entries(nextState.checkedPrep)) {
        if (v && !k.startsWith(pfx)) nextCheckedPrep[k] = true;
      }
    }
    nextState.checkedPrep = nextCheckedPrep;
  }
  if (nextState.lastScaleUndo && nextState.lastScaleUndo.menuPlanId === restoredPlanId) {
    nextState.lastScaleUndo = null;
  }

  const now = new Date().toISOString();
  const statements = [
    ...chunkedInsertStatements(db, 'workspace_food_items', FOOD_INSERT_COLUMNS, foodRows)
  ];

  if (existingPlan) {
    statements.push(
      db.prepare('DELETE FROM workspace_meals WHERE workspace_id = ? AND menu_plan_id = ?').bind(workspaceId, restoredPlanId),
      db.prepare('DELETE FROM workspace_prep_steps WHERE workspace_id = ? AND menu_plan_id = ?').bind(workspaceId, restoredPlanId),
      db
        .prepare(
          `UPDATE workspace_menu_plans
           SET source_template_id = ?, name = ?, full_name = ?, subtitle = ?, tone = ?, hero_img = ?, highlights_json = ?, days_meta_json = ?
           WHERE workspace_id = ? AND id = ?`
        )
        .bind(
          tp.id,
          tp.name,
          tp.fullName || tp.name,
          tp.subtitle || '',
          tp.tone || 'emerald',
          tp.heroImg || '',
          JSON.stringify(tp.highlights || []),
          JSON.stringify(daysMeta),
          workspaceId,
          restoredPlanId
        )
    );
  } else {
    statements.push(
      db
        .prepare(
          `INSERT INTO workspace_menu_plans (
             workspace_id, id, source_template_id, name, full_name, subtitle,
             tone, hero_img, highlights_json, days_meta_json, sort_order
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          workspaceId,
          restoredPlanId,
          tp.id,
          tp.name,
          tp.fullName || tp.name,
          tp.subtitle || '',
          tp.tone || 'emerald',
          tp.heroImg || '',
          JSON.stringify(tp.highlights || []),
          JSON.stringify(daysMeta),
          workspace.data.menuPlans.length + 1
        )
    );
  }

  statements.push(
    ...chunkedInsertStatements(
      db,
      'workspace_meals',
      ['workspace_id', 'id', 'menu_plan_id', 'day_id', 'meal_type', 'title', 'method', 'img_key', 'sort_order'],
      mealRows
    ),
    ...chunkedInsertStatements(
      db,
      'workspace_meal_entries',
      ['workspace_id', 'id', 'meal_id', 'food_id', 'qty', 'display_name', 'sort_order'],
      entryRows
    ),
    ...chunkedInsertStatements(
      db,
      'workspace_prep_steps',
      ['workspace_id', 'id', 'menu_plan_id', 'time_window', 'title', 'bullets_json', 'tip', 'sort_order'],
      prepRows
    ),
    db
      .prepare('UPDATE workspaces SET state_json = ?, updated_at = ? WHERE id = ?')
      .bind(JSON.stringify(nextState), now, workspaceId)
  );

  await db.batch(statements);
  const updatedWorkspace = await loadPersonalWorkspace(db, workspaceId);
  return {
    ok: true,
    restoredMenuPlanId: restoredPlanId,
    autoImportedDependencyFoodIds,
    workspace: updatedWorkspace
  };
}

export async function resetWorkspaceToTemplate(db, workspaceId, payload = {}, template = SYSTEM_TEMPLATE) {
  const confirmText = typeof payload.confirmText === 'string' ? payload.confirmText.trim().toUpperCase() : '';
  if (payload.confirm !== true || confirmText !== 'RESET') {
    return {
      ok: false,
      status: 400,
      code: 'CONFIRMATION_REQUIRED',
      error: 'Vui lòng xác nhận 2 bước và nhập RESET để đặt lại toàn bộ Personal Workspace.'
    };
  }

  const now = new Date().toISOString();
  const initialState = sanitizeWorkspaceState(DEFAULT_WORKSPACE_STATE, {
    menuIds: template.menuPlans.map((m) => m.id),
    tripIds: template.shoppingTrips.map((t) => t.id),
    storeIds: template.stores.map((s) => s.id),
    dayIds: template.days.map((d) => d.id)
  });

  const statements = [
    db.prepare('DELETE FROM workspace_adhoc_items WHERE workspace_id = ?').bind(workspaceId),
    db.prepare('DELETE FROM workspace_meal_entries WHERE workspace_id = ?').bind(workspaceId),
    db.prepare('DELETE FROM workspace_meals WHERE workspace_id = ?').bind(workspaceId),
    db.prepare('DELETE FROM workspace_prep_steps WHERE workspace_id = ?').bind(workspaceId),
    db.prepare('DELETE FROM workspace_menu_plans WHERE workspace_id = ?').bind(workspaceId),
    db.prepare('DELETE FROM workspace_food_items WHERE workspace_id = ?').bind(workspaceId),
    db.prepare('DELETE FROM workspace_timer_presets WHERE workspace_id = ?').bind(workspaceId),
    db.prepare('DELETE FROM workspace_shopping_trips WHERE workspace_id = ?').bind(workspaceId),
    db.prepare('DELETE FROM workspace_stores WHERE workspace_id = ?').bind(workspaceId),
    db
      .prepare('UPDATE workspaces SET template_version = ?, state_json = ?, updated_at = ? WHERE id = ?')
      .bind(template.version, JSON.stringify(initialState), now, workspaceId),
    ...buildWorkspaceSeedStatements(db, workspaceId, template)
  ];

  await db.batch(statements);
  const workspace = await loadPersonalWorkspace(db, workspaceId);
  return {
    ok: true,
    reset: true,
    templateVersion: workspace.templateVersion,
    workspace
  };
}
