import {
  createSession,
  deleteSession,
  getAuthenticatedUser,
  isValidEmail,
  makeClearSessionCookieHeader,
  makeSetSessionCookieHeader,
  normalizeEmail,
  resolveDisplayName
} from './auth.mjs';
import { generateId, hashPassword, verifyPassword } from './crypto.mjs';
import { errorResponse, jsonResponse, parseJsonBody, verifySameOrigin } from './http.mjs';
import { NUTRITION_GUIDE, SYSTEM_TEMPLATE } from './template.mjs';
import {
  ensurePersonalWorkspaceForUser,
  findWorkspaceRowByUserId,
  forkPersonalWorkspace,
  loadPersonalWorkspace,
  savePersonalWorkspaceState
} from './workspace.mjs';
import {
  createWorkspaceFood,
  deleteWorkspaceFood,
  getWorkspaceFoodReferences,
  listWorkspaceFoods,
  updateWorkspaceFood
} from './foods.mjs';
import {
  createWorkspaceAdhocItem,
  deleteWorkspaceAdhocItem,
  listWorkspaceAdhocItems,
  updateWorkspaceAdhocItem
} from './adhoc.mjs';
import {
  createWorkspacePrepStep,
  createWorkspaceTimerPreset,
  deleteWorkspacePrepStep,
  deleteWorkspaceTimerPreset,
  listWorkspacePrepSteps,
  listWorkspaceTimerPresets,
  reorderWorkspacePrepSteps,
  reorderWorkspaceTimerPresets,
  updateWorkspacePrepStep,
  updateWorkspaceTimerPreset
} from './prep.mjs';
import {
  getWorkspaceTemplateDiff,
  importFromSystemTemplate,
  resetWorkspaceToTemplate,
  restoreTemplateMenuPlan
} from './template-sync.mjs';
import {
  createWorkspaceStore,
  deleteWorkspaceShoppingTrip,
  deleteWorkspaceStore,
  getWorkspaceStoreReferences,
  listWorkspaceShoppingTrips,
  listWorkspaceStores,
  reorderWorkspaceStores,
  replaceWorkspaceShoppingTrips,
  updateWorkspaceShoppingTrip,
  updateWorkspaceStore
} from './stores.mjs';
import {
  createWorkspaceMeal,
  createWorkspaceMealEntry,
  createWorkspaceMenuPlan,
  deleteWorkspaceMeal,
  deleteWorkspaceMealEntry,
  deleteWorkspaceMenuPlan,
  duplicateWorkspaceMenuPlan,
  listWorkspaceMenuPlans,
  reorderWorkspaceDayMeals,
  scaleWorkspaceMenuPlan,
  swapWorkspaceMeals,
  undoWorkspaceMenuPlanScale,
  updateWorkspaceMeal,
  updateWorkspaceMealEntry,
  updateWorkspaceMenuPlan
} from './menus.mjs';

function formatPublicUser(user) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName
  };
}

function hasSpoofedOwnership(payload, ownedWorkspaceId, userId) {
  if (payload.workspaceId !== undefined && payload.workspaceId !== ownedWorkspaceId) {
    return true;
  }
  if (payload.userId !== undefined && payload.userId !== userId) {
    return true;
  }
  return false;
}

async function handleWorkspaceStateWrite(db, user, request, method, explicitWorkspaceId = null) {
  let wsRow = await findWorkspaceRowByUserId(db, user.id);
  if (!wsRow) {
    if (explicitWorkspaceId) {
      return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền chỉnh sửa Personal Workspace này.');
    }
    await forkPersonalWorkspace(db, user.id, SYSTEM_TEMPLATE);
    wsRow = await findWorkspaceRowByUserId(db, user.id);
  }
  if (explicitWorkspaceId && wsRow.id !== explicitWorkspaceId) {
    return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền chỉnh sửa Personal Workspace này.');
  }

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);

  if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
    return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
  }

  const payloadState = parsed.data.state && typeof parsed.data.state === 'object' ? parsed.data.state : parsed.data;
  const updated = await savePersonalWorkspaceState(db, wsRow.id, payloadState, { merge: method === 'PATCH' });
  return jsonResponse({ workspace: updated });
}

export async function handleApiRequest(request, env) {
  const db = env?.DB;
  if (!db) {
    return errorResponse(500, 'DB_MISSING', 'Chưa cấu hình kết nối Cloudflare D1.');
  }
  const activeTemplate = env?.SYSTEM_TEMPLATE || SYSTEM_TEMPLATE;

  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  if (!verifySameOrigin(request)) {
    return errorResponse(403, 'CROSS_ORIGIN_BLOCKED', 'Yêu cầu khác nguồn bị từ chối.');
  }

  try {
    // Public System Template & shared read-only Nutrition Guide
    if (pathname === '/api/template' && method === 'GET') {
      return jsonResponse({
        templateVersion: activeTemplate.version,
        template: activeTemplate,
        nutritionGuide: NUTRITION_GUIDE
      });
    }

    // Current session status
    if (pathname === '/api/auth/me' && method === 'GET') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) {
        return jsonResponse({ authenticated: false, user: null });
      }
      return jsonResponse({ authenticated: true, user: formatPublicUser(user) });
    }

    // Register & automatically fork an independent Personal Workspace
    if (pathname === '/api/auth/register' && method === 'POST') {
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);

      const email = normalizeEmail(parsed.data.email);
      const password = typeof parsed.data.password === 'string' ? parsed.data.password : '';
      const displayName = resolveDisplayName(parsed.data.displayName, email);

      if (!isValidEmail(email)) {
        return errorResponse(400, 'INVALID_EMAIL', 'Địa chỉ email không hợp lệ.');
      }
      if (password.length < 8) {
        return errorResponse(400, 'WEAK_PASSWORD', 'Mật khẩu cần tối thiểu 8 ký tự.');
      }

      const existing = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
      if (existing) {
        return errorResponse(409, 'EMAIL_EXISTS', 'Email này đã được đăng ký. Vui lòng đăng nhập.');
      }

      const userId = generateId('usr');
      const passwordHash = await hashPassword(password);
      const createdAt = new Date().toISOString();

      try {
        await db
          .prepare('INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
          .bind(userId, email, displayName, passwordHash, createdAt)
          .run();
      } catch (err) {
        if (/UNIQUE/i.test(String(err?.message || ''))) {
          return errorResponse(409, 'EMAIL_EXISTS', 'Email này đã được đăng ký. Vui lòng đăng nhập.');
        }
        throw err;
      }

      const workspaceId = await forkPersonalWorkspace(db, userId, activeTemplate);
      const workspace = await loadPersonalWorkspace(db, workspaceId);
      const session = await createSession(db, userId);

      return jsonResponse(
        {
          user: { id: userId, email, displayName },
          workspace,
          isNewWorkspace: true
        },
        {
          status: 201,
          headers: { 'Set-Cookie': makeSetSessionCookieHeader(session.token, request) }
        }
      );
    }

    // Login & ensure Personal Workspace exists (forks on first login if missing)
    if (pathname === '/api/auth/login' && method === 'POST') {
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);

      const email = normalizeEmail(parsed.data.email);
      const password = typeof parsed.data.password === 'string' ? parsed.data.password : '';

      if (!isValidEmail(email) || !password) {
        return errorResponse(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu chưa đúng.');
      }

      const userRow = await db
        .prepare('SELECT id, email, display_name, password_hash FROM users WHERE email = ?')
        .bind(email)
        .first();

      if (!userRow || !(await verifyPassword(password, userRow.password_hash))) {
        return errorResponse(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu chưa đúng.');
      }

      const { workspace, isNewWorkspace } = await ensurePersonalWorkspaceForUser(db, userRow.id);
      const session = await createSession(db, userRow.id);

      return jsonResponse(
        {
          user: { id: userRow.id, email: userRow.email, displayName: userRow.display_name },
          workspace,
          isNewWorkspace
        },
        {
          status: 200,
          headers: { 'Set-Cookie': makeSetSessionCookieHeader(session.token, request) }
        }
      );
    }

    // Logout & invalidate session
    if (pathname === '/api/auth/logout' && method === 'POST') {
      await deleteSession(db, request);
      return jsonResponse(
        { ok: true },
        {
          status: 200,
          headers: { 'Set-Cookie': makeClearSessionCookieHeader(request) }
        }
      );
    }

    // Authenticated Personal Workspace endpoints
    if (pathname === '/api/workspace' && method === 'GET') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để truy cập Personal Workspace.');

      const { workspace, isNewWorkspace } = await ensurePersonalWorkspaceForUser(db, user.id);
      return jsonResponse({ workspace, isNewWorkspace });
    }

    if (pathname === '/api/workspace/state' && (method === 'PUT' || method === 'PATCH')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để lưu thay đổi.');
      return handleWorkspaceStateWrite(db, user, request, method);
    }

    // Selective System Template import, single-plan restore & full workspace reset
    if (pathname === '/api/workspace/template-diff' && method === 'GET') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để kiểm tra cập nhật mẫu.');
      let wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) {
        await forkPersonalWorkspace(db, user.id, activeTemplate);
        wsRow = await findWorkspaceRowByUserId(db, user.id);
      }
      const diff = await getWorkspaceTemplateDiff(db, wsRow.id, activeTemplate);
      return jsonResponse(diff);
    }

    if (pathname === '/api/workspace/template/import' && method === 'POST') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để nhập dữ liệu mẫu.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }
      const result = await importFromSystemTemplate(db, wsRow.id, parsed.data, activeTemplate);
      if (!result.ok) return errorResponse(result.status, result.code, result.error);
      return jsonResponse(result);
    }

    if (pathname === '/api/workspace/template/restore-menu-plan' && method === 'POST') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để khôi phục bộ thực đơn.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }
      const result = await restoreTemplateMenuPlan(db, wsRow.id, parsed.data, activeTemplate);
      if (!result.ok) return errorResponse(result.status, result.code, result.error);
      return jsonResponse(result);
    }

    if (pathname === '/api/workspace/reset' && method === 'POST') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để đặt lại Personal Workspace.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }
      const result = await resetWorkspaceToTemplate(db, wsRow.id, parsed.data, activeTemplate);
      if (!result.ok) return errorResponse(result.status, result.code, result.error);
      return jsonResponse(result);
    }

    // Ad-hoc Shopping Items CRUD (scoped strictly to authenticated user's Personal Workspace)
    if (pathname === '/api/workspace/adhoc-items' && (method === 'GET' || method === 'POST')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để quản lý món mua thêm.');
      let wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) {
        await forkPersonalWorkspace(db, user.id, SYSTEM_TEMPLATE);
        wsRow = await findWorkspaceRowByUserId(db, user.id);
      }

      if (method === 'GET') {
        const adhocItems = await listWorkspaceAdhocItems(db, wsRow.id);
        return jsonResponse({ adhocItems });
      }

      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }

      const result = await createWorkspaceAdhocItem(db, wsRow.id, parsed.data);
      if (!result.ok) {
        return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      }
      return jsonResponse({ adhocItem: result.adhocItem, workspace: result.workspace }, { status: 201 });
    }

    const adhocItemMatch = pathname.match(/^\/api\/workspace\/adhoc-items\/([^/]+)$/);
    if (adhocItemMatch && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để chỉnh sửa món mua thêm.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');

      const adhocId = decodeURIComponent(adhocItemMatch[1]);

      if (method === 'DELETE') {
        const result = await deleteWorkspaceAdhocItem(db, wsRow.id, adhocId);
        if (!result.ok) {
          return errorResponse(result.status, result.code, result.error);
        }
        return jsonResponse({ deletedId: result.deletedId, workspace: result.workspace });
      }

      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }

      const result = await updateWorkspaceAdhocItem(db, wsRow.id, adhocId, parsed.data, { partial: method === 'PATCH' });
      if (!result.ok) {
        return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      }
      return jsonResponse({ adhocItem: result.adhocItem, workspace: result.workspace });
    }

    // Food Items CRUD (scoped strictly to authenticated user's Personal Workspace)
    if (pathname === '/api/workspace/foods' && (method === 'GET' || method === 'POST')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để quản lý Kho thực phẩm.');
      let wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) {
        await forkPersonalWorkspace(db, user.id, SYSTEM_TEMPLATE);
        wsRow = await findWorkspaceRowByUserId(db, user.id);
      }

      if (method === 'GET') {
        const foods = await listWorkspaceFoods(db, wsRow.id);
        return jsonResponse({ foods });
      }

      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }

      const result = await createWorkspaceFood(db, wsRow.id, parsed.data);
      if (!result.ok) {
        return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      }
      return jsonResponse({ food: result.food, workspace: result.workspace }, { status: 201 });
    }

    const foodRefsMatch = pathname.match(/^\/api\/workspace\/foods\/([^/]+)\/references$/);
    if (foodRefsMatch && method === 'GET') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để xem tham chiếu thực phẩm.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');

      const foodId = decodeURIComponent(foodRefsMatch[1]);
      const exists = await db
        .prepare('SELECT id FROM workspace_food_items WHERE workspace_id = ? AND id = ?')
        .bind(wsRow.id, foodId)
        .first();
      if (!exists) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy thực phẩm trong Personal Workspace.');

      const refs = await getWorkspaceFoodReferences(db, wsRow.id, foodId);
      return jsonResponse(refs);
    }

    const foodItemMatch = pathname.match(/^\/api\/workspace\/foods\/([^/]+)$/);
    if (foodItemMatch && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để chỉnh sửa Kho thực phẩm.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');

      const foodId = decodeURIComponent(foodItemMatch[1]);

      if (method === 'DELETE') {
        let replaceWithFoodId = url.searchParams.get('replaceWith') || null;
        if (!replaceWithFoodId) {
          const parsed = await parseJsonBody(request);
          if (parsed.ok) {
            if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
              return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
            }
            if (typeof parsed.data.replaceWithFoodId === 'string' && parsed.data.replaceWithFoodId.trim()) {
              replaceWithFoodId = parsed.data.replaceWithFoodId.trim();
            }
          }
        }
        const result = await deleteWorkspaceFood(db, wsRow.id, foodId, { replaceWithFoodId });
        if (!result.ok) {
          return errorResponse(result.status, result.code, result.error, {
            totalEntries: result.totalEntries,
            references: result.references
          });
        }
        return jsonResponse({
          deletedId: result.deletedId,
          replacedWithFoodId: result.replacedWithFoodId,
          workspace: result.workspace
        });
      }

      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }

      const result = await updateWorkspaceFood(db, wsRow.id, foodId, parsed.data, { partial: method === 'PATCH' });
      if (!result.ok) {
        return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      }
      return jsonResponse({ food: result.food, workspace: result.workspace });
    }

    // Stores CRUD (scoped strictly to authenticated user's Personal Workspace)
    if (pathname === '/api/workspace/stores' && (method === 'GET' || method === 'POST')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để quản lý cửa hàng.');
      let wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) {
        await forkPersonalWorkspace(db, user.id, SYSTEM_TEMPLATE);
        wsRow = await findWorkspaceRowByUserId(db, user.id);
      }

      if (method === 'GET') {
        const stores = await listWorkspaceStores(db, wsRow.id);
        return jsonResponse({ stores });
      }

      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }

      const result = await createWorkspaceStore(db, wsRow.id, parsed.data);
      if (!result.ok) {
        return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      }
      return jsonResponse({ store: result.store, workspace: result.workspace }, { status: 201 });
    }

    // Must match /reorder before /:id
    if (pathname === '/api/workspace/stores/reorder' && method === 'PUT') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để sắp xếp cửa hàng.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');

      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }

      const result = await reorderWorkspaceStores(db, wsRow.id, parsed.data.storeIds);
      if (!result.ok) {
        return errorResponse(result.status, result.code, result.error);
      }
      return jsonResponse({ stores: result.stores, workspace: result.workspace });
    }

    const storeRefsMatch = pathname.match(/^\/api\/workspace\/stores\/([^/]+)\/references$/);
    if (storeRefsMatch && method === 'GET') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để xem tham chiếu cửa hàng.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');

      const storeId = decodeURIComponent(storeRefsMatch[1]);
      const exists = await db
        .prepare('SELECT id FROM workspace_stores WHERE workspace_id = ? AND id = ?')
        .bind(wsRow.id, storeId)
        .first();
      if (!exists) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy cửa hàng trong Personal Workspace.');

      const refs = await getWorkspaceStoreReferences(db, wsRow.id, storeId);
      return jsonResponse(refs);
    }

    const storeItemMatch = pathname.match(/^\/api\/workspace\/stores\/([^/]+)$/);
    if (storeItemMatch && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để chỉnh sửa cửa hàng.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');

      const storeId = decodeURIComponent(storeItemMatch[1]);

      if (method === 'DELETE') {
        let replaceWithStoreId = url.searchParams.get('replaceWith') || null;
        const parsed = await parseJsonBody(request);
        if (parsed.ok) {
          if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
            return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
          }
          if (!replaceWithStoreId && typeof parsed.data.replaceWithStoreId === 'string' && parsed.data.replaceWithStoreId.trim()) {
            replaceWithStoreId = parsed.data.replaceWithStoreId.trim();
          }
        }
        const result = await deleteWorkspaceStore(db, wsRow.id, storeId, { replaceWithStoreId });
        if (!result.ok) {
          return errorResponse(result.status, result.code, result.error, {
            foodCount: result.foodCount,
            adhocCount: result.adhocCount,
            totalReferences: result.totalReferences,
            foods: result.foods,
            adhocItems: result.adhocItems
          });
        }
        return jsonResponse({
          deletedId: result.deletedId,
          replacedWithStoreId: result.replacedWithStoreId,
          workspace: result.workspace
        });
      }

      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }

      const result = await updateWorkspaceStore(db, wsRow.id, storeId, parsed.data, { partial: method === 'PATCH' });
      if (!result.ok) {
        return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      }
      return jsonResponse({ store: result.store, workspace: result.workspace });
    }

    // Shopping Trips schedule CRUD
    if (pathname === '/api/workspace/shopping-trips' && (method === 'GET' || method === 'PUT')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để quản lý lịch đi chợ.');
      let wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) {
        await forkPersonalWorkspace(db, user.id, SYSTEM_TEMPLATE);
        wsRow = await findWorkspaceRowByUserId(db, user.id);
      }

      if (method === 'GET') {
        const shoppingTrips = await listWorkspaceShoppingTrips(db, wsRow.id);
        return jsonResponse({ shoppingTrips });
      }

      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }

      const result = await replaceWorkspaceShoppingTrips(db, wsRow.id, parsed.data.trips);
      if (!result.ok) {
        return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      }
      return jsonResponse({ shoppingTrips: result.shoppingTrips, workspace: result.workspace });
    }

    const tripItemMatch = pathname.match(/^\/api\/workspace\/shopping-trips\/([^/]+)$/);
    if (tripItemMatch && (method === 'PATCH' || method === 'DELETE')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để chỉnh sửa lịch đi chợ.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');

      const tripId = decodeURIComponent(tripItemMatch[1]);

      if (method === 'DELETE') {
        let mergeIntoTripId = url.searchParams.get('mergeInto') || null;
        const parsed = await parseJsonBody(request);
        if (parsed.ok) {
          if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
            return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
          }
          if (!mergeIntoTripId && typeof parsed.data.mergeIntoTripId === 'string' && parsed.data.mergeIntoTripId.trim()) {
            mergeIntoTripId = parsed.data.mergeIntoTripId.trim();
          }
        }
        const result = await deleteWorkspaceShoppingTrip(db, wsRow.id, tripId, { mergeIntoTripId });
        if (!result.ok) {
          return errorResponse(result.status, result.code, result.error);
        }
        return jsonResponse({ shoppingTrips: result.shoppingTrips, workspace: result.workspace });
      }

      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }

      const result = await updateWorkspaceShoppingTrip(db, wsRow.id, tripId, parsed.data);
      if (!result.ok) {
        return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      }
      return jsonResponse({ trip: result.trip, workspace: result.workspace });
    }

    // Menu Plans, Meals, Meal Entries & Explicit Macro Scaling CRUD
    if (pathname === '/api/workspace/menu-plans' && (method === 'GET' || method === 'POST')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để quản lý thực đơn.');
      let wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) {
        await forkPersonalWorkspace(db, user.id, SYSTEM_TEMPLATE);
        wsRow = await findWorkspaceRowByUserId(db, user.id);
      }

      if (method === 'GET') {
        const menuPlans = await listWorkspaceMenuPlans(db, wsRow.id);
        return jsonResponse({ menuPlans });
      }

      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }

      const result = await createWorkspaceMenuPlan(db, wsRow.id, parsed.data);
      if (!result.ok) {
        return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      }
      return jsonResponse({ menuPlan: result.menuPlan, workspace: result.workspace }, { status: 201 });
    }

    const planDupMatch = pathname.match(/^\/api\/workspace\/menu-plans\/([^/]+)\/duplicate$/);
    if (planDupMatch && method === 'POST') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để nhân bản thực đơn.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }
      const result = await duplicateWorkspaceMenuPlan(db, wsRow.id, decodeURIComponent(planDupMatch[1]), parsed.data);
      if (!result.ok) return errorResponse(result.status, result.code, result.error);
      return jsonResponse({ menuPlan: result.menuPlan, workspace: result.workspace }, { status: 201 });
    }

    const planScaleUndoMatch = pathname.match(/^\/api\/workspace\/menu-plans\/([^/]+)\/scale\/undo$/);
    if (planScaleUndoMatch && method === 'POST') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để hoàn tác cân chỉnh.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const result = await undoWorkspaceMenuPlanScale(db, wsRow.id, decodeURIComponent(planScaleUndoMatch[1]));
      if (!result.ok) return errorResponse(result.status, result.code, result.error);
      return jsonResponse({ restoredCount: result.restoredCount, workspace: result.workspace });
    }

    const planScaleMatch = pathname.match(/^\/api\/workspace\/menu-plans\/([^/]+)\/scale$/);
    if (planScaleMatch && method === 'POST') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để cân chỉnh thực đơn.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }
      const result = await scaleWorkspaceMenuPlan(db, wsRow.id, decodeURIComponent(planScaleMatch[1]), parsed.data);
      if (!result.ok) return errorResponse(result.status, result.code, result.error);
      return jsonResponse({
        changedCount: result.changedCount,
        actualAvg: result.actualAvg,
        isConstrained: result.isConstrained,
        canUndo: result.canUndo,
        workspace: result.workspace
      });
    }

    const dayMealsReorderMatch = pathname.match(/^\/api\/workspace\/menu-plans\/([^/]+)\/days\/([^/]+)\/meals\/reorder$/);
    if (dayMealsReorderMatch && method === 'PUT') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để sắp xếp bữa ăn.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }
      const result = await reorderWorkspaceDayMeals(
        db,
        wsRow.id,
        decodeURIComponent(dayMealsReorderMatch[1]),
        decodeURIComponent(dayMealsReorderMatch[2]),
        parsed.data.mealIds
      );
      if (!result.ok) return errorResponse(result.status, result.code, result.error);
      return jsonResponse({ workspace: result.workspace });
    }

    const mealSwapMatch = pathname.match(/^\/api\/workspace\/menu-plans\/([^/]+)\/meals\/swap$/);
    if (mealSwapMatch && method === 'POST') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để hoán đổi bữa ăn.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }
      const result = await swapWorkspaceMeals(
        db,
        wsRow.id,
        decodeURIComponent(mealSwapMatch[1]),
        parsed.data.mealIdA,
        parsed.data.mealIdB
      );
      if (!result.ok) return errorResponse(result.status, result.code, result.error);
      return jsonResponse({ workspace: result.workspace });
    }

    const mealEntriesMatch = pathname.match(/^\/api\/workspace\/menu-plans\/([^/]+)\/meals\/([^/]+)\/entries$/);
    if (mealEntriesMatch && method === 'POST') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để thêm nguyên liệu vào bữa ăn.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }
      const result = await createWorkspaceMealEntry(
        db,
        wsRow.id,
        decodeURIComponent(mealEntriesMatch[1]),
        decodeURIComponent(mealEntriesMatch[2]),
        parsed.data
      );
      if (!result.ok) return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      return jsonResponse({ entry: result.entry, workspace: result.workspace }, { status: 201 });
    }

    const mealEntryItemMatch = pathname.match(/^\/api\/workspace\/menu-plans\/([^/]+)\/meals\/([^/]+)\/entries\/([^/]+)$/);
    if (mealEntryItemMatch && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để chỉnh sửa nguyên liệu.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const planId = decodeURIComponent(mealEntryItemMatch[1]);
      const mealId = decodeURIComponent(mealEntryItemMatch[2]);
      const entryId = decodeURIComponent(mealEntryItemMatch[3]);
      if (method === 'DELETE') {
        const result = await deleteWorkspaceMealEntry(db, wsRow.id, planId, mealId, entryId);
        if (!result.ok) return errorResponse(result.status, result.code, result.error);
        return jsonResponse({ deletedId: result.deletedId, workspace: result.workspace });
      }
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }
      const result = await updateWorkspaceMealEntry(db, wsRow.id, planId, mealId, entryId, parsed.data, { partial: method === 'PATCH' });
      if (!result.ok) return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      return jsonResponse({ entry: result.entry, workspace: result.workspace });
    }

    const mealsCreateMatch = pathname.match(/^\/api\/workspace\/menu-plans\/([^/]+)\/meals$/);
    if (mealsCreateMatch && method === 'POST') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để thêm bữa ăn.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }
      const result = await createWorkspaceMeal(db, wsRow.id, decodeURIComponent(mealsCreateMatch[1]), parsed.data);
      if (!result.ok) return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      return jsonResponse({ meal: result.meal, workspace: result.workspace }, { status: 201 });
    }

    const mealItemMatch = pathname.match(/^\/api\/workspace\/menu-plans\/([^/]+)\/meals\/([^/]+)$/);
    if (mealItemMatch && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để chỉnh sửa bữa ăn.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const planId = decodeURIComponent(mealItemMatch[1]);
      const mealId = decodeURIComponent(mealItemMatch[2]);
      if (method === 'DELETE') {
        const result = await deleteWorkspaceMeal(db, wsRow.id, planId, mealId);
        if (!result.ok) return errorResponse(result.status, result.code, result.error);
        return jsonResponse({ deletedId: result.deletedId, workspace: result.workspace });
      }
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }
      const result = await updateWorkspaceMeal(db, wsRow.id, planId, mealId, parsed.data, { partial: method === 'PATCH' });
      if (!result.ok) return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      return jsonResponse({ meal: result.meal, workspace: result.workspace });
    }

    // Kitchen Timer Presets CRUD (shared across Personal Workspace)
    if (pathname === '/api/workspace/timer-presets' && (method === 'GET' || method === 'POST')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để quản lý mốc đồng hồ.');
      let wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) {
        await forkPersonalWorkspace(db, user.id, SYSTEM_TEMPLATE);
        wsRow = await findWorkspaceRowByUserId(db, user.id);
      }

      if (method === 'GET') {
        const timerPresets = await listWorkspaceTimerPresets(db, wsRow.id);
        return jsonResponse({ timerPresets });
      }

      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }

      const result = await createWorkspaceTimerPreset(db, wsRow.id, parsed.data);
      if (!result.ok) {
        return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      }
      return jsonResponse({ timerPreset: result.timerPreset, workspace: result.workspace }, { status: 201 });
    }

    if (pathname === '/api/workspace/timer-presets/reorder' && method === 'PUT') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để sắp xếp mốc đồng hồ.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');

      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }

      const result = await reorderWorkspaceTimerPresets(db, wsRow.id, parsed.data.presetIds);
      if (!result.ok) return errorResponse(result.status, result.code, result.error);
      return jsonResponse({ timerPresets: result.timerPresets, workspace: result.workspace });
    }

    const timerPresetMatch = pathname.match(/^\/api\/workspace\/timer-presets\/([^/]+)$/);
    if (timerPresetMatch && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để chỉnh sửa mốc đồng hồ.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');

      const presetId = decodeURIComponent(timerPresetMatch[1]);
      if (method === 'DELETE') {
        const result = await deleteWorkspaceTimerPreset(db, wsRow.id, presetId);
        if (!result.ok) return errorResponse(result.status, result.code, result.error);
        return jsonResponse({ deletedId: result.deletedId, workspace: result.workspace });
      }

      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }

      const result = await updateWorkspaceTimerPreset(db, wsRow.id, presetId, parsed.data, { partial: method === 'PATCH' });
      if (!result.ok) {
        return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      }
      return jsonResponse({ timerPreset: result.timerPreset, workspace: result.workspace });
    }

    // Prep Steps CRUD (scoped to Menu Plan) — must match before /menu-plans/:planId
    const prepReorderMatch = pathname.match(/^\/api\/workspace\/menu-plans\/([^/]+)\/prep-steps\/reorder$/);
    if (prepReorderMatch && method === 'PUT') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để sắp xếp bước sơ chế.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }
      const result = await reorderWorkspacePrepSteps(db, wsRow.id, decodeURIComponent(prepReorderMatch[1]), parsed.data.stepIds);
      if (!result.ok) return errorResponse(result.status, result.code, result.error);
      return jsonResponse({ prepSteps: result.prepSteps, workspace: result.workspace });
    }

    const prepStepsMatch = pathname.match(/^\/api\/workspace\/menu-plans\/([^/]+)\/prep-steps$/);
    if (prepStepsMatch && (method === 'GET' || method === 'POST')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để quản lý bước sơ chế.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const planId = decodeURIComponent(prepStepsMatch[1]);
      if (method === 'GET') {
        const result = await listWorkspacePrepSteps(db, wsRow.id, planId);
        if (!result.ok) return errorResponse(result.status, result.code, result.error);
        return jsonResponse({ prepSteps: result.prepSteps });
      }
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }
      const result = await createWorkspacePrepStep(db, wsRow.id, planId, parsed.data);
      if (!result.ok) return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      return jsonResponse({ prepStep: result.prepStep, workspace: result.workspace }, { status: 201 });
    }

    const prepStepItemMatch = pathname.match(/^\/api\/workspace\/menu-plans\/([^/]+)\/prep-steps\/([^/]+)$/);
    if (prepStepItemMatch && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để chỉnh sửa bước sơ chế.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const planId = decodeURIComponent(prepStepItemMatch[1]);
      const stepId = decodeURIComponent(prepStepItemMatch[2]);
      if (method === 'DELETE') {
        const result = await deleteWorkspacePrepStep(db, wsRow.id, planId, stepId);
        if (!result.ok) return errorResponse(result.status, result.code, result.error);
        return jsonResponse({ deletedId: result.deletedId, workspace: result.workspace });
      }
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }
      const result = await updateWorkspacePrepStep(db, wsRow.id, planId, stepId, parsed.data, { partial: method === 'PATCH' });
      if (!result.ok) return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      return jsonResponse({ prepStep: result.prepStep, workspace: result.workspace });
    }

    const planItemMatch = pathname.match(/^\/api\/workspace\/menu-plans\/([^/]+)$/);
    if (planItemMatch && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để chỉnh sửa bộ thực đơn.');
      const wsRow = await findWorkspaceRowByUserId(db, user.id);
      if (!wsRow) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy Personal Workspace.');
      const planId = decodeURIComponent(planItemMatch[1]);
      if (method === 'DELETE') {
        const result = await deleteWorkspaceMenuPlan(db, wsRow.id, planId);
        if (!result.ok) return errorResponse(result.status, result.code, result.error);
        return jsonResponse({ deletedId: result.deletedId, workspace: result.workspace });
      }
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return errorResponse(parsed.status, parsed.code, parsed.error);
      if (hasSpoofedOwnership(parsed.data, wsRow.id, user.id)) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace của người dùng khác.');
      }
      const result = await updateWorkspaceMenuPlan(db, wsRow.id, planId, parsed.data, { partial: method === 'PATCH' });
      if (!result.ok) return errorResponse(result.status, result.code, result.error, { fieldErrors: result.fieldErrors });
      return jsonResponse({ menuPlan: result.menuPlan, workspace: result.workspace });
    }

    // Explicit workspace-ID routes enforce strict per-user ownership checks
    const wsMatch = pathname.match(/^\/api\/workspaces\/([^/]+)$/);
    if (wsMatch && method === 'GET') {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để truy cập Personal Workspace.');

      const targetId = decodeURIComponent(wsMatch[1]);
      const owned = await findWorkspaceRowByUserId(db, user.id);
      if (!owned || owned.id !== targetId) {
        return errorResponse(403, 'FORBIDDEN', 'Bạn không có quyền truy cập Personal Workspace này.');
      }

      const workspace = await loadPersonalWorkspace(db, owned.id);
      return jsonResponse({ workspace });
    }

    const wsStateMatch = pathname.match(/^\/api\/workspaces\/([^/]+)\/state$/);
    if (wsStateMatch && (method === 'PUT' || method === 'PATCH')) {
      const user = await getAuthenticatedUser(db, request);
      if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để lưu thay đổi.');
      return handleWorkspaceStateWrite(db, user, request, method, decodeURIComponent(wsStateMatch[1]));
    }

    return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy endpoint API.');
  } catch (err) {
    console.error('[api-error]', err);
    return errorResponse(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi máy chủ. Vui lòng thử lại.');
  }
}
