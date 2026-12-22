/* Editorial iOS Bento Mobile PWA — Thin UI Controller powered by MealFacade (src/domain.js)
 * Static baseline data lives in SYSTEM_TEMPLATE (src/data.js); persistence goes through WorkspaceRepository.
 */

/* ==========================================================================
   Safe DOM & Feedback Utilities
   ========================================================================== */
const TAB_INDEX = { shop: 0, menu: 1, prep: 2, guide: 3 };

function icon(name, cls = '') {
  return `<svg class="svg-icon ${cls}" aria-hidden="true"><use href="#ico-${name}"></use></svg>`;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderFoodThumb(img, alt, cls, width, height, loading = 'lazy') {
  if (img) {
    return `<img src="${escapeHtml(img)}" alt="${escapeHtml(alt)}" width="${width}" height="${height}" class="${cls}" loading="${loading}" />`;
  }
  return `<span class="${cls} food-thumb--icon" aria-hidden="true">${icon('package')}</span>`;
}

const MACRO_ROLE_LABELS = {
  protein: 'Đạm',
  carb: 'Carb',
  fat: 'Fat',
  dairy: 'Sữa',
  fixed: 'Cố định'
};

function reduceMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function haptic(ms = 12) {
  try { navigator.vibrate?.(ms); } catch (e) {}
}

let toastTimeout = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-visible');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => el.classList.remove('is-visible'), 2200);
}

function announceLive(msg) {
  const el = document.getElementById('live-status');
  if (el) el.textContent = msg;
}

/* ==========================================================================
   MealFacade, Cloud Session & Offline Cache Initialization
   ========================================================================== */
const isCloudApp = location.protocol.startsWith('http');
const cloudCache = createCloudCacheStorage();
const cachedCloudSession = isCloudApp ? cloudCache.load() : null;
const hasCachedWorkspace = Boolean(
  cachedCloudSession &&
  cachedCloudSession.user &&
  cachedCloudSession.workspace &&
  cachedCloudSession.workspace.data
);

const cloudState = {
  enabled: isCloudApp,
  user: hasCachedWorkspace ? cachedCloudSession.user : null,
  syncStatus: !isCloudApp
    ? 'local'
    : (navigator.onLine === false
      ? 'offline'
      : (hasCachedWorkspace ? 'checking' : 'guest')),
  lastError: '',
  updatedAt: hasCachedWorkspace ? (cachedCloudSession.workspace.updatedAt || null) : null,
  lastSyncedState: hasCachedWorkspace ? (cachedCloudSession.workspace.state || null) : null,
  syncInFlight: false,
  syncQueued: false,
  authMode: 'login',
  authPromptReason: '',
  authError: ''
};

const darkQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
const initialHashTab = (location.hash || '').replace('#', '');
const MealFacade = createMealFacade({
  template: hasCachedWorkspace ? cachedCloudSession.workspace.data : SYSTEM_TEMPLATE,
  nutritionGuide: NUTRITION_GUIDE,
  repository: isCloudApp ? createInMemoryWorkspaceRepository(hasCachedWorkspace ? cachedCloudSession.workspace.state : null) : createLocalStorageWorkspaceRepository(),
  mode: !isCloudApp ? 'local' : (hasCachedWorkspace ? 'authenticated' : 'guest'),
  meta: hasCachedWorkspace
    ? {
        id: cachedCloudSession.workspace.id,
        templateVersion: cachedCloudSession.workspace.templateVersion,
        updatedAt: cachedCloudSession.workspace.updatedAt
      }
    : null,
  initialTab: initialHashTab,
  isSystemDark: () => darkQuery?.matches ?? false
});

function isGuestMode() {
  return cloudState.enabled && MealFacade.getMode() === 'guest';
}

function isOfflineReadOnly() {
  return cloudState.enabled && MealFacade.getMode() === 'authenticated' && (navigator.onLine === false || cloudState.syncStatus === 'offline');
}

function persistCloudCache() {
  if (!cloudState.enabled || !cloudState.user || MealFacade.getMode() !== 'authenticated') return;
  const meta = MealFacade.getWorkspaceMeta();
  if (!meta) return;
  const currentState = MealFacade.exportPersistedState();
  cloudCache.save({
    user: cloudState.user,
    workspace: {
      id: meta.id,
      templateVersion: meta.templateVersion,
      updatedAt: cloudState.updatedAt || meta.updatedAt,
      state: currentState,
      data: cachedCloudSession?.workspace?.id === meta.id && !cloudState.activeWorkspaceData
        ? cachedCloudSession.workspace.data
        : cloudState.activeWorkspaceData
    }
  });
}

function syncAuthenticatedPreference(label) {
  if (!cloudState.enabled || MealFacade.getMode() !== 'authenticated') return;
  if (isOfflineReadOnly()) {
    showToast(`Đang ngoại tuyến — ${label} chỉ áp dụng tạm, chưa lưu lên đám mây.`);
    return;
  }
  queueCloudStateSync();
}

function hydrateAuthenticatedWorkspace(user, workspace, isNew = false) {
  cloudState.user = user;
  cloudState.activeWorkspaceData = workspace.data;
  cloudState.updatedAt = workspace.updatedAt || null;
  cloudState.lastError = '';
  const currentTab = MealFacade.getState().activeTab;
  const nextState = { ...(workspace.state || {}), activeTab: currentTab };
  MealFacade.hydrateWorkspace({
    template: workspace.data,
    state: nextState,
    meta: {
      id: workspace.id,
      templateVersion: workspace.templateVersion,
      updatedAt: workspace.updatedAt
    },
    mode: 'authenticated'
  });
  cloudState.lastSyncedState = MealFacade.exportPersistedState();
  cloudState.syncStatus = navigator.onLine === false ? 'offline' : 'synced';
  persistCloudCache();
  if (typeof reconcileTimerState === 'function') reconcileTimerState();
  if (typeof refreshTemplateDiffQuietly === 'function') refreshTemplateDiffQuietly();
  if (isNew) {
    showToast(`Đã tạo Personal Workspace riêng (mẫu v${workspace.templateVersion})`);
  }
}

function switchToGuestMode(reason = '') {
  const prevTab = MealFacade.getState().activeTab;
  const prevMenu = MealFacade.getState().activeMenuId;
  cloudState.user = null;
  cloudState.activeWorkspaceData = null;
  cloudState.updatedAt = null;
  cloudState.lastSyncedState = null;
  cloudState.lastError = '';
  cloudState.syncStatus = navigator.onLine === false ? 'offline' : 'guest';
  cloudCache.clear();
  MealFacade.hydrateWorkspace({
    template: SYSTEM_TEMPLATE,
    state: { activeTab: prevTab, activeMenuId: prevMenu },
    meta: null,
    mode: 'guest'
  });
  if (typeof templateSyncState !== 'undefined') {
    templateSyncState.diff = null;
    templateSyncState.dismissedNotice = false;
    templateSyncState.selectedFoodIds.clear();
    templateSyncState.selectedPlanIds.clear();
  }
  if (typeof reconcileTimerState === 'function') reconcileTimerState();
  if (reason) {
    openAuthSheet(reason, 'login');
  }
}

async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'same-origin'
  });
  let data = null;
  try {
    data = await res.json();
  } catch {}
  return { ok: res.ok, status: res.status, data };
}

async function queueCloudStateSync() {
  if (!cloudState.enabled || MealFacade.getMode() !== 'authenticated') return;
  if (navigator.onLine === false) {
    if (cloudState.lastSyncedState) {
      MealFacade.restoreState(cloudState.lastSyncedState);
    }
    cloudState.syncStatus = 'offline';
    render();
    showToast('Đang ngoại tuyến (chỉ đọc) — Không thể lưu thay đổi lúc này.');
    return;
  }

  if (cloudState.syncInFlight) {
    cloudState.syncQueued = true;
    return;
  }

  cloudState.syncInFlight = true;
  cloudState.syncStatus = 'syncing';
  cloudState.lastError = '';
  renderHeader();

  try {
    do {
      cloudState.syncQueued = false;
      const payload = MealFacade.exportPersistedState();
      const res = await apiRequest('/api/workspace/state', {
        method: 'PUT',
        body: JSON.stringify({ state: payload })
      });

      if (res.status === 401) {
        switchToGuestMode('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục lưu thay đổi.');
        render();
        return;
      }

      if (!res.ok || !res.data?.workspace) {
        throw new Error(res.data?.error || 'Không thể đồng bộ lên đám mây.');
      }

      const ws = res.data.workspace;
      cloudState.lastSyncedState = ws.state;
      cloudState.updatedAt = ws.updatedAt || cloudState.updatedAt;
      cloudState.syncStatus = 'synced';
      cloudState.lastError = '';
      persistCloudCache();
    } while (cloudState.syncQueued);
  } catch (err) {
    if (cloudState.lastSyncedState) {
      MealFacade.restoreState(cloudState.lastSyncedState);
    }
    cloudState.syncStatus = navigator.onLine === false ? 'offline' : 'error';
    cloudState.lastError = err?.message || 'Lỗi đồng bộ dữ liệu.';
    render();
    showToast(
      cloudState.syncStatus === 'offline'
        ? 'Mất kết nối — thay đổi chưa được lưu, đang hiển thị bản lưu gần nhất.'
        : 'Chưa lưu được lên đám mây. Đã hoàn tác về trạng thái đã đồng bộ.'
    );
    return;
  } finally {
    cloudState.syncInFlight = false;
    renderHeader();
  }
}

async function guardWrite(actionLabel, mutatorFn, opts = {}) {
  if (isGuestMode()) {
    if (opts.activeDialog?.open) {
      await closeTopLayer(opts.activeDialog);
    }
    openAuthSheet(`Đăng nhập để ${actionLabel} và lưu vào Personal Workspace của riêng bạn.`, 'login');
    return false;
  }
  if (isOfflineReadOnly()) {
    cloudState.syncStatus = 'offline';
    render();
    showToast('Đang ngoại tuyến (chỉ đọc) — Không thể lưu thay đổi lúc này.');
    return false;
  }
  const result = mutatorFn();
  if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
    queueCloudStateSync();
  }
  return result !== undefined ? result : true;
}

async function bootstrapCloudSession() {
  if (!cloudState.enabled) return;
  if (navigator.onLine === false) {
    cloudState.syncStatus = 'offline';
    render();
    return;
  }

  try {
    const me = await apiRequest('/api/auth/me');
    if (!me.ok) {
      throw new Error('auth check failed');
    }
    if (!me.data?.authenticated) {
      if (hasCachedWorkspace || MealFacade.getMode() === 'authenticated') {
        switchToGuestMode();
      } else {
        cloudState.syncStatus = 'guest';
      }
      render();
      return;
    }

    const wsRes = await apiRequest('/api/workspace');
    if (!wsRes.ok || !wsRes.data?.workspace) {
      throw new Error('workspace load failed');
    }
    hydrateAuthenticatedWorkspace(me.data.user, wsRes.data.workspace, false);
    render();
  } catch (err) {
    if (MealFacade.getMode() === 'authenticated') {
      cloudState.syncStatus = 'offline';
      cloudState.lastError = 'Chưa kết nối được máy chủ. Đang hiển thị bản lưu cục bộ.';
    } else {
      cloudState.syncStatus = navigator.onLine === false ? 'offline' : 'guest';
    }
    render();
  }
}

if (hasCachedWorkspace) {
  cloudState.activeWorkspaceData = cachedCloudSession.workspace.data;
}

function applyTheme() {
  const dark = MealFacade.isDark();
  document.documentElement.classList.toggle('dark', dark);
  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', dark ? '#0a0c0f' : '#f7f6f2');
}

if (darkQuery) {
  const onThemeChange = () => {
    if (MealFacade.getState().darkMode === null) applyTheme();
  };
  if (darkQuery.addEventListener) darkQuery.addEventListener('change', onThemeChange);
  else if (darkQuery.addListener) darkQuery.addListener(onThemeChange);
}

/* ==========================================================================
   Top-Layer <dialog> Bottom Sheets (Modern Web Guidance compliant)
   ========================================================================== */
let supportsDisplayTransition;
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  return window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay();
}

async function closeTopLayer(dialog) {
  if (!dialog || !dialog.open) return;
  dialog.style.translate = '';
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400))
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  dialog.close();
}

function wireBottomSheet(dialog) {
  if (!dialog) return;

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeTopLayer(dialog);
  });

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
    dialog.style.translate = '';
    dialog.removeAttribute('data-closing');
    const scroller = dialog.querySelector('.sheet-scroll');
    if (scroller) scroller.scrollTop = 0;
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e); });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e)) closeTopLayer(dialog);
    });
  }

  const grabber = dialog.querySelector('.sheet-grabber');
  if (!grabber) return;
  let startY = 0;
  let lastY = 0;
  let lastT = 0;
  let velocity = 0;
  let dragging = false;
  let activePointerId = null;

  grabber.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragging = true;
    activePointerId = e.pointerId;
    startY = lastY = e.clientY;
    lastT = performance.now();
    velocity = 0;
    dialog.style.transition = 'none';
    grabber.classList.add('is-pointer-dragging');
    grabber.setPointerCapture?.(e.pointerId);
  });

  grabber.addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== activePointerId) return;
    const now = performance.now();
    const dt = Math.max(1, now - lastT);
    velocity = (e.clientY - lastY) / dt;
    lastY = e.clientY;
    lastT = now;
    const dy = Math.max(0, e.clientY - startY);
    dialog.style.translate = `0 ${dy}px`;
  });

  const finishDrag = (e) => {
    if (!dragging || (e && e.pointerId !== activePointerId)) return;
    dragging = false;
    activePointerId = null;
    grabber.classList.remove('is-pointer-dragging');
    dialog.style.transition = '';
    const dy = Math.max(0, lastY - startY);
    if (dy > 85 || velocity > 0.55) {
      haptic(8);
      closeTopLayer(dialog);
    } else {
      dialog.style.translate = '';
    }
  };

  grabber.addEventListener('pointerup', finishDrag);
  grabber.addEventListener('pointercancel', finishDrag);
}

/* ==========================================================================
   Bottom Sheet 1: Meal Macro Breakdown & Interactive Meal Entries
   ========================================================================== */
const activeMealSheetCtx = { dayId: null, mealIdx: 0 };

function renderMealHeroMedia(imgKey, alt, isLcp = false, isSheet = false) {
  if (!imgKey) {
    return `<div class="meal-hero--placeholder" style="width:100%;height:100%">${icon('utensils')}</div>`;
  }
  const imgSrc = MealFacade.resolveMealImage(imgKey);
  if (isSheet) {
    return `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(alt)}" width="640" height="400" />`;
  }
  return `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(alt)}" width="640" height="400" loading="${isLcp ? 'eager' : 'lazy'}" fetchpriority="${isLcp ? 'high' : 'low'}" />`;
}

function renderMealSheet(dayId, mealIdx) {
  const detail = MealFacade.getMealDetail(dayId, mealIdx);
  if (!detail) return false;
  activeMealSheetCtx.dayId = dayId;
  activeMealSheetCtx.mealIdx = mealIdx;
  const { day, meal, totals: mt } = detail;
  const planId = MealFacade.getActivePreset().id;
  const activeFoods = MealFacade.getActiveFoods();

  const entriesHtml = meal.items.length === 0
    ? `<p style="font-size:12.5px;color:var(--app-muted);text-align:center;padding:12px 0">Bữa ăn chưa có nguyên liệu nào. Hãy thêm ở mục bên dưới.</p>`
    : meal.items.map((it) => {
        const food = MealFacade.getFoodById(it.foodId);
        const unit = food?.baseUnit || 'g';
        return `
          <div class="meal-entry-row" data-meal-entry-row="${escapeHtml(it.id)}">
            <div class="meal-entry-info">
              <p class="meal-entry-name">${escapeHtml(it.name)}</p>
              <p class="meal-entry-macros tabular-nums">${Math.round(it.kcal)} kcal · P ${fmtNum(it.p)} · C ${fmtNum(it.c)} · F ${fmtNum(it.f)}</p>
            </div>
            <div class="meal-entry-controls">
              <input type="number" inputmode="decimal" step="any" min="0.1" class="meal-entry-qty-input tabular-nums" data-entry-qty-input="${escapeHtml(it.id)}" value="${escapeHtml(it.qty)}" aria-label="Số lượng ${escapeHtml(it.name)}" />
              <span style="font-size:11px;color:var(--app-muted)">${escapeHtml(unit)}</span>
              <button type="button" class="shop-edit-btn" data-entry-qty-save="${escapeHtml(it.id)}" aria-label="Lưu số lượng">${icon('check')}</button>
              <button type="button" class="shop-edit-btn" data-entry-remove="${escapeHtml(it.id)}" aria-label="Xóa nguyên liệu" style="color:var(--tone-rose-ink)">${icon('trash')}</button>
            </div>
          </div>
        `;
      }).join('');

  const defaultFood = activeFoods[0];
  document.getElementById('meal-dialog-body').innerHTML = `
    <div class="meal-hero meal-hero--sheet">
      ${renderMealHeroMedia(meal.imgKey, meal.title, true, true)}
      <div class="meal-hero-shade"></div>
      <div class="meal-hero-top">
        <span class="glass-pill">Bữa ${escapeHtml(meal.type)}</span>
        ${meal.method ? `<span class="glass-pill glass-pill--light">${escapeHtml(meal.method)}</span>` : ''}
      </div>
      <div class="meal-hero-bottom">
        <p style="font-size:11px;font-weight:600;opacity:0.86;margin-bottom:2px">${escapeHtml(day.label)}</p>
        <h1 id="meal-dialog-title" class="meal-hero-title">${escapeHtml(meal.title)}</h1>
      </div>
    </div>
    <div style="padding:16px;display:flex;flex-direction:column;gap:14px">
      <div style="display:flex;gap:8px">
        <button id="btn-meal-sheet-edit" type="button" class="app-btn-secondary" style="height:38px;font-size:12.5px;gap:5px">
          ${icon('edit')}<span>Sửa / Hoán đổi bữa</span>
        </button>
        <button id="btn-meal-sheet-delete" type="button" class="app-btn-secondary" style="height:38px;font-size:12.5px;color:var(--tone-rose-ink);gap:5px">
          ${icon('trash')}<span>Xóa bữa</span>
        </button>
      </div>

      <div class="bento-grid-4">
        <div class="macro-tile-sheet" style="background:var(--app-accent-soft);border-radius:14px;padding:10px 6px;text-align:center">
          <p class="micro-label" style="color:var(--app-accent-ink)">Kcal</p>
          <p class="tabular-nums" style="font-size:16px;font-weight:700;color:var(--app-text);margin-top:2px">${Math.round(mt.kcal)}</p>
        </div>
        <div style="background:var(--tone-amber-soft);border-radius:14px;padding:10px 6px;text-align:center">
          <p class="micro-label" style="color:var(--tone-amber-ink)">Đạm</p>
          <p class="tabular-nums" style="font-size:16px;font-weight:700;color:var(--app-text);margin-top:2px">${fmtNum(mt.p)}g</p>
        </div>
        <div style="background:var(--tone-sky-soft);border-radius:14px;padding:10px 6px;text-align:center">
          <p class="micro-label" style="color:var(--tone-sky-ink)">Carb</p>
          <p class="tabular-nums" style="font-size:16px;font-weight:700;color:var(--app-text);margin-top:2px">${fmtNum(mt.c)}g</p>
        </div>
        <div style="background:var(--tone-rose-soft);border-radius:14px;padding:10px 6px;text-align:center">
          <p class="micro-label" style="color:var(--tone-rose-ink)">Fat</p>
          <p class="tabular-nums" style="font-size:16px;font-weight:700;color:var(--app-text);margin-top:2px">${fmtNum(mt.f)}g</p>
        </div>
      </div>

      <div>
        <p class="section-title" style="margin-bottom:8px">Chi tiết nguyên liệu (${meal.items.length})</p>
        <div class="meal-entry-list">${entriesHtml}</div>
      </div>

      ${activeFoods.length > 0 ? `
        <div class="meal-entry-add-box">
          <span class="micro-label">Thêm nguyên liệu từ Kho thực phẩm</span>
          <div class="form-field">
            <select id="me-add-food" class="form-select" aria-label="Chọn thực phẩm thêm vào bữa">
              ${activeFoods.map((f) => `<option value="${escapeHtml(f.id)}" data-base-qty="${escapeHtml(f.baseQty)}">${escapeHtml(f.name)} (${escapeHtml(f.baseQty)}${escapeHtml(f.baseUnit)})</option>`).join('')}
            </select>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <input id="me-add-qty" type="number" inputmode="decimal" step="any" min="0.1" class="form-input tabular-nums" style="flex:1;height:40px" value="${escapeHtml(defaultFood?.baseQty || 100)}" placeholder="Số lượng" aria-label="Số lượng nguyên liệu mới" />
            <button id="btn-me-add-submit" type="button" class="btn-catalog-add" style="height:40px;padding:0 14px">${icon('plus')}<span>Thêm</span></button>
          </div>
        </div>
      ` : ''}
    </div>
  `;

  const foodSel = document.getElementById('me-add-food');
  const qtyInp = document.getElementById('me-add-qty');
  foodSel?.addEventListener('change', () => {
    const opt = foodSel.selectedOptions[0];
    if (opt?.dataset.baseQty && qtyInp) qtyInp.value = opt.dataset.baseQty;
  });

  document.getElementById('btn-meal-sheet-edit')?.addEventListener('click', async () => {
    if (!(await ensureCanEditWorkspace(document.getElementById('meal-dialog'), 'chỉnh sửa bữa ăn'))) return;
    await closeTopLayer(document.getElementById('meal-dialog'));
    openMealEditorSheet(planId, dayId, meal.id);
  });

  document.getElementById('btn-meal-sheet-delete')?.addEventListener('click', async () => {
    if (!(await ensureCanEditWorkspace(document.getElementById('meal-dialog'), 'xóa bữa ăn'))) return;
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudWorkspaceMutation(
        `/api/workspace/menu-plans/${encodeURIComponent(planId)}/meals/${encodeURIComponent(meal.id)}`,
        { method: 'DELETE' },
        ['meal-dialog']
      );
      if (res.handled) return;
      if (!res.ok) { showToast(res.data?.error || 'Không thể xóa bữa ăn.'); return; }
    } else {
      const res = MealFacade.deleteMeal(planId, meal.id);
      if (!res.ok) { showToast(res.error); return; }
    }
    await closeTopLayer(document.getElementById('meal-dialog'));
    render();
    showToast('Đã xóa bữa ăn');
  });

  document.getElementById('btn-me-add-submit')?.addEventListener('click', async () => {
    if (!(await ensureCanEditWorkspace(document.getElementById('meal-dialog'), 'thêm nguyên liệu vào bữa ăn'))) return;
    const foodId = foodSel?.value;
    const qty = Number(qtyInp?.value);
    if (!foodId || !Number.isFinite(qty) || qty <= 0) {
      showToast('Vui lòng nhập số lượng hợp lệ (> 0).');
      return;
    }
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudWorkspaceMutation(
        `/api/workspace/menu-plans/${encodeURIComponent(planId)}/meals/${encodeURIComponent(meal.id)}/entries`,
        { method: 'POST', body: JSON.stringify({ foodId, qty }) },
        ['meal-dialog']
      );
      if (res.handled) return;
      if (!res.ok) { showToast(res.data?.error || 'Không thể thêm nguyên liệu.'); return; }
    } else {
      const res = MealFacade.addMealEntry(planId, meal.id, { foodId, qty });
      if (!res.ok) { showToast(res.error); return; }
    }
    haptic(8);
    renderMealSheet(dayId, mealIdx);
    render();
    showToast('Đã thêm nguyên liệu');
  });

  document.querySelectorAll('[data-entry-qty-save]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!(await ensureCanEditWorkspace(document.getElementById('meal-dialog'), 'cập nhật định lượng'))) return;
      const entryId = btn.dataset.entryQtySave;
      const inp = document.querySelector(`[data-entry-qty-input="${CSS.escape(entryId)}"]`);
      const qty = Number(inp?.value);
      if (!Number.isFinite(qty) || qty <= 0) {
        showToast('Số lượng phải lớn hơn 0.');
        return;
      }
      if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
        const res = await applyCloudWorkspaceMutation(
          `/api/workspace/menu-plans/${encodeURIComponent(planId)}/meals/${encodeURIComponent(meal.id)}/entries/${encodeURIComponent(entryId)}`,
          { method: 'PATCH', body: JSON.stringify({ qty }) },
          ['meal-dialog']
        );
        if (res.handled) return;
        if (!res.ok) { showToast(res.data?.error || 'Không thể cập nhật số lượng.'); return; }
      } else {
        const res = MealFacade.updateMealEntry(planId, meal.id, entryId, { qty });
        if (!res.ok) { showToast(res.error); return; }
      }
      haptic(8);
      renderMealSheet(dayId, mealIdx);
      render();
      showToast('Đã cập nhật định lượng');
    });
  });

  document.querySelectorAll('[data-entry-remove]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!(await ensureCanEditWorkspace(document.getElementById('meal-dialog'), 'xóa nguyên liệu'))) return;
      const entryId = btn.dataset.entryRemove;
      if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
        const res = await applyCloudWorkspaceMutation(
          `/api/workspace/menu-plans/${encodeURIComponent(planId)}/meals/${encodeURIComponent(meal.id)}/entries/${encodeURIComponent(entryId)}`,
          { method: 'DELETE' },
          ['meal-dialog']
        );
        if (res.handled) return;
        if (!res.ok) { showToast(res.data?.error || 'Không thể xóa nguyên liệu.'); return; }
      } else {
        const res = MealFacade.removeMealEntry(planId, meal.id, entryId);
        if (!res.ok) { showToast(res.error); return; }
      }
      haptic(8);
      renderMealSheet(dayId, mealIdx);
      render();
      showToast('Đã xóa nguyên liệu');
    });
  });
  return true;
}

function openMealSheet(dayId, mealIdx) {
  if (!renderMealSheet(dayId, mealIdx)) return;
  const dialog = document.getElementById('meal-dialog');
  haptic(8);
  dialog.showModal();
  wireAllPointerRails(dialog);
}

/* ==========================================================================
   Bottom Sheet 2: Grocery Item Detail
   ========================================================================== */
function openItemSheet(itemId, isInStock = false) {
  const detail = MealFacade.getItemDetail(itemId, isInStock);
  if (!detail) return;
  const { scopedItem, base, food } = detail;
  const state = MealFacade.getState();
  const st = MealFacade.getStoreMeta(base.store);
  const dialog = document.getElementById('item-dialog');
  const actionBtn = document.getElementById('btn-item-dialog-toggle');
  const editBtn = document.getElementById('btn-item-dialog-edit');

  if (detail.isAdhoc) {
    const adhoc = detail.adhocItem;
    const checkKey = scopedItem.checkKey;
    const checked = !!state.checkedShop[checkKey];
    const priceText = scopedItem.hasActualPrice
      ? `${fmtVnd(scopedItem.actualPrice)} (dự kiến ${fmtVnd(scopedItem.estimatedPrice)})`
      : fmtVnd(scopedItem.estimatedPrice);

    document.getElementById('item-dialog-body').innerHTML = `
      <div style="padding:8px 16px 16px;display:flex;flex-direction:column;gap:14px">
        <div style="display:flex;align-items:center;gap:14px">
          ${renderFoodThumb('', base.name, 'food-thumb food-thumb--lg', 84, 84, 'eager')}
          <div style="min-inline-size:0;display:flex;flex-direction:column;gap:5px">
            <div style="display:flex;flex-wrap:wrap;gap:5px">
              <span class="badge badge--sky">Ngoài thực đơn</span>
              <span class="badge badge--${escapeHtml(st.tone)}">${escapeHtml(st.label)}</span>
              <span class="badge badge--neutral">${escapeHtml(base.cat)}</span>
              ${scopedItem.hasActualPrice ? '<span class="badge badge--emerald">Giá thực tế</span>' : ''}
            </div>
            <h1 id="item-dialog-title" class="sheet-title" style="line-height:1.25">${escapeHtml(base.name)}</h1>
            <p class="tabular-nums" style="font-size:15px;font-weight:700;color:var(--app-accent-ink)">${escapeHtml(scopedItem.activeQty)} — ${fmtVnd(scopedItem.activePrice)}</p>
          </div>
        </div>

        <div class="bento-card bento-card--warm" style="padding:14px">
          <p class="micro-label" style="margin-bottom:8px">Thông tin món mua thêm</p>
          <ul class="bullet-list">
            <li class="bullet-item"><span class="bullet-dot"></span><span>Phạm vi: <strong>${escapeHtml(scopedItem.scopeLabel)}</strong></span></li>
            <li class="bullet-item"><span class="bullet-dot"></span><span>Số lượng: <strong>${escapeHtml(scopedItem.activeQty)}</strong></span></li>
            <li class="bullet-item"><span class="bullet-dot"></span><span>Giá tiền: <strong>${escapeHtml(priceText)}</strong></span></li>
            ${scopedItem.note ? `<li class="bullet-item"><span class="bullet-dot"></span><span>Ghi chú: ${escapeHtml(scopedItem.note)}</span></li>` : ''}
          </ul>
        </div>
      </div>
    `;

    actionBtn.hidden = false;
    actionBtn.textContent = checked ? 'Bỏ đánh dấu đã mua' : 'Đánh dấu đã bỏ giỏ';
    actionBtn.className = checked ? 'app-btn-primary' : 'app-btn-accent';
    actionBtn.onclick = async () => {
      const next = await guardWrite('đánh dấu món mua thêm', () => MealFacade.toggleShopItem(checkKey), { activeDialog: dialog });
      if (next === false) return;
      haptic(12);
      announceLive(`${base.name}: ${next ? 'đã bỏ giỏ' : 'đã bỏ chọn'}`);
      await closeTopLayer(dialog);
      render();
    };

    editBtn.hidden = false;
    editBtn.textContent = 'Chỉnh sửa / Xóa';
    editBtn.onclick = async () => {
      if (!(await ensureCanEditWorkspace(dialog, 'chỉnh sửa món mua thêm'))) return;
      await closeTopLayer(dialog);
      openAdhocEditorSheet(adhoc);
    };

    haptic(8);
    dialog.showModal();
    return;
  }

  const isLoose = MealFacade.isLooseWeightStore(base.store);
  const checkKey = isInStock ? '' : scopedItem.checkKey;
  const checked = checkKey ? !!state.checkedShop[checkKey] : false;
  const displayLines = scopedItem.lines && scopedItem.lines.length ? scopedItem.lines : base.lines;

  const dayChips = base.days.map((d) => {
    const amt = base.dayUsage?.[d];
    return `<button type="button" data-jump-day="${d}" class="filter-pill" style="height:34px;min-block-size:34px;font-size:12px;padding:0 11px">${d}${amt ? ` (${fmtQty(amt, base.packUnit)})` : ''}</button>`;
  }).join('');

  const macroHtml = food ? `
    <div class="bento-card" style="padding:12px 14px;box-shadow:none">
      <p class="micro-label" style="margin-bottom:7px">Dinh dưỡng chuẩn (${fmtQty(food.baseQty, food.baseUnit)})</p>
      <div class="catalog-macro-row">
        <span class="badge badge--emerald tabular-nums">${fmtNum(food.kcal)} kcal</span>
        <span class="badge badge--amber tabular-nums">P ${fmtNum(food.p)}g</span>
        <span class="badge badge--sky tabular-nums">C ${fmtNum(food.c)}g</span>
        <span class="badge badge--rose tabular-nums">F ${fmtNum(food.f)}g</span>
      </div>
    </div>
  ` : '';

  document.getElementById('item-dialog-body').innerHTML = `
    <div style="padding:8px 16px 16px;display:flex;flex-direction:column;gap:14px">
      <div style="display:flex;align-items:center;gap:14px">
        ${renderFoodThumb(base.img, base.name, 'food-thumb food-thumb--lg', 84, 84, 'eager')}
        <div style="min-inline-size:0;display:flex;flex-direction:column;gap:5px">
          <div style="display:flex;flex-wrap:wrap;gap:5px">
            <span class="badge badge--${escapeHtml(st.tone)}">${escapeHtml(st.label)}</span>
            <span class="badge badge--neutral">${escapeHtml(base.cat)}</span>
            ${scopedItem.hasOverride ? '<span class="badge badge--emerald">Đã sửa</span>' : ''}
          </div>
          <h1 id="item-dialog-title" class="sheet-title" style="line-height:1.25">${escapeHtml(base.name)}</h1>
          <p class="tabular-nums" style="font-size:15px;font-weight:700;color:var(--app-accent-ink)">${escapeHtml(scopedItem.activeQty)} — ${fmtVnd(scopedItem.activePrice)}</p>
        </div>
      </div>

      ${macroHtml}

      <div class="bento-card bento-card--warm" style="padding:14px">
        <p class="micro-label" style="margin-bottom:8px">${isLoose ? 'Đơn giá chợ &amp; sử dụng' : 'Quy cách siêu thị &amp; sử dụng'}</p>
        <ul class="bullet-list">
          <li class="bullet-item"><span class="bullet-dot"></span><span>${isLoose
            ? `Đơn giá: <strong>${escapeHtml(base.packLabel)}</strong> (${fmtVnd(base.packPrice)}), cả tuần <strong>${escapeHtml(base.week.qty)}</strong> (${fmtVnd(base.week.price)})`
            : `Pack chuẩn: <strong>${escapeHtml(base.packLabel)}</strong> (${fmtVnd(base.packPrice)}/pack), cả tuần <strong>${escapeHtml(base.week.qty)}</strong> (${fmtVnd(base.week.price)})`
          }</span></li>
          ${displayLines.map((l) => `<li class="bullet-item"><span class="bullet-dot"></span><span>${escapeHtml(l)}</span></li>`).join('')}
        </ul>
      </div>

      <div>
        <p class="section-title" style="margin-bottom:8px">Xem nhanh ngày dùng món này</p>
        <div style="display:flex;flex-wrap:wrap;gap:6px">${dayChips}</div>
      </div>
    </div>
  `;

  if (checkKey) {
    actionBtn.hidden = false;
    actionBtn.textContent = checked ? 'Bỏ đánh dấu đã mua' : 'Đánh dấu đã bỏ giỏ';
    actionBtn.className = checked ? 'app-btn-primary' : 'app-btn-accent';
    actionBtn.onclick = async () => {
      const next = await guardWrite('đánh dấu món đã mua', () => MealFacade.toggleShopItem(checkKey), { activeDialog: dialog });
      if (next === false) return;
      haptic(12);
      announceLive(`${base.name}: ${next ? 'đã bỏ giỏ' : 'đã bỏ chọn'}`);
      await closeTopLayer(dialog);
      render();
    };

    editBtn.hidden = false;
    editBtn.textContent = 'Sửa số lượng thực mua';
    editBtn.onclick = async () => {
      if (isGuestMode()) {
        await closeTopLayer(dialog);
        openAuthSheet('Đăng nhập để sửa số lượng và giá thực mua trong Personal Workspace.', 'login');
        return;
      }
      if (isOfflineReadOnly()) {
        showToast('Đang ngoại tuyến (chỉ đọc) — Không thể lưu thay đổi lúc này.');
        return;
      }
      await closeTopLayer(dialog);
      openEditQtySheet(scopedItem);
    };
  } else {
    actionBtn.hidden = true;
    editBtn.hidden = true;
  }

  dialog.querySelectorAll('[data-jump-day]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const d = btn.dataset.jumpDay;
      await closeTopLayer(dialog);
      MealFacade.setActiveDay(d);
      switchTab('menu', false);
    });
  });

  haptic(8);
  dialog.showModal();
}

/* ==========================================================================
   Bottom Sheet 3: Edit Actual Purchased Quantity & Optional Paid Price
   ========================================================================== */
let currentEditTarget = null;

function openEditQtySheet(scopedItem) {
  if (!scopedItem || !scopedItem.checkKey) return;
  currentEditTarget = scopedItem;
  const state = MealFacade.getState();
  const ov = state.purchasedOverrides?.[scopedItem.checkKey];
  const initQty = ov !== undefined ? ov.qty : scopedItem.plannedQty;
  const initCustomPrice = ov && ov.price != null ? String(ov.price) : '';
  const unitPrice = scopedItem.packPrice / scopedItem.packSize;
  const computeAutoPrice = (qty) => Math.round((Math.max(0, qty) / scopedItem.packSize) * scopedItem.packPrice);

  const isMarket = MealFacade.isLooseWeightStore(scopedItem.store);
  const stepUnit = isMarket ? (scopedItem.packUnit === 'g' || scopedItem.packUnit === 'ml' ? 100 : 1) : scopedItem.packSize;
  const stepDownLabel = isMarket ? `-${stepUnit}${scopedItem.packUnit === 'g' || scopedItem.packUnit === 'ml' ? scopedItem.packUnit : ''}` : '-1 pack';
  const stepUpLabel = isMarket ? `+${stepUnit}${scopedItem.packUnit === 'g' || scopedItem.packUnit === 'ml' ? scopedItem.packUnit : ''}` : '+1 pack';

  const dialog = document.getElementById('edit-qty-dialog');
  document.getElementById('edit-qty-body').innerHTML = `
    <div class="sheet-form-wrap">
      <div style="display:flex;align-items:center;gap:12px">
        ${renderFoodThumb(scopedItem.img, scopedItem.name, 'food-thumb', 56, 56, 'eager')}
        <div style="min-inline-size:0;display:flex;flex-direction:column;gap:4px">
          <span class="badge badge--emerald" style="align-self:flex-start">${escapeHtml(scopedItem.scopeLabel || '')}</span>
          <h1 id="edit-qty-title" class="sheet-title" style="line-height:1.25">${escapeHtml(scopedItem.name)}</h1>
        </div>
      </div>

      <div class="bento-card bento-card--warm" style="padding:12px 14px;display:flex;flex-direction:column;gap:4px">
        <div style="display:flex;justify-content:space-between;font-size:13px">
          <span style="color:var(--app-muted)">Quy định cần mua:</span>
          <strong class="tabular-nums">${escapeHtml(fmtMarketQty(scopedItem.plannedQty, scopedItem))} (${fmtVnd(scopedItem.plannedPrice)})</strong>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:12px">
          <span style="color:var(--app-muted)">${isMarket ? 'Đơn giá chợ (cân lẻ):' : 'Pack siêu thị chuẩn:'}</span>
          <span class="tabular-nums">${escapeHtml(scopedItem.packLabel)} · ${fmtVnd(scopedItem.packPrice)}</span>
        </div>
      </div>

      <div class="form-field">
        <label class="form-label" for="edit-qty-input">
          <span>Số lượng thực tế đã mua (${escapeHtml(scopedItem.packUnit)}${scopedItem.hasShellRatio ? ', cả vỏ' : ''})</span>
          <span class="tabular-nums" style="color:var(--app-muted)">~${fmtVnd(unitPrice)}/${escapeHtml(scopedItem.packUnit)}</span>
        </label>
        <input id="edit-qty-input" class="form-input tabular-nums" type="number" inputmode="decimal" step="any" min="0" value="${fmtNum(initQty)}" />
        <div class="stepper-row">
          <button type="button" class="stepper-btn" data-step-qty="-step">${stepDownLabel}</button>
          <button type="button" class="stepper-btn" data-step-qty="+step">${stepUpLabel}</button>
          <button type="button" class="stepper-btn stepper-btn--accent" data-step-qty="planned">${isMarket ? 'Vừa đủ' : 'Quy định'}</button>
          <button type="button" class="stepper-btn" data-step-qty="zero">0</button>
        </div>
      </div>

      <div class="form-field">
        <label class="form-label" for="edit-price-input">
          <span>Số tiền thực trả (tuỳ chọn)</span>
          <span id="edit-qty-auto-price" class="tabular-nums" style="color:var(--app-accent-ink)">Tự tính: ${fmtVnd(computeAutoPrice(initQty))}</span>
        </label>
        <input id="edit-price-input" class="form-input tabular-nums" type="number" inputmode="numeric" step="500" min="0" value="${escapeHtml(initCustomPrice)}" placeholder="Để trống để tự tính theo giá kho" />
      </div>
    </div>
  `;

  const qtyInput = document.getElementById('edit-qty-input');
  const autoPriceEl = document.getElementById('edit-qty-auto-price');
  const syncAutoPrice = () => {
    const q = Math.max(0, Number(qtyInput.value) || 0);
    autoPriceEl.textContent = `Tự tính: ${fmtVnd(computeAutoPrice(q))}`;
  };
  qtyInput.addEventListener('input', syncAutoPrice);

  dialog.querySelectorAll('[data-step-qty]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.stepQty;
      let cur = Math.max(0, Number(qtyInput.value) || 0);
      if (action === '-step') cur = Math.max(0, cur - stepUnit);
      else if (action === '+step') cur = cur + stepUnit;
      else if (action === 'planned') cur = scopedItem.plannedQty;
      else if (action === 'zero') cur = 0;
      qtyInput.value = fmtNum(cur);
      syncAutoPrice();
      haptic(6);
    });
  });

  document.getElementById('btn-edit-qty-reset').hidden = ov === undefined;
  haptic(8);
  dialog.showModal();
}

/* ==========================================================================
   Bottom Sheet 4: Food Warehouse & Full CRUD (Kho thực phẩm & Đồ khô)
   ========================================================================== */
const foodEditorState = {
  editingId: null,
  selectedImg: '',
  error: '',
  conflict: null,
  busy: false
};

async function ensureCanEditWorkspace(parentDialog, actionLabel = 'chỉnh sửa dữ liệu') {
  if (isGuestMode()) {
    if (parentDialog?.open) await closeTopLayer(parentDialog);
    openAuthSheet(`Đăng nhập để ${actionLabel} trong Personal Workspace của bạn.`, 'login');
    return false;
  }
  if (isOfflineReadOnly()) {
    showToast('Đang ngoại tuyến (chỉ đọc) — Không thể lưu thay đổi lúc này.');
    return false;
  }
  return true;
}

async function ensureCanEditFood(parentDialog) {
  return ensureCanEditWorkspace(parentDialog, 'thêm, sửa hoặc xóa thực phẩm');
}

async function applyCloudWorkspaceMutation(path, options, openDialogIds = []) {
  const res = await apiRequest(path, options);
  if (res.status === 401) {
    for (const id of openDialogIds) {
      const dlg = document.getElementById(id);
      if (dlg?.open) await closeTopLayer(dlg);
    }
    switchToGuestMode('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    render();
    return { handled: true, ok: false };
  }
  if (res.ok && res.data?.workspace) {
    hydrateAuthenticatedWorkspace(cloudState.user, res.data.workspace, false);
    return { handled: false, ok: true, data: res.data };
  }
  return { handled: false, ok: false, status: res.status, data: res.data };
}

async function applyCloudFoodMutation(path, options) {
  return applyCloudWorkspaceMutation(path, options, ['food-editor-dialog', 'catalog-dialog']);
}

function renderCatalogSheet() {
  const state = MealFacade.getState();
  const { foods, activeCount, pantryCount, archivedCount, overrideCount, estimatedCount } = MealFacade.getCatalogViewModel();
  const cats = ['Tất cả', 'Đồ khô', 'Giá ước lượng', ...MealFacade.getFoodCategories()];
  if (archivedCount > 0) cats.push('Đã lưu trữ');

  const bodyEl = document.getElementById('catalog-dialog-body');
  const prevScroll = bodyEl.scrollTop;

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:12px">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div style="min-inline-size:0">
          <h1 id="catalog-dialog-title" class="sheet-title">Kho thực phẩm &amp; Giá</h1>
          <p style="font-size:12px;color:var(--app-muted);margin-top:2px">${activeCount} thực phẩm · ${pantryCount} đồ khô${archivedCount > 0 ? ` · ${archivedCount} lưu trữ` : ''}</p>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex:none">
          ${overrideCount > 0 ? `<button id="btn-catalog-reset-all" type="button" class="filter-pill" style="height:36px;min-block-size:36px;font-size:11px;padding:0 10px;color:var(--tone-rose-ink)">Khôi phục (${overrideCount})</button>` : ''}
          <button id="btn-catalog-add" type="button" class="btn-catalog-add">${icon('plus')}<span>Thêm</span></button>
        </div>
      </div>

      <div class="search-wrap">
        <span class="search-icon">${icon('search')}</span>
        <input id="catalog-search-input" class="search-input" type="search" value="${escapeHtml(state.catalogSearch)}" placeholder="Tìm trong ${activeCount} thực phẩm..." aria-label="Tìm thực phẩm trong kho" />
      </div>

      <div class="filter-pills-wrap">
        ${cats.map((c) => {
          const suffix = c === 'Giá ước lượng'
            ? ` (${estimatedCount})`
            : c === 'Đồ khô'
              ? ` (${pantryCount})`
              : c === 'Đã lưu trữ'
                ? ` (${archivedCount})`
                : '';
          return `<button type="button" data-catalog-cat="${escapeHtml(c)}" class="filter-pill ${state.catalogFilter === c ? 'is-active' : ''}">${escapeHtml(c)}${suffix}</button>`;
        }).join('')}
      </div>

      <div class="catalog-list">
        ${foods.length === 0 ? `
          <div class="bento-card bento-card--warm" style="text-align:center;padding:24px 16px">
            <p style="font-size:14px;font-weight:600">Không tìm thấy thực phẩm phù hợp</p>
          </div>
        ` : foods.map((f) => {
          const st = MealFacade.getStoreMeta(f.store);
          const roleLabel = MACRO_ROLE_LABELS[f.macroRole] || f.macroRole;
          return `
            <div class="catalog-card ${f.isOverridden ? 'is-overridden' : ''} ${f.isArchived ? 'is-archived' : ''}" data-catalog-card="${escapeHtml(f.id)}">
              <div class="catalog-card-top">
                <div class="catalog-card-lead">
                  ${renderFoodThumb(f.img, f.name, 'food-thumb', 44, 44, 'lazy')}
                  <div style="min-inline-size:0;display:flex;flex-direction:column;gap:4px">
                    <p style="font-size:14px;font-weight:700;color:var(--app-text);line-height:1.3">${escapeHtml(f.name)}</p>
                    <div style="display:flex;flex-wrap:wrap;gap:5px">
                      <span class="badge badge--${escapeHtml(st.tone)}">${escapeHtml(st.short)}</span>
                      <span class="badge badge--neutral">${escapeHtml(f.cat)}</span>
                      <span class="badge badge--sky">${escapeHtml(roleLabel)}</span>
                      ${f.isPantry ? '<span class="badge badge--purple">Đồ khô</span>' : ''}
                      ${f.isArchived ? '<span class="badge badge--rose">Đã lưu trữ</span>' : (f.isOverridden ? '<span class="badge badge--emerald">Đã sửa giá</span>' : (f.estimated ? '<span class="badge badge--amber">Giá ước lượng</span>' : ''))}
                    </div>
                  </div>
                </div>
                <div class="catalog-card-actions">
                  ${!f.isArchived ? `<button type="button" class="shop-edit-btn ${f.isPantry ? 'is-edited' : ''}" data-catalog-toggle-pantry="${escapeHtml(f.id)}" title="${f.isPantry ? 'Chuyển sang Đi chợ tuần' : 'Đánh dấu Đồ khô dự trữ'}" aria-label="${f.isPantry ? 'Bỏ khỏi tủ đồ khô' : 'Chuyển sang tủ đồ khô'} ${escapeHtml(f.name)}">${icon('package')}</button>` : ''}
                  <button type="button" class="shop-edit-btn" data-catalog-edit="${escapeHtml(f.id)}" aria-label="Sửa ${escapeHtml(f.name)}">${icon('edit')}</button>
                </div>
              </div>

              <div class="catalog-macro-row">
                <span class="badge badge--neutral tabular-nums">${fmtQty(f.baseQty, f.baseUnit)}</span>
                <span class="badge badge--emerald tabular-nums">${fmtNum(f.kcal)} kcal</span>
                <span class="badge badge--amber tabular-nums">P ${fmtNum(f.p)}g</span>
                <span class="badge badge--sky tabular-nums">C ${fmtNum(f.c)}g</span>
                <span class="badge badge--rose tabular-nums">F ${fmtNum(f.f)}g</span>
              </div>

              <div class="catalog-price-row">
                <span style="font-size:12.5px;color:var(--app-text-secondary)">${escapeHtml(f.packLabel)}</span>
                <strong class="tabular-nums" style="font-size:14px;color:var(--app-accent-ink)">${fmtVnd(f.packPrice)}</strong>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  bodyEl.scrollTop = prevScroll;

  const searchInput = document.getElementById('catalog-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      MealFacade.setCatalogSearch(e.target.value);
      const pos = e.target.selectionStart;
      renderCatalogSheet();
      const next = document.getElementById('catalog-search-input');
      if (next) {
        next.focus();
        try { next.setSelectionRange(pos, pos); } catch (err) {}
      }
    });
  }

  bodyEl.querySelectorAll('[data-catalog-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      MealFacade.setCatalogFilter(btn.dataset.catalogCat);
      renderCatalogSheet();
    });
  });

  document.getElementById('btn-catalog-add')?.addEventListener('click', async () => {
    if (!(await ensureCanEditFood(document.getElementById('catalog-dialog')))) return;
    openFoodEditorSheet(null);
  });

  bodyEl.querySelectorAll('[data-catalog-edit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!(await ensureCanEditFood(document.getElementById('catalog-dialog')))) return;
      openFoodEditorSheet(btn.dataset.catalogEdit);
    });
  });

  bodyEl.querySelectorAll('[data-catalog-toggle-pantry]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.catalogTogglePantry;
      if (!(await ensureCanEditFood(document.getElementById('catalog-dialog')))) return;
      const base = MealFacade.getFoodById(id);
      if (!base) return;
      const nextPantry = !base.isPantry;
      const fallbackStore = MealFacade.getStores()[0]?.id || 'kfm';
      const nextStore = nextPantry ? 'pantry' : (base.store === 'pantry' ? fallbackStore : base.store);

      if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
        const res = await applyCloudFoodMutation(`/api/workspace/foods/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ isPantry: nextPantry, store: nextStore })
        });
        if (res.handled) return;
        if (!res.ok) {
          showToast(res.data?.error || 'Không thể cập nhật trạng thái đồ khô.');
          return;
        }
      } else {
        const res = MealFacade.toggleFoodPantry(id);
        if (!res.ok) {
          showToast(res.error);
          return;
        }
      }
      haptic(10);
      renderCatalogSheet();
      render();
      showToast(nextPantry ? `Đã chuyển vào Tủ đồ khô: ${base.name}` : `Đã đưa về Đi chợ tuần: ${base.name}`);
    });
  });

  document.getElementById('btn-catalog-reset-all')?.addEventListener('click', async () => {
    const ok = await guardWrite(
      'khôi phục toàn bộ giá mặc định',
      () => MealFacade.resetAllCatalogOverrides(),
      { activeDialog: document.getElementById('catalog-dialog') }
    );
    if (ok === false) return;
    haptic(12);
    renderCatalogSheet();
    render();
    showToast('Đã khôi phục toàn bộ giá mặc định');
  });
  wireAllPointerRails(bodyEl);
}

function openCatalogSheet() {
  MealFacade.setEditingCatalogId(null);
  renderCatalogSheet();
  const dialog = document.getElementById('catalog-dialog');
  haptic(8);
  dialog.showModal();
}

function readFoodEditorFormPayload() {
  const existing = foodEditorState.editingId ? MealFacade.getFoodById(foodEditorState.editingId) : null;
  const isPantry = Boolean(document.getElementById('fe-is-pantry')?.checked);
  const packPrice = document.getElementById('fe-pack-price')?.value;
  const payload = {
    name: document.getElementById('fe-name')?.value || '',
    cat: document.getElementById('fe-cat')?.value || 'Đạm & Trứng',
    macroRole: document.getElementById('fe-macro-role')?.value || 'fixed',
    baseQty: document.getElementById('fe-base-qty')?.value,
    baseUnit: document.getElementById('fe-base-unit')?.value || 'g',
    kcal: document.getElementById('fe-kcal')?.value,
    p: document.getElementById('fe-p')?.value,
    c: document.getElementById('fe-c')?.value,
    f: document.getElementById('fe-f')?.value,
    packSize: document.getElementById('fe-pack-size')?.value,
    packUnit: document.getElementById('fe-pack-unit')?.value || 'g',
    packLabel: document.getElementById('fe-pack-label')?.value || '',
    packPrice,
    store: document.getElementById('fe-store')?.value || (isPantry ? 'pantry' : (MealFacade.getStores()[0]?.id || 'kfm')),
    isPantry,
    isArchived: existing ? Boolean(existing.isArchived) : false,
    estimated: Boolean(document.getElementById('fe-estimated')?.checked),
    img: foodEditorState.selectedImg
  };
  if (existing && existing.buyRatio != null) {
    payload.buyRatio = existing.buyRatio;
  }
  return payload;
}

function renderFoodEditorSheet(overrideValues = null) {
  const bodyEl = document.getElementById('food-editor-body');
  const saveBtn = document.getElementById('btn-food-editor-save');
  if (!bodyEl) return;

  const isCreate = !foodEditorState.editingId;
  const rawFood = isCreate ? null : MealFacade.getFoodById(foodEditorState.editingId);
  const effectiveFood = rawFood ? MealFacade.getEffectiveFood(rawFood) : null;
  const defaultStoreId = MealFacade.getStores()[0]?.id || 'kfm';

  const vals = overrideValues || (effectiveFood ? { ...effectiveFood } : {
    name: '',
    cat: MealFacade.getFoodCategories()[0] || 'Đạm & Trứng',
    macroRole: 'protein',
    baseQty: 100,
    baseUnit: 'g',
    kcal: 0,
    p: 0,
    c: 0,
    f: 0,
    packSize: 500,
    packUnit: 'g',
    packLabel: '1 gói 500g',
    packPrice: 0,
    store: defaultStoreId,
    isPantry: false,
    isArchived: false,
    estimated: false,
    img: ''
  });

  if (!overrideValues) {
    foodEditorState.selectedImg = vals.img || '';
  }

  const cats = MealFacade.getFoodCategories();
  const stores = MealFacade.getStores();
  const storeOptions = vals.isPantry ? [MealFacade.getStoreMeta('pantry'), ...stores] : stores;
  const mediaOptions = MealFacade.getBuiltInFoodImages();

  if (saveBtn) {
    saveBtn.disabled = foodEditorState.busy;
    saveBtn.textContent = isCreate ? 'Thêm thực phẩm' : 'Lưu thay đổi';
  }

  const errorHtml = foodEditorState.error ? `
    <div id="food-editor-error" class="auth-reason-card auth-reason-card--error" role="alert">
      ${icon('shield')}
      <span>${escapeHtml(foodEditorState.error)}</span>
    </div>
  ` : '';

  const replaceCandidates = !isCreate
    ? MealFacade.getActiveFoods().filter((f) => f.id !== foodEditorState.editingId)
    : [];

  const conflict = foodEditorState.conflict;
  const conflictHtml = conflict ? `
    <div id="food-delete-conflict" class="food-ref-card" role="alert">
      <div style="font-size:13px;font-weight:700;color:var(--tone-rose-ink)">
        Đang được dùng trong ${conflict.totalEntries} dòng thực đơn
      </div>
      <ul class="food-ref-list">
        ${conflict.references.slice(0, 12).map((r) => `<li><strong>${escapeHtml(r.menuPlanName)}</strong> · ${escapeHtml(r.dayId)} (${escapeHtml(r.mealType)}): ${escapeHtml(r.mealTitle)}</li>`).join('')}
        ${conflict.references.length > 12 ? `<li>...và ${conflict.references.length - 12} bữa khác</li>` : ''}
      </ul>
      <div style="display:flex;flex-direction:column;gap:8px">
        <button id="btn-food-conflict-archive" type="button" class="app-btn-secondary" style="height:40px;font-size:13px">
          ${icon('archive')}<span>Lưu trữ thay vì xóa</span>
        </button>
        ${replaceCandidates.length > 0 ? `
          <div class="form-field">
            <label class="form-label" for="food-replace-select">Hoặc thay thế toàn bộ tham chiếu bằng:</label>
            <select id="food-replace-select" class="form-select">
              ${replaceCandidates.map((f) => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.name)}</option>`).join('')}
            </select>
          </div>
          <button id="btn-food-conflict-replace" type="button" class="app-btn-primary" style="height:40px;font-size:13px;background:var(--tone-rose);color:#fff">
            Thay thế &amp; Xóa
          </button>
        ` : ''}
      </div>
    </div>
  ` : '';

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:12px">
      <div>
        <h1 id="food-editor-title" class="sheet-title">${isCreate ? 'Thêm thực phẩm mới' : 'Chỉnh sửa thực phẩm'}</h1>
        <p style="font-size:12px;color:var(--app-muted);margin-top:2px">Cập nhật đầy đủ dinh dưỡng, quy cách pack, nơi mua và vai trò cân chỉnh macro.</p>
      </div>

      ${errorHtml}

      <div class="form-field">
        <label class="form-label" for="fe-name">Tên thực phẩm *</label>
        <input id="fe-name" class="form-input form-input--text" type="text" maxlength="100" value="${escapeHtml(vals.name)}" placeholder="Ví dụ: Cá hồi Na Uy phi lê" />
      </div>

      <div class="form-grid-2">
        <div class="form-field">
          <label class="form-label" for="fe-cat">Nhóm thực phẩm</label>
          <select id="fe-cat" class="form-select">
            ${cats.map((c) => `<option value="${escapeHtml(c)}" ${vals.cat === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="fe-macro-role">Vai trò macro</label>
          <select id="fe-macro-role" class="form-select">
            ${Object.entries(MACRO_ROLE_LABELS).map(([k, lbl]) => `<option value="${k}" ${vals.macroRole === k ? 'selected' : ''}>${lbl} (${k})</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="form-grid-2">
        <div class="form-field">
          <label class="form-label" for="fe-base-qty">Định lượng chuẩn</label>
          <input id="fe-base-qty" class="form-input tabular-nums" type="number" inputmode="decimal" step="any" min="0.1" value="${escapeHtml(vals.baseQty)}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="fe-base-unit">Đơn vị dinh dưỡng</label>
          <input id="fe-base-unit" class="form-input form-input--text" type="text" maxlength="20" value="${escapeHtml(vals.baseUnit)}" placeholder="g, ml, quả..." />
        </div>
      </div>

      <div class="form-grid-4">
        <div class="form-field">
          <label class="form-label" for="fe-kcal">Kcal</label>
          <input id="fe-kcal" class="form-input tabular-nums" type="number" inputmode="decimal" step="any" min="0" value="${escapeHtml(vals.kcal)}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="fe-p">Đạm (g)</label>
          <input id="fe-p" class="form-input tabular-nums" type="number" inputmode="decimal" step="any" min="0" value="${escapeHtml(vals.p)}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="fe-c">Carb (g)</label>
          <input id="fe-c" class="form-input tabular-nums" type="number" inputmode="decimal" step="any" min="0" value="${escapeHtml(vals.c)}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="fe-f">Fat (g)</label>
          <input id="fe-f" class="form-input tabular-nums" type="number" inputmode="decimal" step="any" min="0" value="${escapeHtml(vals.f)}" />
        </div>
      </div>

      <label class="toggle-switch-row" for="fe-is-pantry">
        <span>Đồ khô / Gia vị dự trữ (ẩn khỏi giỏ tuần)</span>
        <input id="fe-is-pantry" type="checkbox" ${vals.isPantry ? 'checked' : ''} />
      </label>

      <div class="form-grid-2">
        <div class="form-field">
          <label class="form-label" for="fe-store">Nơi mua mặc định</label>
          <select id="fe-store" class="form-select">
            ${storeOptions.map((opt) => `<option value="${escapeHtml(opt.id)}" ${vals.store === opt.id ? 'selected' : ''}>${escapeHtml(opt.short)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="fe-pack-price">Giá pack (đ)</label>
          <input id="fe-pack-price" class="form-input tabular-nums" type="number" inputmode="numeric" step="500" min="0" value="${escapeHtml(vals.packPrice)}" />
        </div>
      </div>

      <div class="form-grid-2">
        <div class="form-field">
          <label class="form-label" for="fe-pack-size">Cỡ pack</label>
          <input id="fe-pack-size" class="form-input tabular-nums" type="number" inputmode="decimal" step="any" min="0.1" value="${escapeHtml(vals.packSize)}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="fe-pack-unit">Đơn vị pack</label>
          <input id="fe-pack-unit" class="form-input form-input--text" type="text" maxlength="20" value="${escapeHtml(vals.packUnit)}" placeholder="g, ml, quả..." />
        </div>
      </div>

      <div class="form-field">
        <label class="form-label" for="fe-pack-label">Quy cách hiển thị *</label>
        <input id="fe-pack-label" class="form-input form-input--text" type="text" maxlength="80" value="${escapeHtml(vals.packLabel)}" placeholder="Ví dụ: 1 khay 300g" />
      </div>

      <label class="toggle-switch-row" for="fe-estimated">
        <span>Đánh dấu giá ước lượng</span>
        <input id="fe-estimated" type="checkbox" ${vals.estimated ? 'checked' : ''} />
      </label>

      <div class="form-field">
        <span class="form-label">Hình minh họa có sẵn</span>
        <div class="media-picker-grid" role="group" aria-label="Chọn hình minh họa">
          ${mediaOptions.map((opt) => {
            const active = foodEditorState.selectedImg === opt.img;
            return `
              <button type="button" class="media-picker-opt ${active ? 'is-active' : ''}" data-pick-food-img="${escapeHtml(opt.img)}" title="${escapeHtml(opt.label)}" aria-label="${escapeHtml(opt.label)}" aria-pressed="${active}">
                ${opt.img
                  ? `<img src="${escapeHtml(opt.img)}" alt="${escapeHtml(opt.label)}" width="56" height="56" loading="lazy" />`
                  : icon('package')}
              </button>
            `;
          }).join('')}
        </div>
      </div>

      ${!isCreate ? `
        <div class="food-editor-danger-zone">
          <div style="display:flex;gap:8px">
            <button id="btn-food-archive" type="button" class="app-btn-secondary" style="height:42px;font-size:13px;gap:6px">
              ${icon('archive')}<span>${vals.isArchived ? 'Khôi phục' : 'Lưu trữ'}</span>
            </button>
            <button id="btn-food-delete" type="button" class="app-btn-secondary" style="height:42px;font-size:13px;color:var(--tone-rose-ink);gap:6px">
              ${icon('trash')}<span>Xóa thực phẩm</span>
            </button>
          </div>
          ${conflictHtml}
        </div>
      ` : ''}
    </div>
  `;

  document.getElementById('fe-is-pantry')?.addEventListener('change', () => {
    const snap = readFoodEditorFormPayload();
    if (snap.isPantry) {
      snap.store = 'pantry';
    } else if (snap.store === 'pantry') {
      snap.store = defaultStoreId;
    }
    renderFoodEditorSheet(snap);
  });

  bodyEl.querySelectorAll('[data-pick-food-img]').forEach((btn) => {
    btn.addEventListener('click', () => {
      foodEditorState.selectedImg = btn.dataset.pickFoodImg;
      bodyEl.querySelectorAll('[data-pick-food-img]').forEach((b) => {
        const active = b.dataset.pickFoodImg === foodEditorState.selectedImg;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    });
  });

  const handleArchiveToggle = async () => {
    if (!foodEditorState.editingId) return;
    const nextArchived = !vals.isArchived;
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudFoodMutation(`/api/workspace/foods/${encodeURIComponent(foodEditorState.editingId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isArchived: nextArchived })
      });
      if (res.handled) return;
      if (!res.ok) {
        foodEditorState.error = res.data?.error || 'Không thể lưu trữ thực phẩm.';
        renderFoodEditorSheet(readFoodEditorFormPayload());
        return;
      }
    } else {
      MealFacade.archiveFoodItem(foodEditorState.editingId, nextArchived);
    }
    await closeTopLayer(document.getElementById('food-editor-dialog'));
    renderCatalogSheet();
    render();
    showToast(nextArchived ? 'Đã lưu trữ thực phẩm (vẫn giữ nguyên các bữa ăn).' : 'Đã khôi phục thực phẩm.');
  };

  document.getElementById('btn-food-archive')?.addEventListener('click', handleArchiveToggle);
  document.getElementById('btn-food-conflict-archive')?.addEventListener('click', handleArchiveToggle);

  document.getElementById('btn-food-delete')?.addEventListener('click', async () => {
    if (!foodEditorState.editingId) return;
    const id = foodEditorState.editingId;
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudFoodMutation(`/api/workspace/foods/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      if (res.handled) return;
      if (!res.ok) {
        if (res.status === 409 && res.data?.code === 'FOOD_ITEM_REFERENCED') {
          foodEditorState.conflict = {
            totalEntries: res.data.totalEntries,
            references: res.data.references || []
          };
          renderFoodEditorSheet(readFoodEditorFormPayload());
          return;
        }
        foodEditorState.error = res.data?.error || 'Không thể xóa thực phẩm.';
        renderFoodEditorSheet(readFoodEditorFormPayload());
        return;
      }
    } else {
      const res = MealFacade.deleteFoodItem(id);
      if (!res.ok) {
        if (res.code === 'FOOD_ITEM_REFERENCED') {
          foodEditorState.conflict = {
            totalEntries: res.totalEntries,
            references: res.references || []
          };
          renderFoodEditorSheet(readFoodEditorFormPayload());
          return;
        }
        foodEditorState.error = res.error || 'Không thể xóa thực phẩm.';
        renderFoodEditorSheet(readFoodEditorFormPayload());
        return;
      }
    }
    await closeTopLayer(document.getElementById('food-editor-dialog'));
    renderCatalogSheet();
    render();
    showToast('Đã xóa thực phẩm khỏi Kho.');
  });

  document.getElementById('btn-food-conflict-replace')?.addEventListener('click', async () => {
    const replaceWithFoodId = document.getElementById('food-replace-select')?.value;
    if (!foodEditorState.editingId || !replaceWithFoodId) return;
    const id = foodEditorState.editingId;
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudFoodMutation(
        `/api/workspace/foods/${encodeURIComponent(id)}?replaceWith=${encodeURIComponent(replaceWithFoodId)}`,
        { method: 'DELETE' }
      );
      if (res.handled) return;
      if (!res.ok) {
        foodEditorState.error = res.data?.error || 'Không thể thay thế và xóa thực phẩm.';
        renderFoodEditorSheet(readFoodEditorFormPayload());
        return;
      }
    } else {
      const res = MealFacade.deleteFoodItem(id, { replaceWithFoodId });
      if (!res.ok) {
        foodEditorState.error = res.error || 'Không thể thay thế và xóa thực phẩm.';
        renderFoodEditorSheet(readFoodEditorFormPayload());
        return;
      }
    }
    await closeTopLayer(document.getElementById('food-editor-dialog'));
    renderCatalogSheet();
    render();
    showToast('Đã thay thế tham chiếu và xóa thực phẩm cũ.');
  });
}

function openFoodEditorSheet(foodId = null) {
  foodEditorState.editingId = foodId;
  foodEditorState.error = '';
  foodEditorState.conflict = null;
  foodEditorState.busy = false;
  renderFoodEditorSheet();
  haptic(8);
  document.getElementById('food-editor-dialog')?.showModal();
}

async function saveFoodEditorSheet() {
  const payload = readFoodEditorFormPayload();
  const isCreate = !foodEditorState.editingId;
  const check = MealFacade.validateFoodItemInput(payload, { partial: false });
  if (!check.ok) {
    foodEditorState.error = check.error;
    renderFoodEditorSheet(payload);
    return;
  }

  foodEditorState.busy = true;
  foodEditorState.error = '';
  const saveBtn = document.getElementById('btn-food-editor-save');
  if (saveBtn) saveBtn.disabled = true;

  try {
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const path = isCreate
        ? '/api/workspace/foods'
        : `/api/workspace/foods/${encodeURIComponent(foodEditorState.editingId)}`;
      const res = await applyCloudFoodMutation(path, {
        method: isCreate ? 'POST' : 'PUT',
        body: JSON.stringify(check.value)
      });
      if (res.handled) return;
      if (!res.ok) {
        foodEditorState.busy = false;
        foodEditorState.error = res.data?.error || 'Không thể lưu thực phẩm.';
        renderFoodEditorSheet(payload);
        return;
      }
    } else {
      const res = isCreate
        ? MealFacade.createFoodItem(check.value)
        : MealFacade.updateFoodItem(foodEditorState.editingId, check.value, { partial: false });
      if (!res.ok) {
        foodEditorState.busy = false;
        foodEditorState.error = res.error || 'Không thể lưu thực phẩm.';
        renderFoodEditorSheet(payload);
        return;
      }
    }

    foodEditorState.busy = false;
    await closeTopLayer(document.getElementById('food-editor-dialog'));
    renderCatalogSheet();
    render();
    showToast(isCreate ? `Đã thêm thực phẩm: ${check.value.name}` : `Đã cập nhật: ${check.value.name}`);
  } catch {
    foodEditorState.busy = false;
    foodEditorState.error = 'Lỗi kết nối máy chủ. Vui lòng thử lại.';
    renderFoodEditorSheet(payload);
  }
}

/* ==========================================================================
   Bottom Sheet 6: Filter & Scope Sheet (Facade)
   ========================================================================== */
function renderTripScopeButtons(trips, activeMode, attrName) {
  const wrapClass = trips.length > 3
    ? 'trip-rail'
    : `segmented segmented--${Math.max(1, trips.length)}`;
  return `
    <div class="${wrapClass}" role="group" aria-label="Chọn đợt đi chợ">
      ${trips.map((tr) => `
        <button ${attrName}="${escapeHtml(tr.id)}" type="button" class="seg-btn ${activeMode === tr.id ? 'is-active' : ''}">${escapeHtml(tr.fullLabel)}</button>
      `).join('')}
    </div>
  `;
}

function renderFilterSheet() {
  const state = MealFacade.getState();
  const vm = MealFacade.getShopViewModel();
  const isTwoTrips = vm.isTripMode;
  const trips = vm.shoppingTrips;
  const firstTripId = trips[0]?.id || 'week';
  const cats = ['Tất cả', ...MealFacade.getShoppingCategories()];
  const stores = ['all', ...MealFacade.getStores().map((s) => s.id)];

  const bodyEl = document.getElementById('filter-dialog-body');
  const prevScroll = bodyEl.scrollTop;

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:16px">
      <div>
        <h1 id="filter-dialog-title" class="sheet-title">Lọc &amp; Chế độ đi chợ</h1>
      </div>

      <div class="form-field">
        <span class="form-label">Tìm nhanh nguyên liệu</span>
        <div class="search-wrap">
          <span class="search-icon">${icon('search')}</span>
          <input id="filter-search-input" class="search-input" type="search" value="${escapeHtml(state.searchQuery)}" placeholder="Ví dụ: ức gà, tôm, cà chua..." aria-label="Tìm nguyên liệu" />
        </div>
      </div>

      <div class="form-field">
        <div class="form-label-row">
          <span class="form-label">Chế độ xem danh sách</span>
          <button id="btn-filter-manage-trips" type="button" class="form-inline-link">Sửa lịch đợt</button>
        </div>
        <div class="segmented segmented--3" role="group" aria-label="Chế độ đi chợ">
          <button data-f-mode="${escapeHtml(firstTripId)}" type="button" class="seg-btn ${isTwoTrips ? 'is-active' : ''}">${trips.length} đợt</button>
          <button data-f-mode="week" type="button" class="seg-btn ${state.shopMode === 'week' ? 'is-active' : ''}">Cả tuần</button>
          <button data-f-mode="day" type="button" class="seg-btn ${state.shopMode === 'day' ? 'is-active' : ''}">Theo ngày</button>
        </div>
        ${isTwoTrips ? `<div style="margin-top:6px">${renderTripScopeButtons(trips, state.shopMode, 'data-f-mode')}</div>` : ''}
        ${state.shopMode === 'day' ? `
          <div class="day-grid-7" style="margin-top:6px" role="group" aria-label="Chọn ngày đi chợ">
            ${vm.days.map((d) => `
              <button data-f-day="${escapeHtml(d.id)}" type="button" class="day-capsule ${state.shopDay === d.id ? 'is-active' : ''}" ${state.shopDay === d.id ? 'aria-current="true"' : ''}>
                <span class="day-capsule-id">${escapeHtml(d.short)}</span>
              </button>
            `).join('')}
          </div>
        ` : ''}
      </div>

      <div class="form-field">
        <div class="form-label-row">
          <span class="form-label">Nơi mua</span>
          <button id="btn-filter-manage-stores" type="button" class="form-inline-link">Quản lý cửa hàng</button>
        </div>
        <div class="filter-pills-wrap">
          ${stores.map((sk) => `
            <button type="button" data-f-store="${escapeHtml(sk)}" class="filter-pill ${state.storeFilter === sk ? 'is-active' : ''}">${escapeHtml(MealFacade.getStoreMeta(sk).short)}</button>
          `).join('')}
        </div>
      </div>

      <div class="form-field">
        <span class="form-label">Nhóm thực phẩm</span>
        <div class="filter-pills-wrap">
          ${cats.map((c) => `
            <button type="button" data-f-cat="${c}" class="filter-pill ${state.shopFilter === c ? 'is-active' : ''}">${c}</button>
          `).join('')}
        </div>
      </div>

      <button id="btn-filter-hide-checked" type="button" class="tools-row" aria-pressed="${state.hideChecked}">
        <span class="tools-row-lead">
          <span class="tools-icon">${icon(state.hideChecked ? 'eye-off' : 'eye')}</span>
          <span class="tools-text">
            <span class="tools-title">Ẩn món đã bỏ giỏ</span>
            <span class="tools-sub">Chỉ hiện các món chưa mua xong</span>
          </span>
        </span>
        <span class="badge ${state.hideChecked ? 'badge--emerald' : 'badge--neutral'}">${state.hideChecked ? 'Đang bật' : 'Tắt'}</span>
      </button>
    </div>
  `;

  bodyEl.scrollTop = prevScroll;

  const applyBtn = document.getElementById('btn-filter-apply');
  if (applyBtn) applyBtn.textContent = `Xem ${vm.filtered.length} món`;

  const searchInput = document.getElementById('filter-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      MealFacade.setSearchQuery(e.target.value);
      const nextVm = MealFacade.getShopViewModel();
      const applyEl = document.getElementById('btn-filter-apply');
      if (applyEl) applyEl.textContent = `Xem ${nextVm.filtered.length} món`;
      render();
    });
  }

  bodyEl.querySelectorAll('[data-f-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      MealFacade.setShopScope(btn.dataset.fMode);
      haptic(6);
      renderFilterSheet();
      render();
    });
  });

  bodyEl.querySelectorAll('[data-f-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      MealFacade.setShopScope('day', btn.dataset.fDay);
      haptic(6);
      renderFilterSheet();
      render();
    });
  });

  bodyEl.querySelectorAll('[data-f-store]').forEach((btn) => {
    btn.addEventListener('click', () => {
      MealFacade.setStoreFilter(btn.dataset.fStore);
      haptic(6);
      renderFilterSheet();
      render();
    });
  });

  bodyEl.querySelectorAll('[data-f-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      MealFacade.setCategoryFilter(btn.dataset.fCat);
      haptic(6);
      renderFilterSheet();
      render();
    });
  });

  document.getElementById('btn-filter-manage-trips')?.addEventListener('click', async () => {
    await closeTopLayer(document.getElementById('filter-dialog'));
    openTripsSheet();
  });

  document.getElementById('btn-filter-manage-stores')?.addEventListener('click', async () => {
    await closeTopLayer(document.getElementById('filter-dialog'));
    openStoresSheet();
  });

  document.getElementById('btn-filter-hide-checked')?.addEventListener('click', () => {
    MealFacade.toggleHideChecked();
    haptic(6);
    renderFilterSheet();
    render();
  });
  wireAllPointerRails(bodyEl);
}

function openFilterSheet() {
  renderFilterSheet();
  haptic(8);
  document.getElementById('filter-dialog')?.showModal();
}

/* ==========================================================================
   Bottom Sheet 7: Tools & Settings Sheet (Facade)
   ========================================================================== */
function renderToolsSheet() {
  const dark = MealFacade.isDark();
  const overrideCount = MealFacade.getOverrideCount();
  const activeTargets = MealFacade.getActiveTargets();
  const meta = MealFacade.getWorkspaceMeta();
  const bodyEl = document.getElementById('tools-dialog-body');
  if (!bodyEl) return;

  const accountSectionHtml = cloudState.enabled ? (
    cloudState.user ? `
      <div class="account-summary-card">
        <div class="account-summary-lead">
          <span class="account-avatar">${escapeHtml((cloudState.user.displayName || cloudState.user.email || 'U').slice(0, 1).toUpperCase())}</span>
          <div style="min-inline-size:0">
            <p class="account-name">${escapeHtml(cloudState.user.displayName || cloudState.user.email)}</p>
            <p class="account-email">${escapeHtml(cloudState.user.email)}${meta?.templateVersion ? ` · Mẫu v${escapeHtml(meta.templateVersion)}` : ''}</p>
          </div>
        </div>
        <button id="btn-tools-logout" type="button" class="filter-pill" style="height:34px;min-block-size:34px;font-size:12px;padding:0 10px;color:var(--tone-rose-ink);gap:4px">
          ${icon('logout')}
          <span>Đăng xuất</span>
        </button>
      </div>
    ` : `
      <button id="btn-tools-auth-open" type="button" class="tools-row">
        <span class="tools-row-lead">
          <span class="tools-icon tools-icon--emerald">${icon('user')}</span>
          <span class="tools-text">
            <span class="tools-title">Đăng nhập / Tạo Personal Workspace</span>
            <span class="tools-sub">Lưu thay đổi lên đám mây &amp; đồng bộ nhiều thiết bị</span>
          </span>
        </span>
        <span class="badge badge--emerald">Chỉ đọc</span>
      </button>
    `
  ) : '';

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:12px">
      <div>
        <h1 id="tools-dialog-title" class="sheet-title">Tiện ích &amp; Cài đặt</h1>
      </div>

      ${accountSectionHtml}

      <div class="tools-list">
        <button id="btn-tools-macro-target" type="button" class="tools-row">
          <span class="tools-row-lead">
            <span class="tools-icon tools-icon--amber">${icon('sliders')}</span>
            <span class="tools-text">
              <span class="tools-title">Mục tiêu Calo &amp; Đạm</span>
              <span class="tools-sub tabular-nums">${activeTargets.kcal.toLocaleString('vi-VN')} kcal · ${fmtNum(activeTargets.p)}g Đạm</span>
            </span>
          </span>
          <span class="tools-row-end">
            ${activeTargets.isCustom ? '<span class="badge badge--emerald">Tùy chỉnh</span>' : ''}
            ${icon('chevron-right')}
          </span>
        </button>

        <button id="btn-tools-catalog" type="button" class="tools-row">
          <span class="tools-row-lead">
            <span class="tools-icon tools-icon--emerald">${icon('database')}</span>
            <span class="tools-text">
              <span class="tools-title">Kho thực phẩm &amp; Bảng giá</span>
              <span class="tools-sub">${MealFacade.getFoodCount()} thực phẩm chuẩn · Chỉnh giá &amp; quy cách</span>
            </span>
          </span>
          <span class="tools-row-end">
            ${overrideCount > 0 ? `<span class="badge badge--amber tabular-nums">${overrideCount} sửa</span>` : ''}
            ${icon('chevron-right')}
          </span>
        </button>

        <button id="btn-tools-stores" type="button" class="tools-row">
          <span class="tools-row-lead">
            <span class="tools-icon tools-icon--purple">${icon('store')}</span>
            <span class="tools-text">
              <span class="tools-title">Nơi mua &amp; Cửa hàng</span>
              <span class="tools-sub">${escapeHtml(MealFacade.getStores().map((s) => s.short).join(' · '))}</span>
            </span>
          </span>
          <span class="tools-row-end">
            <span class="badge badge--neutral tabular-nums">${MealFacade.getStores().length} nơi</span>
            ${icon('chevron-right')}
          </span>
        </button>

        <button id="btn-tools-trips" type="button" class="tools-row">
          <span class="tools-row-lead">
            <span class="tools-icon tools-icon--sky">${icon('calendar')}</span>
            <span class="tools-text">
              <span class="tools-title">Lịch đợt đi chợ</span>
              <span class="tools-sub">${escapeHtml(MealFacade.getShoppingTrips().map((t) => t.fullLabel).join(' · '))}</span>
            </span>
          </span>
          <span class="tools-row-end">
            <span class="badge badge--neutral tabular-nums">${MealFacade.getShoppingTrips().length} đợt</span>
            ${icon('chevron-right')}
          </span>
        </button>

        <button id="btn-tools-template-sync" type="button" class="tools-row">
          <span class="tools-row-lead">
            <span class="tools-icon tools-icon--emerald">${icon('layers')}</span>
            <span class="tools-text">
              <span class="tools-title">Cập nhật &amp; Khôi phục mẫu</span>
              <span class="tools-sub">${escapeHtml(templateSyncState.diff?.hasUpdate ? `Có bản mẫu v${templateSyncState.diff.latestVersion}` : `Đang dùng mẫu v${MealFacade.getTemplateVersion()}`)}</span>
            </span>
          </span>
          <span class="tools-row-end">
            ${templateSyncState.diff?.hasUpdate ? '<span class="badge badge--emerald">Mới</span>' : ''}
            ${icon('chevron-right')}
          </span>
        </button>

        <button id="btn-tools-theme" type="button" class="tools-row">
          <span class="tools-row-lead">
            <span class="tools-icon">${icon(dark ? 'moon' : 'sun')}</span>
            <span class="tools-text">
              <span class="tools-title">Giao diện Sáng / Tối</span>
              <span class="tools-sub">Đang dùng: ${dark ? 'Chế độ tối' : 'Chế độ sáng'}</span>
            </span>
          </span>
          <span class="badge badge--neutral">${dark ? 'Tối' : 'Sáng'}</span>
        </button>

        <button id="btn-tools-onboarding" type="button" class="tools-row">
          <span class="tools-row-lead">
            <span class="tools-icon tools-icon--sky">${icon('bulb')}</span>
            <span class="tools-text">
              <span class="tools-title">Hướng dẫn người mới</span>
              <span class="tools-sub">Hiện lại thẻ bắt đầu 3 bước ở tab Đi chợ</span>
            </span>
          </span>
          ${icon('chevron-right')}
        </button>

        <button id="btn-tools-reset" type="button" class="tools-row tools-row--danger">
          <span class="tools-row-lead">
            <span class="tools-icon tools-icon--rose">${icon('rotate')}</span>
            <span class="tools-text">
              <span class="tools-title">Bắt đầu tuần mới</span>
              <span class="tools-sub">Xóa tick đi chợ &amp; sơ chế, giữ nguyên giá kho</span>
            </span>
          </span>
          ${icon('chevron-right')}
        </button>
      </div>
    </div>
  `;

  const toolsDialog = document.getElementById('tools-dialog');
  document.getElementById('btn-tools-auth-open')?.addEventListener('click', async () => {
    await closeTopLayer(toolsDialog);
    openAuthSheet('Tạo tài khoản hoặc đăng nhập để sở hữu Personal Workspace riêng.', 'login');
  });
  document.getElementById('btn-tools-logout')?.addEventListener('click', async () => {
    await apiRequest('/api/auth/logout', { method: 'POST', body: '{}' }).catch(() => {});
    await closeTopLayer(toolsDialog);
    switchToGuestMode();
    render();
    showToast('Đã đăng xuất. Đang xem System Template ở chế độ chỉ đọc.');
  });
  document.getElementById('btn-tools-macro-target')?.addEventListener('click', async () => {
    await closeTopLayer(toolsDialog);
    openMacroTargetSheet();
  });
  document.getElementById('btn-tools-catalog')?.addEventListener('click', async () => {
    await closeTopLayer(toolsDialog);
    openCatalogSheet();
  });
  document.getElementById('btn-tools-stores')?.addEventListener('click', async () => {
    await closeTopLayer(toolsDialog);
    openStoresSheet();
  });
  document.getElementById('btn-tools-trips')?.addEventListener('click', async () => {
    await closeTopLayer(toolsDialog);
    openTripsSheet();
  });
  document.getElementById('btn-tools-template-sync')?.addEventListener('click', async () => {
    await closeTopLayer(toolsDialog);
    openTemplateSyncSheet();
  });
  document.getElementById('btn-tools-theme')?.addEventListener('click', () => {
    const nextDark = MealFacade.toggleTheme();
    syncAuthenticatedPreference('giao diện');
    applyTheme();
    haptic(8);
    renderToolsSheet();
    showToast(nextDark ? 'Đã bật giao diện tối' : 'Đã bật giao diện sáng');
  });
  document.getElementById('btn-tools-onboarding')?.addEventListener('click', async () => {
    await closeTopLayer(toolsDialog);
    MealFacade.showOnboarding();
    syncAuthenticatedPreference('hướng dẫn');
    render();
    document.getElementById('scroll-viewport')?.scrollTo({ top: 0, behavior: reduceMotion() ? 'instant' : 'smooth' });
  });
  document.getElementById('btn-tools-reset')?.addEventListener('click', async () => {
    if (isGuestMode()) {
      await closeTopLayer(toolsDialog);
      openAuthSheet('Đăng nhập để đặt lại danh sách trong Personal Workspace của bạn.', 'login');
      return;
    }
    if (isOfflineReadOnly()) {
      showToast('Đang ngoại tuyến (chỉ đọc) — Không thể lưu thay đổi lúc này.');
      return;
    }
    await closeTopLayer(toolsDialog);
    haptic(10);
    document.getElementById('reset-dialog')?.showModal();
  });
}

function openToolsSheet() {
  renderToolsSheet();
  haptic(8);
  document.getElementById('tools-dialog')?.showModal();
}

/* ==========================================================================
   Bottom Sheet 13 & 14: Stores Manager & Store Editor
   ========================================================================== */
const STORE_TONE_LABELS = {
  orange: 'Cam',
  emerald: 'Xanh lá',
  sky: 'Xanh dương',
  amber: 'Vàng',
  rose: 'Đỏ hồng',
  purple: 'Tím',
  neutral: 'Trung tính'
};

const storeEditorState = {
  editingId: null,
  selectedTone: 'emerald',
  error: '',
  conflict: null,
  busy: false
};

function renderStoresSheet() {
  const bodyEl = document.getElementById('stores-dialog-body');
  if (!bodyEl) return;
  const stores = MealFacade.getStores();

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:12px">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div style="min-inline-size:0">
          <h1 id="stores-dialog-title" class="sheet-title">Nơi mua &amp; Cửa hàng</h1>
          <p style="font-size:12px;color:var(--app-muted);margin-top:2px">${stores.length} cửa hàng · Sắp xếp thứ tự hiển thị bộ lọc đi chợ</p>
        </div>
        <button id="btn-stores-add" type="button" class="btn-catalog-add">${icon('plus')}<span>Thêm</span></button>
      </div>

      <div class="store-mgr-list">
        ${stores.map((st, idx) => {
          const refs = MealFacade.getStoreReferences(st.id);
          return `
            <div class="store-mgr-card" data-store-mgr-card="${escapeHtml(st.id)}">
              <div class="store-mgr-lead">
                <span class="store-mgr-dot store-dot--${escapeHtml(st.tone)}"></span>
                <div style="min-inline-size:0;display:flex;flex-direction:column;gap:3px">
                  <p style="font-size:14px;font-weight:700;color:var(--app-text);line-height:1.25">${escapeHtml(st.label)}</p>
                  <div style="display:flex;flex-wrap:wrap;gap:5px">
                    <span class="badge badge--${escapeHtml(st.tone)}">${escapeHtml(st.short)}</span>
                    ${st.isLooseWeight ? '<span class="badge badge--sky">Cân lẻ</span>' : '<span class="badge badge--neutral">Theo pack</span>'}
                    <span class="badge badge--neutral tabular-nums">${refs.foodCount} món</span>
                  </div>
                </div>
              </div>
              <div class="store-mgr-actions">
                <button type="button" class="shop-edit-btn" data-store-move-up="${escapeHtml(st.id)}" ${idx === 0 ? 'disabled' : ''} aria-label="Đưa ${escapeHtml(st.short)} lên">${icon('chevron-up')}</button>
                <button type="button" class="shop-edit-btn" data-store-move-down="${escapeHtml(st.id)}" ${idx === stores.length - 1 ? 'disabled' : ''} aria-label="Đưa ${escapeHtml(st.short)} xuống">${icon('chevron-down')}</button>
                <button type="button" class="shop-edit-btn" data-store-edit="${escapeHtml(st.id)}" aria-label="Sửa ${escapeHtml(st.short)}">${icon('edit')}</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  const moveStore = async (storeId, delta) => {
    if (!(await ensureCanEditWorkspace(document.getElementById('stores-dialog'), 'sắp xếp cửa hàng'))) return;
    const list = MealFacade.getStores();
    const idx = list.findIndex((s) => s.id === storeId);
    const nextIdx = idx + delta;
    if (idx < 0 || nextIdx < 0 || nextIdx >= list.length) return;
    const ids = list.map((s) => s.id);
    [ids[idx], ids[nextIdx]] = [ids[nextIdx], ids[idx]];

    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudWorkspaceMutation('/api/workspace/stores/reorder', {
        method: 'PUT',
        body: JSON.stringify({ storeIds: ids })
      }, ['stores-dialog']);
      if (res.handled) return;
      if (!res.ok) {
        showToast(res.data?.error || 'Không thể sắp xếp cửa hàng.');
        return;
      }
    } else {
      const res = MealFacade.reorderStores(ids);
      if (!res.ok) {
        showToast(res.error);
        return;
      }
    }
    haptic(8);
    renderStoresSheet();
    render();
  };

  document.getElementById('btn-stores-add')?.addEventListener('click', async () => {
    if (!(await ensureCanEditWorkspace(document.getElementById('stores-dialog'), 'thêm cửa hàng mới'))) return;
    openStoreEditorSheet(null);
  });

  bodyEl.querySelectorAll('[data-store-edit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!(await ensureCanEditWorkspace(document.getElementById('stores-dialog'), 'chỉnh sửa cửa hàng'))) return;
      openStoreEditorSheet(btn.dataset.storeEdit);
    });
  });

  bodyEl.querySelectorAll('[data-store-move-up]').forEach((btn) => {
    btn.addEventListener('click', () => moveStore(btn.dataset.storeMoveUp, -1));
  });

  bodyEl.querySelectorAll('[data-store-move-down]').forEach((btn) => {
    btn.addEventListener('click', () => moveStore(btn.dataset.storeMoveDown, 1));
  });
}

function openStoresSheet() {
  renderStoresSheet();
  haptic(8);
  document.getElementById('stores-dialog')?.showModal();
}

function readStoreEditorFormPayload() {
  return {
    label: document.getElementById('se-label')?.value || '',
    short: document.getElementById('se-short')?.value || '',
    tone: storeEditorState.selectedTone || 'emerald',
    isLooseWeight: Boolean(document.getElementById('se-loose-weight')?.checked)
  };
}

function renderStoreEditorSheet(overrideValues = null) {
  const bodyEl = document.getElementById('store-editor-body');
  const saveBtn = document.getElementById('btn-store-editor-save');
  if (!bodyEl) return;

  const isCreate = !storeEditorState.editingId;
  const stores = MealFacade.getStores();
  const existing = isCreate ? null : stores.find((s) => s.id === storeEditorState.editingId);
  const vals = overrideValues || (existing ? { ...existing } : {
    label: '',
    short: '',
    tone: 'emerald',
    isLooseWeight: false
  });
  if (!overrideValues) {
    storeEditorState.selectedTone = vals.tone || 'emerald';
  }

  if (saveBtn) {
    saveBtn.disabled = storeEditorState.busy;
    saveBtn.textContent = isCreate ? 'Thêm cửa hàng' : 'Lưu thay đổi';
  }

  const errorHtml = storeEditorState.error ? `
    <div id="store-editor-error" class="auth-reason-card auth-reason-card--error" role="alert">
      ${icon('shield')}
      <span>${escapeHtml(storeEditorState.error)}</span>
    </div>
  ` : '';

  const replaceCandidates = !isCreate ? stores.filter((s) => s.id !== storeEditorState.editingId) : [];
  const conflict = storeEditorState.conflict;
  const conflictHtml = conflict ? `
    <div id="store-delete-conflict" class="food-ref-card" role="alert">
      <div style="font-size:13px;font-weight:700;color:var(--tone-rose-ink)">
        Đang gán cho ${conflict.foodCount} thực phẩm${conflict.adhocCount > 0 ? ` và ${conflict.adhocCount} món mua ngoài` : ''}
      </div>
      ${replaceCandidates.length > 0 ? `
        <div class="form-field">
          <label class="form-label" for="store-replace-select">Chuyển toàn bộ sang cửa hàng khác trước khi xóa:</label>
          <select id="store-replace-select" class="form-select">
            ${replaceCandidates.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.label)}</option>`).join('')}
          </select>
        </div>
        <button id="btn-store-conflict-replace" type="button" class="app-btn-primary" style="height:40px;font-size:13px;background:var(--tone-rose);color:#fff">
          Chuyển &amp; Xóa cửa hàng
        </button>
      ` : ''}
    </div>
  ` : '';

  const isLastStore = !isCreate && stores.length <= 1;

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:12px">
      <div>
        <h1 id="store-editor-title" class="sheet-title">${isCreate ? 'Thêm cửa hàng mới' : 'Chỉnh sửa cửa hàng'}</h1>
        <p style="font-size:12px;color:var(--app-muted);margin-top:2px">Tùy chỉnh tên siêu thị, chợ địa phương, màu nhãn và chế độ cân lẻ.</p>
      </div>

      ${errorHtml}

      <div class="form-field">
        <label class="form-label" for="se-label">Tên đầy đủ *</label>
        <input id="se-label" class="form-input form-input--text" type="text" maxlength="80" value="${escapeHtml(vals.label)}" placeholder="Ví dụ: WinMart+ gần nhà" />
      </div>

      <div class="form-field">
        <label class="form-label" for="se-short">Tên ngắn hiển thị trên nhãn *</label>
        <input id="se-short" class="form-input form-input--text" type="text" maxlength="30" value="${escapeHtml(vals.short)}" placeholder="Ví dụ: WinMart" />
      </div>

      <div class="form-field">
        <span class="form-label">Màu nhận diện</span>
        <div class="tone-picker-grid" role="group" aria-label="Chọn màu cửa hàng">
          ${MealFacade.getStoreTones().map((tone) => {
            const active = storeEditorState.selectedTone === tone;
            return `
              <button type="button" class="tone-swatch-btn ${active ? 'is-active' : ''}" data-pick-store-tone="${escapeHtml(tone)}" aria-label="${escapeHtml(STORE_TONE_LABELS[tone] || tone)}" aria-pressed="${active}">
                <span class="store-mgr-dot store-dot--${escapeHtml(tone)}"></span>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <label class="toggle-switch-row" for="se-loose-weight">
        <span>Mua cân lẻ (tính đúng lượng cần, không làm tròn pack)</span>
        <input id="se-loose-weight" type="checkbox" ${vals.isLooseWeight ? 'checked' : ''} />
      </label>

      ${!isCreate ? `
        <div class="food-editor-danger-zone">
          <button id="btn-store-delete" type="button" class="app-btn-secondary" style="height:42px;font-size:13px;color:var(--tone-rose-ink);gap:6px" ${isLastStore ? 'disabled' : ''}>
            ${icon('trash')}<span>${isLastStore ? 'Không thể xóa cửa hàng cuối cùng' : 'Xóa cửa hàng'}</span>
          </button>
          ${conflictHtml}
        </div>
      ` : ''}
    </div>
  `;

  bodyEl.querySelectorAll('[data-pick-store-tone]').forEach((btn) => {
    btn.addEventListener('click', () => {
      storeEditorState.selectedTone = btn.dataset.pickStoreTone;
      bodyEl.querySelectorAll('[data-pick-store-tone]').forEach((b) => {
        const active = b.dataset.pickStoreTone === storeEditorState.selectedTone;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    });
  });

  const executeStoreDelete = async (replaceWithStoreId = null) => {
    if (!storeEditorState.editingId || storeEditorState.busy) return;
    storeEditorState.busy = true;
    storeEditorState.error = '';

    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const url = replaceWithStoreId
        ? `/api/workspace/stores/${encodeURIComponent(storeEditorState.editingId)}?replaceWith=${encodeURIComponent(replaceWithStoreId)}`
        : `/api/workspace/stores/${encodeURIComponent(storeEditorState.editingId)}`;
      const res = await applyCloudWorkspaceMutation(url, { method: 'DELETE' }, ['store-editor-dialog', 'stores-dialog']);
      storeEditorState.busy = false;
      if (res.handled) return;
      if (!res.ok) {
        if (res.status === 409 && res.data?.code === 'STORE_REFERENCED') {
          storeEditorState.conflict = res.data;
        } else {
          storeEditorState.error = res.data?.error || 'Không thể xóa cửa hàng.';
        }
        renderStoreEditorSheet(readStoreEditorFormPayload());
        return;
      }
    } else {
      const res = MealFacade.deleteStore(storeEditorState.editingId, { replaceWithStoreId });
      storeEditorState.busy = false;
      if (!res.ok) {
        if (res.code === 'STORE_REFERENCED') storeEditorState.conflict = res;
        else storeEditorState.error = res.error || 'Không thể xóa cửa hàng.';
        renderStoreEditorSheet(readStoreEditorFormPayload());
        return;
      }
    }

    storeEditorState.conflict = null;
    await closeTopLayer(document.getElementById('store-editor-dialog'));
    renderStoresSheet();
    render();
    showToast('Đã xóa cửa hàng');
  };

  document.getElementById('btn-store-delete')?.addEventListener('click', () => executeStoreDelete(null));
  document.getElementById('btn-store-conflict-replace')?.addEventListener('click', () => {
    const repId = document.getElementById('store-replace-select')?.value || null;
    executeStoreDelete(repId);
  });
}

function openStoreEditorSheet(storeId = null) {
  storeEditorState.editingId = storeId || null;
  storeEditorState.error = '';
  storeEditorState.conflict = null;
  storeEditorState.busy = false;
  renderStoreEditorSheet(null);
  haptic(8);
  document.getElementById('store-editor-dialog')?.showModal();
}

async function saveStoreEditorSheet() {
  if (storeEditorState.busy) return;
  if (!(await ensureCanEditWorkspace(document.getElementById('store-editor-dialog'), 'lưu cửa hàng'))) return;

  const isCreate = !storeEditorState.editingId;
  const payload = readStoreEditorFormPayload();
  const checked = MealFacade.validateStoreInput(payload, { partial: false });
  if (!checked.ok) {
    storeEditorState.error = checked.error;
    renderStoreEditorSheet(payload);
    return;
  }

  storeEditorState.busy = true;
  storeEditorState.error = '';

  try {
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const path = isCreate
        ? '/api/workspace/stores'
        : `/api/workspace/stores/${encodeURIComponent(storeEditorState.editingId)}`;
      const res = await applyCloudWorkspaceMutation(path, {
        method: isCreate ? 'POST' : 'PUT',
        body: JSON.stringify(checked.value)
      }, ['store-editor-dialog', 'stores-dialog']);
      storeEditorState.busy = false;
      if (res.handled) return;
      if (!res.ok) {
        storeEditorState.error = res.data?.error || 'Không thể lưu cửa hàng.';
        renderStoreEditorSheet(payload);
        return;
      }
    } else {
      const res = isCreate
        ? MealFacade.createStore(checked.value)
        : MealFacade.updateStore(storeEditorState.editingId, checked.value, { partial: false });
      storeEditorState.busy = false;
      if (!res.ok) {
        storeEditorState.error = res.error || 'Không thể lưu cửa hàng.';
        renderStoreEditorSheet(payload);
        return;
      }
    }

    await closeTopLayer(document.getElementById('store-editor-dialog'));
    renderStoresSheet();
    render();
    showToast(isCreate ? `Đã thêm cửa hàng: ${checked.value.short}` : `Đã cập nhật: ${checked.value.short}`);
  } catch {
    storeEditorState.busy = false;
    storeEditorState.error = 'Lỗi kết nối máy chủ. Vui lòng thử lại.';
    renderStoreEditorSheet(payload);
  }
}

/* ==========================================================================
   Bottom Sheet 15: Shopping Trip Schedule Manager
   ========================================================================== */
const tripEditorState = {
  trips: [],
  error: '',
  busy: false
};

function makeTripPreset(count) {
  if (count === 1) {
    return [{ id: 'trip_full', label: 'Cả tuần', days: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] }];
  }
  if (count === 3) {
    return [
      { id: 'trip1', label: 'Đợt 1', days: ['T2', 'T3'] },
      { id: 'trip2', label: 'Đợt 2', days: ['T4', 'T5'] },
      { id: 'trip3', label: 'Đợt 3', days: ['T6', 'T7', 'CN'] }
    ];
  }
  return [
    { id: 'trip1', label: 'Đợt 1', days: ['T2', 'T3', 'T4'] },
    { id: 'trip2', label: 'Đợt 2', days: ['T5', 'T6', 'T7', 'CN'] }
  ];
}

function renderTripsSheet() {
  const bodyEl = document.getElementById('trips-dialog-body');
  const saveBtn = document.getElementById('btn-trips-save');
  if (!bodyEl) return;

  const weekDays = MealFacade.getDays();
  const dayIds = weekDays.map((d) => d.id);
  const idxMap = new Map(dayIds.map((id, i) => [id, i]));
  const trips = tripEditorState.trips;
  const assignedDays = new Set(trips.flatMap((t) => t.days));
  const missingDays = dayIds.filter((d) => !assignedDays.has(d));

  if (saveBtn) {
    saveBtn.disabled = tripEditorState.busy;
  }

  const errorHtml = tripEditorState.error ? `
    <div id="trips-editor-error" class="auth-reason-card auth-reason-card--error" role="alert">
      ${icon('shield')}
      <span>${escapeHtml(tripEditorState.error)}</span>
    </div>
  ` : '';

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:12px">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div style="min-inline-size:0">
          <h1 id="trips-dialog-title" class="sheet-title">Lịch đợt đi chợ</h1>
          <p style="font-size:12px;color:var(--app-muted);margin-top:2px">Chia 7 ngày thành 1–7 đợt. Tồn kho FIFO tự tính lại theo lịch mới.</p>
        </div>
        <button id="btn-trips-add" type="button" class="btn-catalog-add" ${trips.length >= dayIds.length ? 'disabled' : ''}>${icon('plus')}<span>Thêm đợt</span></button>
      </div>

      <div class="trip-preset-row" role="group" aria-label="Mẫu lịch đi chợ nhanh">
        <button type="button" class="filter-pill" data-trip-preset="1">1 đợt (Cả tuần)</button>
        <button type="button" class="filter-pill" data-trip-preset="2">2 đợt (Mặc định)</button>
        <button type="button" class="filter-pill" data-trip-preset="3">3 đợt (2-2-3)</button>
      </div>

      <div class="trip-coverage-bar ${missingDays.length > 0 ? 'is-warning' : ''}">
        <span>${missingDays.length === 0 ? `Đã phủ đủ ${dayIds.length}/${dayIds.length} ngày` : `Còn thiếu ngày: ${escapeHtml(missingDays.join(', '))}`}</span>
        <span class="tabular-nums">${trips.length} đợt</span>
      </div>

      ${errorHtml}

      <div class="trip-editor-list">
        ${trips.map((tr, idx) => `
          <div class="trip-editor-card" data-trip-card="${idx}">
            <div class="trip-editor-head">
              <input class="form-input form-input--text" type="text" maxlength="40" data-trip-label-idx="${idx}" value="${escapeHtml(tr.label)}" placeholder="Tên đợt (vd: Đợt 1)" aria-label="Tên đợt ${idx + 1}" />
              <button type="button" class="shop-edit-btn" data-trip-up="${idx}" ${idx === 0 ? 'disabled' : ''} aria-label="Chuyển đợt lên">${icon('chevron-up')}</button>
              <button type="button" class="shop-edit-btn" data-trip-down="${idx}" ${idx === trips.length - 1 ? 'disabled' : ''} aria-label="Chuyển đợt xuống">${icon('chevron-down')}</button>
              <button type="button" class="shop-edit-btn" data-trip-remove="${idx}" ${trips.length <= 1 ? 'disabled' : ''} aria-label="Xóa đợt" style="color:var(--tone-rose-ink)">${icon('trash')}</button>
            </div>
            <div class="trip-day-grid" role="group" aria-label="Ngày thuộc ${escapeHtml(tr.label)}">
              ${weekDays.map((d) => {
                const active = tr.days.includes(d.id);
                return `<button type="button" class="trip-day-btn ${active ? 'is-active' : ''}" data-trip-day="${escapeHtml(d.id)}" data-trip-idx="${idx}" aria-pressed="${active}">${escapeHtml(d.short)}</button>`;
              }).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  bodyEl.querySelectorAll('[data-trip-label-idx]').forEach((input) => {
    input.addEventListener('input', () => {
      const idx = Number(input.dataset.tripLabelIdx);
      if (tripEditorState.trips[idx]) {
        tripEditorState.trips[idx].label = input.value;
      }
    });
  });

  bodyEl.querySelectorAll('[data-trip-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const count = Number(btn.dataset.tripPreset);
      tripEditorState.trips = makeTripPreset(count);
      tripEditorState.error = '';
      haptic(8);
      renderTripsSheet();
    });
  });

  document.getElementById('btn-trips-add')?.addEventListener('click', () => {
    if (tripEditorState.trips.length >= dayIds.length) return;
    let donorIdx = -1;
    let maxDays = 1;
    tripEditorState.trips.forEach((t, i) => {
      if (t.days.length > maxDays) {
        maxDays = t.days.length;
        donorIdx = i;
      }
    });
    if (donorIdx < 0) return;
    const borrowedDay = tripEditorState.trips[donorIdx].days.pop();
    tripEditorState.trips.push({
      id: `trip_${Date.now().toString(36)}_${tripEditorState.trips.length + 1}`,
      label: `Đợt ${tripEditorState.trips.length + 1}`,
      days: [borrowedDay]
    });
    tripEditorState.error = '';
    haptic(8);
    renderTripsSheet();
  });

  bodyEl.querySelectorAll('[data-trip-up]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.tripUp);
      if (idx <= 0) return;
      [tripEditorState.trips[idx - 1], tripEditorState.trips[idx]] = [tripEditorState.trips[idx], tripEditorState.trips[idx - 1]];
      renderTripsSheet();
    });
  });

  bodyEl.querySelectorAll('[data-trip-down]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.tripDown);
      if (idx >= tripEditorState.trips.length - 1) return;
      [tripEditorState.trips[idx], tripEditorState.trips[idx + 1]] = [tripEditorState.trips[idx + 1], tripEditorState.trips[idx]];
      renderTripsSheet();
    });
  });

  bodyEl.querySelectorAll('[data-trip-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (tripEditorState.trips.length <= 1) return;
      const idx = Number(btn.dataset.tripRemove);
      const [removed] = tripEditorState.trips.splice(idx, 1);
      const target = tripEditorState.trips[Math.max(0, idx - 1)];
      target.days = [...new Set([...target.days, ...removed.days])].sort((a, b) => idxMap.get(a) - idxMap.get(b));
      tripEditorState.error = '';
      renderTripsSheet();
    });
  });

  bodyEl.querySelectorAll('[data-trip-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.tripIdx);
      const dayId = btn.dataset.tripDay;
      const target = tripEditorState.trips[idx];
      if (!target) return;
      if (target.days.includes(dayId)) return; // tap another trip's day to reassign here
      for (const t of tripEditorState.trips) {
        t.days = t.days.filter((d) => d !== dayId);
      }
      target.days.push(dayId);
      target.days.sort((a, b) => idxMap.get(a) - idxMap.get(b));
      tripEditorState.error = '';
      haptic(6);
      renderTripsSheet();
    });
  });
}

function openTripsSheet() {
  tripEditorState.trips = MealFacade.getShoppingTrips().map((t) => ({
    id: t.id,
    label: t.label,
    days: [...(t.days || [])]
  }));
  tripEditorState.error = '';
  tripEditorState.busy = false;
  renderTripsSheet();
  haptic(8);
  document.getElementById('trips-dialog')?.showModal();
}

async function saveTripsSheet() {
  if (tripEditorState.busy) return;
  if (!(await ensureCanEditWorkspace(document.getElementById('trips-dialog'), 'lưu lịch đợt đi chợ'))) return;

  const payload = tripEditorState.trips.map((t) => ({
    id: t.id,
    label: (t.label || '').trim(),
    days: [...t.days]
  }));

  const checked = MealFacade.validateShoppingTrips(payload);
  if (!checked.ok) {
    tripEditorState.error = checked.error;
    renderTripsSheet();
    return;
  }

  tripEditorState.busy = true;
  tripEditorState.error = '';

  try {
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudWorkspaceMutation('/api/workspace/shopping-trips', {
        method: 'PUT',
        body: JSON.stringify({ trips: payload })
      }, ['trips-dialog']);
      tripEditorState.busy = false;
      if (res.handled) return;
      if (!res.ok) {
        tripEditorState.error = res.data?.error || 'Không thể lưu lịch đi chợ.';
        renderTripsSheet();
        return;
      }
    } else {
      const res = MealFacade.saveShoppingTrips(payload);
      tripEditorState.busy = false;
      if (!res.ok) {
        tripEditorState.error = res.error || 'Không thể lưu lịch đi chợ.';
        renderTripsSheet();
        return;
      }
    }

    await closeTopLayer(document.getElementById('trips-dialog'));
    render();
    showToast(`Đã lưu lịch ${payload.length} đợt đi chợ`);
  } catch {
    tripEditorState.busy = false;
    tripEditorState.error = 'Lỗi kết nối máy chủ. Vui lòng thử lại.';
    renderTripsSheet();
  }
}

/* ==========================================================================
   Bottom Sheet 8: Editorial Article Reader (Facade)
   ========================================================================== */
function openArticleSheet(articleId) {
  const art = MealFacade.getArticleDetail(articleId);
  if (!art) return;

  const bodyEl = document.getElementById('article-dialog-body');
  bodyEl.scrollTop = 0;
  bodyEl.innerHTML = `
    <div class="meal-hero meal-hero--sheet">
      <img src="${art.img}" alt="${escapeHtml(art.title)}" width="640" height="400" />
      <div class="meal-hero-shade"></div>
      <div class="meal-hero-top">
        <span class="glass-pill">${escapeHtml(art.category)}</span>
      </div>
      <div class="meal-hero-bottom">
        <h1 id="article-dialog-title" class="meal-hero-title">${escapeHtml(art.title)}</h1>
      </div>
    </div>
    <div class="sheet-form-wrap" style="gap:16px">
      <p class="mag-article-copy" style="font-size:14.5px;color:var(--app-text-secondary)">${escapeHtml(art.lead)}</p>
      <div>
        <p class="mag-subhead">Lợi ích chính</p>
        <ul class="bullet-list">
          ${art.benefits.map((b) => `<li class="bullet-item"><span class="bullet-dot" style="background:var(--tone-${art.tone}, var(--app-accent))"></span><span>${escapeHtml(b)}</span></li>`).join('')}
        </ul>
      </div>
      <div>
        <p class="mag-subhead">Thực phẩm giàu dưỡng chất</p>
        <div class="mag-sources">
          ${art.sources.map((src) => `<span class="mag-source-pill">${escapeHtml(src)}</span>`).join('')}
        </div>
      </div>
      <div class="mag-tip">
        ${icon('bulb')}
        <span>${escapeHtml(art.tip)}</span>
      </div>
    </div>
  `;
  haptic(8);
  document.getElementById('article-dialog')?.showModal();
}

/* ==========================================================================
   Bottom Sheet 9: Menu Theme Picker (4 Non-Sequential Themed Menus)
   ========================================================================== */
function renderMenuThemeRail() {
  const active = MealFacade.getActivePreset();
  const presets = MealFacade.getMenuPresets();
  return `
    <section class="menu-theme-wrap stagger-in" style="--i:0" aria-label="Chọn menu thực đơn">
      <div class="menu-theme-head">
        <span class="micro-label">Menu thực đơn</span>
        <button type="button" data-open-menu-picker class="menu-theme-compare-btn" aria-label="Quản lý và so sánh ${presets.length} bộ thực đơn">
          ${icon('layers')}
          <span>Quản lý (${presets.length})</span>
        </button>
      </div>
      <div class="menu-theme-rail" role="group" aria-label="Danh sách menu">
        ${presets.map((p) => `
          <button type="button" data-select-menu="${escapeHtml(p.id)}" class="menu-theme-pill ${p.id === active.id ? 'is-active' : ''}" aria-pressed="${p.id === active.id}">
            <span>${escapeHtml(p.name)}</span>
          </button>
        `).join('')}
      </div>
    </section>
  `;
}

function renderMenuPickerSheet() {
  const presets = MealFacade.getMenuPresets();
  const active = MealFacade.getActivePreset();
  const bodyEl = document.getElementById('menu-picker-body');
  if (!bodyEl) return;

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:14px">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div style="min-inline-size:0">
          <h1 id="menu-picker-title" class="sheet-title">Bộ thực đơn (${presets.length})</h1>
          <p style="font-size:12px;color:var(--app-muted);margin-top:2px">Tạo mới, nhân bản hoặc chỉnh sửa thực đơn tuần của riêng bạn.</p>
        </div>
        <button id="btn-menu-plan-add" type="button" class="btn-catalog-add">${icon('plus')}<span>Tạo mới</span></button>
      </div>
      <div class="menu-preset-list">
        ${presets.map((p) => {
          const st = MealFacade.getPresetStats(p);
          const isActive = p.id === active.id;
          return `
            <div class="menu-preset-wrap">
              <button type="button" data-pick-menu="${escapeHtml(p.id)}" class="menu-preset-card ${isActive ? 'is-active' : ''}">
                <div class="menu-preset-media">
                  ${p.heroImg
                    ? `<img src="${escapeHtml(p.heroImg)}" alt="${escapeHtml(p.fullName)}" width="76" height="76" loading="lazy" />`
                    : `<span class="menu-preset-icon-placeholder" aria-hidden="true">${icon('utensils')}</span>`}
                </div>
                <div class="menu-preset-body">
                  <div class="menu-preset-head">
                    <h2 class="menu-preset-title">${escapeHtml(p.fullName)}</h2>
                    ${isActive ? '<span class="badge badge--emerald">Đang dùng</span>' : ''}
                  </div>
                  ${p.subtitle ? `<p class="menu-preset-sub">${escapeHtml(p.subtitle)}</p>` : ''}
                  <div class="menu-preset-meta tabular-nums">
                    <span>${st.itemCount} món · ${fmtVnd(st.weeklyTotal)}</span>
                    <span>~${st.avgKcal} kcal/ngày</span>
                  </div>
                  ${(p.highlights || []).length > 0 ? `
                    <div class="menu-preset-tags">
                      ${p.highlights.slice(0, 3).map((h) => `<span class="menu-preset-tag">${escapeHtml(h)}</span>`).join('')}
                    </div>
                  ` : ''}
                </div>
              </button>
              <div class="menu-preset-actions">
                <button type="button" class="filter-pill" style="height:32px;min-block-size:32px;font-size:11.5px;padding:0 10px;gap:4px" data-menu-duplicate="${escapeHtml(p.id)}">${icon('copy')}<span>Nhân bản</span></button>
                <button type="button" class="filter-pill" style="height:32px;min-block-size:32px;font-size:11.5px;padding:0 10px;gap:4px" data-menu-edit="${escapeHtml(p.id)}">${icon('edit')}<span>Sửa</span></button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  const dialog = document.getElementById('menu-picker-dialog');
  document.getElementById('btn-menu-plan-add')?.addEventListener('click', async () => {
    if (!(await ensureCanEditWorkspace(dialog, 'tạo bộ thực đơn mới'))) return;
    openMenuPlanEditorSheet(null);
  });

  bodyEl.querySelectorAll('[data-menu-duplicate]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!(await ensureCanEditWorkspace(dialog, 'nhân bản bộ thực đơn'))) return;
      const srcId = btn.dataset.menuDuplicate;
      if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
        const res = await applyCloudWorkspaceMutation(
          `/api/workspace/menu-plans/${encodeURIComponent(srcId)}/duplicate`,
          { method: 'POST', body: '{}' },
          ['menu-picker-dialog']
        );
        if (res.handled) return;
        if (!res.ok) { showToast(res.data?.error || 'Không thể nhân bản thực đơn.'); return; }
      } else {
        const res = MealFacade.duplicateMenuPlan(srcId);
        if (!res.ok) { showToast(res.error); return; }
      }
      haptic(8);
      renderMenuPickerSheet();
      render();
      showToast('Đã nhân bản bộ thực đơn');
    });
  });

  bodyEl.querySelectorAll('[data-menu-edit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!(await ensureCanEditWorkspace(dialog, 'chỉnh sửa bộ thực đơn'))) return;
      openMenuPlanEditorSheet(btn.dataset.menuEdit);
    });
  });

  bodyEl.querySelectorAll('[data-pick-menu]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.pickMenu;
      MealFacade.setActiveMenu(id);
      syncAuthenticatedPreference('thực đơn đang chọn');
      await closeTopLayer(dialog);
      render();
      if (!isOfflineReadOnly()) {
        const chosen = MealFacade.getActivePreset();
        showToast(`Đã chuyển sang bộ: ${chosen.fullName}`);
      }
    });
  });
}

function openMenuPickerSheet() {
  renderMenuPickerSheet();
  haptic(8);
  document.getElementById('menu-picker-dialog')?.showModal();
}

/* ==========================================================================
   Bottom Sheet 16: Menu Plan Editor (Create Blank / Edit / Delete)
   ========================================================================== */
const menuPlanEditorState = { editingId: null, error: '', busy: false };

function renderMenuPlanEditorSheet(overrideValues = null) {
  const bodyEl = document.getElementById('menu-plan-editor-body');
  const saveBtn = document.getElementById('btn-menu-plan-editor-save');
  if (!bodyEl) return;

  const isCreate = !menuPlanEditorState.editingId;
  const presets = MealFacade.getMenuPresets();
  const existing = isCreate ? null : presets.find((p) => p.id === menuPlanEditorState.editingId);
  const vals = overrideValues || (existing ? {
    name: existing.name || '',
    fullName: existing.fullName || '',
    subtitle: existing.subtitle || '',
    tone: existing.tone || 'emerald',
    heroImg: existing.heroImg || '',
    highlights: (existing.highlights || []).join(', ')
  } : {
    name: '',
    fullName: '',
    subtitle: '',
    tone: 'emerald',
    heroImg: '',
    highlights: ''
  });

  if (saveBtn) {
    saveBtn.disabled = menuPlanEditorState.busy;
    saveBtn.textContent = isCreate ? 'Tạo thực đơn trống' : 'Lưu thay đổi';
  }
  const isLastPlan = !isCreate && presets.length <= 1;

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:12px">
      <div>
        <h1 id="menu-plan-editor-title" class="sheet-title">${isCreate ? 'Tạo bộ thực đơn mới' : 'Chỉnh sửa bộ thực đơn'}</h1>
        <p style="font-size:12px;color:var(--app-muted);margin-top:2px">${isCreate ? 'Tạo khung 7 ngày trống để bạn tự thêm bữa ăn.' : 'Cập nhật tên gọi và mô tả hiển thị.'}</p>
      </div>
      ${menuPlanEditorState.error ? `<div class="auth-reason-card auth-reason-card--error" role="alert">${icon('shield')}<span>${escapeHtml(menuPlanEditorState.error)}</span></div>` : ''}
      <div class="form-field">
        <label class="form-label" for="mpe-name">Tên ngắn *</label>
        <input id="mpe-name" class="form-input form-input--text" type="text" maxlength="40" value="${escapeHtml(vals.name)}" placeholder="Ví dụ: Thực đơn chay" />
      </div>
      <div class="form-field">
        <label class="form-label" for="mpe-fullname">Tên đầy đủ</label>
        <input id="mpe-fullname" class="form-input form-input--text" type="text" maxlength="80" value="${escapeHtml(vals.fullName)}" placeholder="Để trống sẽ dùng tên ngắn" />
      </div>
      <div class="form-field">
        <label class="form-label" for="mpe-subtitle">Mô tả ngắn</label>
        <input id="mpe-subtitle" class="form-input form-input--text" type="text" maxlength="160" value="${escapeHtml(vals.subtitle)}" placeholder="Ví dụ: Gọn nhẹ, nhiều đạm thực vật" />
      </div>
      <div class="form-field">
        <label class="form-label" for="mpe-highlights">Nhãn nổi bật (phân cách bằng dấu phẩy)</label>
        <input id="mpe-highlights" class="form-input form-input--text" type="text" value="${escapeHtml(vals.highlights)}" placeholder="Ví dụ: Dễ nấu, Tiết kiệm" />
      </div>
      ${!isCreate ? `
        <div class="food-editor-danger-zone">
          <button id="btn-menu-plan-delete" type="button" class="app-btn-secondary" style="height:42px;font-size:13px;color:var(--tone-rose-ink);gap:6px" ${isLastPlan ? 'disabled' : ''}>
            ${icon('trash')}<span>${isLastPlan ? 'Không thể xóa bộ thực đơn cuối cùng' : 'Xóa bộ thực đơn'}</span>
          </button>
        </div>
      ` : ''}
    </div>
  `;

  document.getElementById('btn-menu-plan-delete')?.addEventListener('click', async () => {
    if (!menuPlanEditorState.editingId || menuPlanEditorState.busy) return;
    menuPlanEditorState.busy = true;
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudWorkspaceMutation(
        `/api/workspace/menu-plans/${encodeURIComponent(menuPlanEditorState.editingId)}`,
        { method: 'DELETE' },
        ['menu-plan-editor-dialog', 'menu-picker-dialog']
      );
      menuPlanEditorState.busy = false;
      if (res.handled) return;
      if (!res.ok) {
        menuPlanEditorState.error = res.data?.error || 'Không thể xóa bộ thực đơn.';
        renderMenuPlanEditorSheet();
        return;
      }
    } else {
      const res = MealFacade.deleteMenuPlan(menuPlanEditorState.editingId);
      menuPlanEditorState.busy = false;
      if (!res.ok) {
        menuPlanEditorState.error = res.error;
        renderMenuPlanEditorSheet();
        return;
      }
    }
    await closeTopLayer(document.getElementById('menu-plan-editor-dialog'));
    renderMenuPickerSheet();
    render();
    showToast('Đã xóa bộ thực đơn');
  });
}

function openMenuPlanEditorSheet(planId = null) {
  menuPlanEditorState.editingId = planId || null;
  menuPlanEditorState.error = '';
  menuPlanEditorState.busy = false;
  renderMenuPlanEditorSheet(null);
  haptic(8);
  document.getElementById('menu-plan-editor-dialog')?.showModal();
}

async function saveMenuPlanEditorSheet() {
  if (menuPlanEditorState.busy) return;
  if (!(await ensureCanEditWorkspace(document.getElementById('menu-plan-editor-dialog'), 'lưu bộ thực đơn'))) return;
  const isCreate = !menuPlanEditorState.editingId;
  const name = document.getElementById('mpe-name')?.value || '';
  const fullName = document.getElementById('mpe-fullname')?.value || '';
  const subtitle = document.getElementById('mpe-subtitle')?.value || '';
  const highlightsRaw = document.getElementById('mpe-highlights')?.value || '';
  const highlights = highlightsRaw.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6);
  const existing = isCreate ? null : MealFacade.getMenuPresets().find((p) => p.id === menuPlanEditorState.editingId);
  const payload = {
    name,
    fullName: fullName || name,
    subtitle,
    tone: existing?.tone || 'emerald',
    heroImg: existing?.heroImg || '',
    highlights
  };
  const checked = MealFacade.validateMenuPlanInput(payload);
  if (!checked.ok) {
    menuPlanEditorState.error = checked.error;
    renderMenuPlanEditorSheet({ ...payload, highlights: highlightsRaw });
    return;
  }

  menuPlanEditorState.busy = true;
  let createdId = null;
  if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
    const path = isCreate
      ? '/api/workspace/menu-plans'
      : `/api/workspace/menu-plans/${encodeURIComponent(menuPlanEditorState.editingId)}`;
    const res = await applyCloudWorkspaceMutation(path, {
      method: isCreate ? 'POST' : 'PUT',
      body: JSON.stringify(checked.value)
    }, ['menu-plan-editor-dialog', 'menu-picker-dialog']);
    menuPlanEditorState.busy = false;
    if (res.handled) return;
    if (!res.ok) {
      menuPlanEditorState.error = res.data?.error || 'Không thể lưu bộ thực đơn.';
      renderMenuPlanEditorSheet({ ...payload, highlights: highlightsRaw });
      return;
    }
    createdId = res.data?.menuPlan?.id || null;
  } else {
    const res = isCreate
      ? MealFacade.createMenuPlan(checked.value)
      : MealFacade.updateMenuPlan(menuPlanEditorState.editingId, checked.value);
    menuPlanEditorState.busy = false;
    if (!res.ok) {
      menuPlanEditorState.error = res.error;
      renderMenuPlanEditorSheet({ ...payload, highlights: highlightsRaw });
      return;
    }
    createdId = res.menuPlan?.id || null;
  }

  if (isCreate && createdId) {
    MealFacade.setActiveMenu(createdId);
    syncAuthenticatedPreference('thực đơn đang chọn');
  }
  await closeTopLayer(document.getElementById('menu-plan-editor-dialog'));
  renderMenuPickerSheet();
  render();
  showToast(isCreate ? `Đã tạo bộ thực đơn: ${checked.value.name}` : `Đã cập nhật: ${checked.value.name}`);
}

/* ==========================================================================
   Bottom Sheet 17: Meal Editor (Create / Edit / Move / Swap / Delete)
   ========================================================================== */
const mealEditorState = { planId: null, mealId: null, dayId: 'T2', selectedImgKey: '', error: '', busy: false };

function renderMealEditorSheet(overrideValues = null) {
  const bodyEl = document.getElementById('meal-editor-body');
  const saveBtn = document.getElementById('btn-meal-editor-save');
  if (!bodyEl) return;

  const isCreate = !mealEditorState.mealId;
  const plan = MealFacade.getMenuPresets().find((p) => p.id === mealEditorState.planId) || MealFacade.getActivePreset();
  let existingMeal = null;
  let existingDayId = mealEditorState.dayId || 'T2';
  if (!isCreate) {
    for (const d of plan.mealPlan) {
      const found = d.meals.find((m) => m.id === mealEditorState.mealId);
      if (found) { existingMeal = found; existingDayId = d.id; break; }
    }
  }
  const vals = overrideValues || (existingMeal ? {
    dayId: existingDayId,
    type: existingMeal.type || 'Trưa',
    title: existingMeal.title || '',
    method: existingMeal.method || '',
    imgKey: existingMeal.imgKey || ''
  } : {
    dayId: mealEditorState.dayId || 'T2',
    type: 'Trưa',
    title: '',
    method: '',
    imgKey: ''
  });
  if (!overrideValues) mealEditorState.selectedImgKey = vals.imgKey || '';

  if (saveBtn) {
    saveBtn.disabled = mealEditorState.busy;
    saveBtn.textContent = isCreate ? 'Thêm bữa ăn' : 'Lưu bữa ăn';
  }

  const swapCandidates = !isCreate
    ? plan.mealPlan.flatMap((d) => d.meals.filter((m) => m.id !== mealEditorState.mealId).map((m) => ({
        id: m.id,
        label: `${d.short} · ${m.type}: ${m.title}`
      })))
    : [];

  const imgOptions = MealFacade.getBuiltInMealImages().slice(0, 25);

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:12px">
      <div>
        <h1 id="meal-editor-title" class="sheet-title">${isCreate ? 'Thêm bữa ăn mới' : 'Chỉnh sửa bữa ăn'}</h1>
        <p style="font-size:12px;color:var(--app-muted);margin-top:2px">Cập nhật tên món, buổi ăn, ngày áp dụng hoặc hoán đổi giữa các ngày.</p>
      </div>
      ${mealEditorState.error ? `<div class="auth-reason-card auth-reason-card--error" role="alert">${icon('shield')}<span>${escapeHtml(mealEditorState.error)}</span></div>` : ''}
      <div class="form-grid-2">
        <div class="form-field">
          <label class="form-label" for="ml-day">Ngày</label>
          <select id="ml-day" class="form-select">
            ${MealFacade.getDays().map((d) => `<option value="${escapeHtml(d.id)}" ${vals.dayId === d.id ? 'selected' : ''}>${escapeHtml(d.label)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="ml-type">Buổi *</label>
          <input id="ml-type" class="form-input form-input--text" type="text" maxlength="24" value="${escapeHtml(vals.type)}" placeholder="Sáng, Trưa, Tối..." />
        </div>
      </div>
      <div class="form-field">
        <label class="form-label" for="ml-title">Tên bữa ăn *</label>
        <input id="ml-title" class="form-input form-input--text" type="text" maxlength="100" value="${escapeHtml(vals.title)}" placeholder="Ví dụ: Cơm gà xé rau luộc" />
      </div>
      <div class="form-field">
        <label class="form-label" for="ml-method">Cách chế biến / Ghi chú</label>
        <input id="ml-method" class="form-input form-input--text" type="text" maxlength="80" value="${escapeHtml(vals.method)}" placeholder="Ví dụ: Hấp, áp chảo 10 phút" />
      </div>
      <div class="form-field">
        <span class="form-label">Ảnh minh họa có sẵn</span>
        <div class="media-picker-grid" role="group" aria-label="Chọn ảnh bữa ăn">
          ${imgOptions.map((opt) => {
            const active = mealEditorState.selectedImgKey === opt.key;
            return `
              <button type="button" class="media-picker-opt ${active ? 'is-active' : ''}" data-pick-meal-img="${escapeHtml(opt.key)}" aria-pressed="${active}">
                ${opt.img ? `<img src="${escapeHtml(opt.img)}" alt="${escapeHtml(opt.label)}" width="56" height="56" loading="lazy" />` : icon('utensils')}
              </button>
            `;
          }).join('')}
        </div>
      </div>
      ${!isCreate && swapCandidates.length > 0 ? `
        <div class="meal-entry-add-box">
          <span class="micro-label">Hoán đổi với bữa ăn khác</span>
          <select id="ml-swap-target" class="form-select">
            ${swapCandidates.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`).join('')}
          </select>
          <button id="btn-meal-swap-exec" type="button" class="app-btn-secondary" style="height:38px;font-size:12.5px;gap:5px">${icon('swap')}<span>Hoán đổi ngay</span></button>
        </div>
      ` : ''}
      ${!isCreate ? `
        <div class="food-editor-danger-zone">
          <button id="btn-meal-editor-delete" type="button" class="app-btn-secondary" style="height:42px;font-size:13px;color:var(--tone-rose-ink);gap:6px">${icon('trash')}<span>Xóa bữa ăn</span></button>
        </div>
      ` : ''}
    </div>
  `;

  bodyEl.querySelectorAll('[data-pick-meal-img]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mealEditorState.selectedImgKey = btn.dataset.pickMealImg;
      bodyEl.querySelectorAll('[data-pick-meal-img]').forEach((b) => {
        const active = b.dataset.pickMealImg === mealEditorState.selectedImgKey;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    });
  });

  document.getElementById('btn-meal-swap-exec')?.addEventListener('click', async () => {
    const targetId = document.getElementById('ml-swap-target')?.value;
    if (!targetId) return;
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudWorkspaceMutation(
        `/api/workspace/menu-plans/${encodeURIComponent(plan.id)}/meals/swap`,
        { method: 'POST', body: JSON.stringify({ mealIdA: mealEditorState.mealId, mealIdB: targetId }) },
        ['meal-editor-dialog']
      );
      if (res.handled) return;
      if (!res.ok) { showToast(res.data?.error || 'Không thể hoán đổi bữa ăn.'); return; }
    } else {
      const res = MealFacade.swapMeals(plan.id, mealEditorState.mealId, targetId);
      if (!res.ok) { showToast(res.error); return; }
    }
    await closeTopLayer(document.getElementById('meal-editor-dialog'));
    render();
    showToast('Đã hoán đổi hai bữa ăn');
  });

  document.getElementById('btn-meal-editor-delete')?.addEventListener('click', async () => {
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudWorkspaceMutation(
        `/api/workspace/menu-plans/${encodeURIComponent(plan.id)}/meals/${encodeURIComponent(mealEditorState.mealId)}`,
        { method: 'DELETE' },
        ['meal-editor-dialog']
      );
      if (res.handled) return;
      if (!res.ok) { showToast(res.data?.error || 'Không thể xóa bữa ăn.'); return; }
    } else {
      const res = MealFacade.deleteMeal(plan.id, mealEditorState.mealId);
      if (!res.ok) { showToast(res.error); return; }
    }
    await closeTopLayer(document.getElementById('meal-editor-dialog'));
    render();
    showToast('Đã xóa bữa ăn');
  });
}

function openMealEditorSheet(planId, dayId, mealId = null) {
  mealEditorState.planId = planId;
  mealEditorState.dayId = dayId;
  mealEditorState.mealId = mealId || null;
  mealEditorState.error = '';
  mealEditorState.busy = false;
  renderMealEditorSheet(null);
  haptic(8);
  document.getElementById('meal-editor-dialog')?.showModal();
}

async function saveMealEditorSheet() {
  if (mealEditorState.busy) return;
  if (!(await ensureCanEditWorkspace(document.getElementById('meal-editor-dialog'), 'lưu bữa ăn'))) return;
  const isCreate = !mealEditorState.mealId;
  const payload = {
    dayId: document.getElementById('ml-day')?.value || mealEditorState.dayId,
    type: document.getElementById('ml-type')?.value || '',
    title: document.getElementById('ml-title')?.value || '',
    method: document.getElementById('ml-method')?.value || '',
    imgKey: mealEditorState.selectedImgKey || ''
  };
  const checked = MealFacade.validateMealInput(payload);
  if (!checked.ok) {
    mealEditorState.error = checked.error;
    renderMealEditorSheet(payload);
    return;
  }
  mealEditorState.busy = true;
  if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
    const path = isCreate
      ? `/api/workspace/menu-plans/${encodeURIComponent(mealEditorState.planId)}/meals`
      : `/api/workspace/menu-plans/${encodeURIComponent(mealEditorState.planId)}/meals/${encodeURIComponent(mealEditorState.mealId)}`;
    const res = await applyCloudWorkspaceMutation(path, {
      method: isCreate ? 'POST' : 'PUT',
      body: JSON.stringify(checked.value)
    }, ['meal-editor-dialog']);
    mealEditorState.busy = false;
    if (res.handled) return;
    if (!res.ok) {
      mealEditorState.error = res.data?.error || 'Không thể lưu bữa ăn.';
      renderMealEditorSheet(payload);
      return;
    }
  } else {
    const res = isCreate
      ? MealFacade.createMeal(mealEditorState.planId, checked.value)
      : MealFacade.updateMeal(mealEditorState.planId, mealEditorState.mealId, checked.value);
    mealEditorState.busy = false;
    if (!res.ok) {
      mealEditorState.error = res.error;
      renderMealEditorSheet(payload);
      return;
    }
  }
  MealFacade.setActiveDay(checked.value.dayId);
  await closeTopLayer(document.getElementById('meal-editor-dialog'));
  render();
  showToast(isCreate ? `Đã thêm bữa: ${checked.value.title}` : `Đã cập nhật: ${checked.value.title}`);
}

/* ==========================================================================
   Bottom Sheet 10: Custom Calorie & Protein Target (Auto-Balanced Carb/Fat)
   ========================================================================== */
function renderMacroLivePreview(rawKcal, rawP) {
  const previewEl = document.getElementById('macro-live-preview');
  const saveBtn = document.getElementById('btn-macro-target-save');
  const scaleBtn = document.getElementById('btn-macro-target-scale');
  if (!previewEl) return;

  const preview = MealFacade.previewCustomTargets(rawKcal, rawP);
  if (!preview.valid) {
    if (saveBtn) saveBtn.disabled = true;
    if (scaleBtn) scaleBtn.disabled = true;
    previewEl.innerHTML = `
      <div class="macro-notice-banner macro-notice-banner--rose" role="alert">
        <span class="macro-notice-icon">${icon('shield')}</span>
        <span>${escapeHtml(preview.error)}</span>
      </div>
    `;
    return;
  }

  if (saveBtn) saveBtn.disabled = false;
  if (scaleBtn) scaleBtn.disabled = preview.changedCount === 0;
  const deltaCost = preview.budgetDelta ?? (preview.weeklyTotal - preview.baseWeeklyTotal);
  const costDeltaText = Math.abs(deltaCost) < 1000
    ? 'Tương đương hiện tại'
    : `${deltaCost > 0 ? '+' : '−'}${fmtVnd(Math.abs(deltaCost))}/tuần so với hiện tại`;

  const changesHtml = preview.changedCount > 0 ? `
    <div id="macro-scale-changes" class="bento-card bento-card--warm" style="padding:10px 12px;box-shadow:none">
      <p class="micro-label" style="color:var(--app-text)">Dự kiến chỉnh ${preview.changedCount} dòng nguyên liệu</p>
      <ul class="macro-changes-list tabular-nums">
        ${preview.changes.slice(0, 12).map((ch) => `<li><strong>${escapeHtml(ch.foodName)}</strong> (${escapeHtml(ch.dayId)}): ${fmtNum(ch.oldQty)}${escapeHtml(ch.unit)} → <strong>${fmtNum(ch.newQty)}${escapeHtml(ch.unit)}</strong></li>`).join('')}
        ${preview.changes.length > 12 ? `<li>...và ${preview.changes.length - 12} nguyên liệu khác</li>` : ''}
      </ul>
    </div>
  ` : '';

  const constrainedHtml = preview.isConstrained ? `
    <div class="macro-notice-banner macro-notice-banner--amber" role="status">
      <span class="macro-notice-icon">${icon('bulb')}</span>
      <span>Khẩu phần sẽ được điều chỉnh ở mức gần mục tiêu nhất có thể.</span>
    </div>
  ` : '';

  previewEl.innerHTML = `
    <div class="macro-preview-card">
      <div class="macro-preview-head">
        <span class="micro-label" style="color:var(--app-accent-ink)">Phân bổ mục tiêu (không tự đổi thực đơn)</span>
        <span class="badge ${preview.isDefault ? 'badge--neutral' : 'badge--emerald'} tabular-nums">${preview.isDefault ? 'Mặc định' : `${preview.kcal.toLocaleString('vi-VN')} kcal`}</span>
      </div>

      <div class="macro-ratio-bar" role="img" aria-label="Tỷ lệ Đạm ${preview.pPct}%, Carb ${preview.cPct}%, Fat ${preview.fPct}%">
        <span style="width:${preview.pPct}%;background:var(--tone-amber)"></span>
        <span style="width:${preview.cPct}%;background:var(--tone-sky)"></span>
        <span style="width:${preview.fPct}%;background:var(--tone-rose)"></span>
      </div>

      <div class="bento-grid-3">
        <div class="macro-preview-tile macro-preview-tile--amber">
          <span class="micro-label" style="color:var(--tone-amber-ink)">Đạm</span>
          <strong class="tabular-nums">${preview.p}g</strong>
          <span class="macro-preview-pct tabular-nums">${preview.pPct}% kcal</span>
        </div>
        <div class="macro-preview-tile macro-preview-tile--sky">
          <span class="micro-label" style="color:var(--tone-sky-ink)">Carb</span>
          <strong class="tabular-nums">${preview.c}g</strong>
          <span class="macro-preview-pct tabular-nums">${preview.cPct}% kcal</span>
        </div>
        <div class="macro-preview-tile macro-preview-tile--rose">
          <span class="micro-label" style="color:var(--tone-rose-ink)">Fat</span>
          <strong class="tabular-nums">${preview.f}g</strong>
          <span class="macro-preview-pct tabular-nums">${preview.fPct}% kcal</span>
        </div>
      </div>

      <div class="macro-sim-summary">
        <p class="macro-sim-title">Xem trước cân chỉnh <strong>${escapeHtml(preview.preset.name)}</strong> (TB 7 ngày)</p>
        <p class="macro-sim-vals tabular-nums">
          Hiện tại: ${Math.round(preview.currentAvg?.kcal || 0)} kcal → Dự kiến: <strong>${Math.round(preview.previewAvg.kcal).toLocaleString('vi-VN')} kcal</strong>
          · <span style="color:var(--tone-amber-ink)">${fmtNum(preview.previewAvg.p)}g P</span>
          · <span style="color:var(--tone-sky-ink)">${fmtNum(preview.previewAvg.c)}g C</span>
          · <span style="color:var(--tone-rose-ink)">${fmtNum(preview.previewAvg.f)}g F</span>
        </p>
        <p class="macro-sim-cost tabular-nums">Đi chợ dự kiến: <strong>${fmtVnd(preview.weeklyTotal)}</strong> (${costDeltaText})</p>
      </div>
    </div>
    ${changesHtml}
    ${constrainedHtml}
  `;
}

function syncMacroPresetPills(bodyEl, kcal, p) {
  bodyEl.querySelectorAll('[data-macro-preset]').forEach((btn) => {
    const active = Number(btn.dataset.kcal) === Math.round(Number(kcal)) && Number(btn.dataset.p) === Math.round(Number(p));
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function openMacroTargetSheet() {
  const activeTargets = MealFacade.getActiveTargets();
  const bodyEl = document.getElementById('macro-target-body');
  const dialog = document.getElementById('macro-target-dialog');
  if (!bodyEl || !dialog) return;

  const initKcal = activeTargets.kcal;
  const initP = activeTargets.p;

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:14px">
      <div>
        <h1 id="macro-target-title" class="sheet-title">Mục tiêu Calo &amp; Đạm</h1>
      </div>

      <div>
        <span class="micro-label" style="display:block;margin-bottom:8px">Gợi ý nhanh</span>
        <div class="macro-preset-rail" role="group" aria-label="Gợi ý nhanh mục tiêu dinh dưỡng">
          ${MealFacade.getMacroTargetPresets().map((pr) => `
            <button type="button" data-macro-preset="${pr.id}" data-kcal="${pr.kcal}" data-p="${pr.p}" class="filter-pill macro-preset-pill ${(pr.kcal === initKcal && pr.p === initP) ? 'is-active' : ''}" aria-pressed="${pr.kcal === initKcal && pr.p === initP}">
              <span>${escapeHtml(pr.label)}</span>
              <span class="macro-preset-sub tabular-nums">${pr.kcal.toLocaleString('vi-VN')} / ${pr.p}g</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="bento-grid-2">
        <div class="macro-input-card">
          <label for="macro-kcal-input" class="micro-label">Tổng Calo / ngày</label>
          <div class="macro-stepper-field">
            <button type="button" class="macro-step-btn" data-macro-step="kcal:-50" aria-label="Giảm 50 kcal">−</button>
            <input id="macro-kcal-input" type="number" inputmode="numeric" min="1000" max="4500" step="50" value="${initKcal}" />
            <button type="button" class="macro-step-btn" data-macro-step="kcal:50" aria-label="Tăng 50 kcal">+</button>
          </div>
          <span class="macro-input-unit">kcal (1.000 – 4.500)</span>
        </div>

        <div class="macro-input-card">
          <label for="macro-p-input" class="micro-label">Đạm / ngày</label>
          <div class="macro-stepper-field">
            <button type="button" class="macro-step-btn" data-macro-step="p:-5" aria-label="Giảm 5g đạm">−</button>
            <input id="macro-p-input" type="number" inputmode="numeric" min="40" max="320" step="5" value="${initP}" />
            <button type="button" class="macro-step-btn" data-macro-step="p:5" aria-label="Tăng 5g đạm">+</button>
          </div>
          <span class="macro-input-unit">gram (40 – 320g)</span>
        </div>
      </div>

      <div id="macro-live-preview"></div>
    </div>
  `;

  const kcalInput = document.getElementById('macro-kcal-input');
  const pInput = document.getElementById('macro-p-input');
  const updatePreview = () => {
    const k = kcalInput?.value;
    const p = pInput?.value;
    syncMacroPresetPills(bodyEl, k, p);
    renderMacroLivePreview(k, p);
  };

  kcalInput?.addEventListener('input', updatePreview);
  pInput?.addEventListener('input', updatePreview);

  bodyEl.querySelectorAll('[data-macro-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (kcalInput) kcalInput.value = btn.dataset.kcal;
      if (pInput) pInput.value = btn.dataset.p;
      haptic(6);
      updatePreview();
    });
  });

  bodyEl.querySelectorAll('[data-macro-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [field, deltaStr] = btn.dataset.macroStep.split(':');
      const delta = Number(deltaStr);
      const targetInput = field === 'kcal' ? kcalInput : pInput;
      if (!targetInput) return;
      const minVal = field === 'kcal' ? 1000 : 40;
      const maxVal = field === 'kcal' ? 4500 : 320;
      const defaults = MealFacade.getDefaultTargets();
      const cur = Number(targetInput.value) || (field === 'kcal' ? defaults.kcal : defaults.p);
      targetInput.value = String(Math.min(maxVal, Math.max(minVal, Math.round(cur + delta))));
      haptic(6);
      updatePreview();
    });
  });

  updatePreview();
  haptic(8);
  dialog.showModal();
  wireAllPointerRails(dialog);
}

/* ==========================================================================
   Bottom Sheet 11: Sign In / Create Account & Personal Workspace Fork
   ========================================================================== */
function renderAuthSheet() {
  const bodyEl = document.getElementById('auth-dialog-body');
  if (!bodyEl) return;
  const isRegister = cloudState.authMode === 'register';

  const reasonHtml = cloudState.authPromptReason ? `
    <div class="auth-reason-card" role="status">
      ${icon('lock')}
      <span>${escapeHtml(cloudState.authPromptReason)}</span>
    </div>
  ` : '';

  const errorHtml = cloudState.authError ? `
    <div class="auth-reason-card auth-reason-card--error" role="alert">
      ${icon('shield')}
      <span>${escapeHtml(cloudState.authError)}</span>
    </div>
  ` : '';

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:14px">
      <div>
        <h1 id="auth-dialog-title" class="sheet-title">${isRegister ? 'Tạo Personal Workspace' : 'Đăng nhập'}</h1>
        <p style="font-size:12.5px;color:var(--app-muted);margin-top:3px">
          ${isRegister
            ? 'Tài khoản mới tự động sao chép System Template thành không gian riêng trên đám mây.'
            : 'Đăng nhập để đồng bộ Personal Workspace của bạn giữa mọi thiết bị.'}
        </p>
      </div>

      ${reasonHtml}
      ${errorHtml}

      <div class="segmented segmented--2" role="group" aria-label="Chọn chế độ tài khoản">
        <button type="button" class="seg-btn ${!isRegister ? 'is-active' : ''}" data-auth-mode="login">Đăng nhập</button>
        <button type="button" class="seg-btn ${isRegister ? 'is-active' : ''}" data-auth-mode="register">Tạo tài khoản</button>
      </div>

      <form id="auth-form" class="auth-form" novalidate>
        ${isRegister ? `
          <div class="form-field">
            <label class="form-label" for="auth-name-input">Tên hiển thị (tuỳ chọn)</label>
            <input id="auth-name-input" class="form-input form-input--text" type="text" autocomplete="name" placeholder="Ví dụ: Tuấn" maxlength="60" />
          </div>
        ` : ''}
        <div class="form-field">
          <label class="form-label" for="auth-email-input">Email</label>
          <input id="auth-email-input" class="form-input form-input--text" type="email" autocomplete="email" inputmode="email" placeholder="ban@example.com" required />
        </div>
        <div class="form-field">
          <label class="form-label" for="auth-password-input">Mật khẩu</label>
          <input id="auth-password-input" class="form-input form-input--text" type="password" autocomplete="${isRegister ? 'new-password' : 'current-password'}" placeholder="${isRegister ? 'Tối thiểu 8 ký tự' : 'Nhập mật khẩu'}" required minlength="8" />
        </div>
        <button id="btn-auth-submit" type="submit" class="app-btn-accent auth-submit-btn">
          ${isRegister ? 'Tạo tài khoản &amp; Bắt đầu' : 'Đăng nhập'}
        </button>
      </form>

      <p class="auth-note">
        ${isRegister
          ? 'Mỗi tài khoản sở hữu 1 Personal Workspace tách biệt hoàn toàn với người dùng khác.'
          : 'Chưa đăng nhập vẫn có thể xem toàn bộ 4 bộ thực đơn, Đi chợ, Sơ chế và Cẩm nang.'}
      </p>
    </div>
  `;

  bodyEl.querySelectorAll('[data-auth-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cloudState.authMode = btn.dataset.authMode === 'register' ? 'register' : 'login';
      cloudState.authError = '';
      renderAuthSheet();
    });
  });

  const form = document.getElementById('auth-form');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = (document.getElementById('auth-email-input')?.value || '').trim();
    const password = document.getElementById('auth-password-input')?.value || '';
    const displayName = (document.getElementById('auth-name-input')?.value || '').trim();

    if (!email || !password) {
      cloudState.authError = 'Vui lòng nhập đầy đủ email và mật khẩu.';
      renderAuthSheet();
      return;
    }
    if (isRegister && password.length < 8) {
      cloudState.authError = 'Mật khẩu cần tối thiểu 8 ký tự.';
      renderAuthSheet();
      return;
    }

    const submitBtn = document.getElementById('btn-auth-submit');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = isRegister ? 'Đang tạo Personal Workspace...' : 'Đang đăng nhập...';
    }

    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
      const payload = isRegister ? { email, password, displayName } : { email, password };
      const res = await apiRequest(endpoint, { method: 'POST', body: JSON.stringify(payload) });

      if (!res.ok || !res.data?.workspace) {
        cloudState.authError = res.data?.error || 'Không thể xác thực lúc này.';
        renderAuthSheet();
        return;
      }

      hydrateAuthenticatedWorkspace(res.data.user, res.data.workspace, !!res.data.isNewWorkspace);
      cloudState.authPromptReason = '';
      cloudState.authError = '';
      await closeTopLayer(document.getElementById('auth-dialog'));
      render();
      if (!res.data.isNewWorkspace) {
        showToast(`Xin chào, ${res.data.user.displayName}! Đã đồng bộ Personal Workspace.`);
      }
    } catch {
      cloudState.authError = 'Không thể kết nối máy chủ. Vui lòng thử lại khi có mạng.';
      renderAuthSheet();
    }
  });
}

function openAuthSheet(reason = '', defaultMode = 'login') {
  cloudState.authPromptReason = reason;
  cloudState.authMode = defaultMode;
  cloudState.authError = '';
  renderAuthSheet();
  haptic(8);
  document.getElementById('auth-dialog')?.showModal();
}

function renderWorkspaceBanner() {
  if (!cloudState.enabled) return '';
  if (isGuestMode()) {
    return `
      <div class="workspace-banner workspace-banner--guest" role="status" data-workspace-banner="guest">
        <span class="workspace-banner-lead">
          ${icon('lock')}
          <span>Đang xem <strong>System Template</strong> (chỉ đọc)</span>
        </span>
        <button id="btn-banner-signin" type="button" class="workspace-banner-cta">Đăng nhập</button>
      </div>
    `;
  }
  if (cloudState.syncStatus === 'offline') {
    return `
      <div class="workspace-banner workspace-banner--offline" role="status" data-workspace-banner="offline">
        <span class="workspace-banner-lead">
          ${icon('cloud-off')}
          <span><strong>Ngoại tuyến (chỉ đọc)</strong> — đang dùng bản lưu PWA gần nhất</span>
        </span>
        <button id="btn-banner-retry-sync" type="button" class="workspace-banner-cta">Thử lại</button>
      </div>
    `;
  }
  if (cloudState.syncStatus === 'error') {
    return `
      <div class="workspace-banner workspace-banner--error" role="status" data-workspace-banner="error">
        <span class="workspace-banner-lead">
          ${icon('cloud-off')}
          <span>Chưa đồng bộ được lên đám mây</span>
        </span>
        <button id="btn-banner-retry-sync" type="button" class="workspace-banner-cta">Thử lại</button>
      </div>
    `;
  }
  return '';
}

/* ==========================================================================
   Header & Concentric Sliding Bottom Dock
   ========================================================================== */
function updateNavActive() {
  const state = MealFacade.getState();
  const dock = document.querySelector('.app-dock');
  if (dock) dock.style.setProperty('--dock-idx', String(TAB_INDEX[state.activeTab] ?? 0));

  const scopedShop = MealFacade.getScopedShoppingData().toBuy.filter((it) => state.storeFilter === 'all' || it.store === state.storeFilter);
  const remainCount = scopedShop.filter((it) => !state.checkedShop[it.checkKey]).length;

  document.querySelectorAll('.app-dock-btn').forEach((btn) => {
    const active = btn.dataset.nav === state.activeTab;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');

    if (btn.dataset.nav === 'shop') {
      const badgeEl = btn.querySelector('.dock-badge');
      if (badgeEl) {
        badgeEl.textContent = String(remainCount);
        badgeEl.hidden = remainCount === 0;
      }
    }
  });
}

function renderHeader() {
  const state = MealFacade.getState();
  const meta = MealFacade.getHeaderMeta();
  const titleEl = document.getElementById('header-title');
  const subEl = document.getElementById('header-subtitle');
  const ctxSlot = document.getElementById('topbar-ctx-slot');

  if (titleEl) titleEl.textContent = meta.title;
  if (subEl) subEl.textContent = meta.subtitle;

  if (ctxSlot) {
    if (state.activeTab === 'shop') {
      const fCount = MealFacade.getActiveFilterCount();
      ctxSlot.innerHTML = `
        <button id="btn-open-filter" type="button" class="topbar-ctx-pill ${fCount > 0 ? 'has-dot' : ''}" aria-label="Mở bộ lọc và chế độ đi chợ">
          ${icon('sliders')}
          <span>Lọc${fCount > 0 ? ` (${fCount})` : ''}</span>
        </button>
      `;
      document.getElementById('btn-open-filter')?.addEventListener('click', openFilterSheet);
    } else if (state.activeTab === 'menu' && state.activeDay !== MealFacade.getTodayDayId()) {
      ctxSlot.innerHTML = `
        <button id="btn-jump-today" type="button" class="topbar-ctx-pill topbar-ctx-pill--accent" aria-label="Quay về thực đơn hôm nay">
          <span>Hôm nay</span>
        </button>
      `;
      document.getElementById('btn-jump-today')?.addEventListener('click', () => {
        MealFacade.jumpToToday();
        render();
      });
    } else {
      ctxSlot.innerHTML = '';
    }
  }

  applyTheme();
  updateNavActive();

  const authBtn = document.getElementById('btn-auth-open');
  const syncDot = document.getElementById('auth-sync-dot');
  if (authBtn) {
    authBtn.hidden = !cloudState.enabled;
    if (cloudState.enabled) {
      const guest = isGuestMode();
      authBtn.classList.toggle('is-guest', guest);
      authBtn.setAttribute('aria-label', guest ? 'Đăng nhập để tạo Personal Workspace' : `Tài khoản ${cloudState.user?.displayName || ''}`);
      if (syncDot) {
        syncDot.hidden = guest;
        syncDot.className = `sync-dot sync-dot--${cloudState.syncStatus}`;
      }
    }
  }
}

/* ==========================================================================
   Bottom Sheet 18: Ad-hoc Shopping Item Editor (Create / Edit / Delete)
   ========================================================================== */
const adhocEditorState = {
  editingId: null,
  scopeType: 'trip',
  error: '',
  busy: false
};

function readAdhocEditorFormValues() {
  const scopeType = adhocEditorState.scopeType === 'day' ? 'day' : 'trip';
  const estRaw = (document.getElementById('adhoc-estimated-price-input')?.value || '').trim();
  const actualRaw = (document.getElementById('adhoc-actual-price-input')?.value || '').trim();
  return {
    name: (document.getElementById('adhoc-name-input')?.value || '').trim(),
    cat: (document.getElementById('adhoc-cat-input')?.value || '').trim(),
    qtyLabel: (document.getElementById('adhoc-qty-input')?.value || '').trim(),
    estimatedPrice: estRaw === '' ? '0' : estRaw,
    actualPrice: actualRaw === '' ? null : actualRaw,
    store: (document.getElementById('adhoc-store-input')?.value || '').trim(),
    scopeType,
    tripId: scopeType === 'trip' ? (document.getElementById('adhoc-trip-input')?.value || '') : null,
    dayId: scopeType === 'day' ? (document.getElementById('adhoc-day-input')?.value || '') : null,
    note: (document.getElementById('adhoc-note-input')?.value || '').trim()
  };
}

function renderAdhocEditorSheet(overrideValues = null) {
  const bodyEl = document.getElementById('adhoc-editor-body');
  const saveBtn = document.getElementById('btn-adhoc-editor-save');
  if (!bodyEl) return;

  const isCreate = !adhocEditorState.editingId;
  const stores = MealFacade.getStores();
  const trips = MealFacade.getShoppingTrips();
  const days = MealFacade.getDays();
  const state = MealFacade.getState();

  const existing = isCreate ? null : MealFacade.getAdhocItemById(adhocEditorState.editingId);
  const defaultStore = state.storeFilter !== 'all' && stores.some((s) => s.id === state.storeFilter)
    ? state.storeFilter
    : (stores[0]?.id || '');
  const defaultScopeType = state.shopMode === 'day' ? 'day' : 'trip';
  const defaultTripId = trips.some((t) => t.id === state.shopMode) ? state.shopMode : (trips[0]?.id || '');
  const defaultDayId = days.some((d) => d.id === state.shopDay) ? state.shopDay : (days[0]?.id || 'T2');

  const vals = overrideValues || (existing ? { ...existing } : {
    name: '',
    cat: 'Khác',
    qtyLabel: '1 món',
    estimatedPrice: '',
    actualPrice: null,
    store: defaultStore,
    scopeType: defaultScopeType,
    tripId: defaultTripId,
    dayId: defaultDayId,
    note: ''
  });
  adhocEditorState.scopeType = vals.scopeType === 'day' ? 'day' : 'trip';

  const catOptions = [...new Set([...MealFacade.getFoodCategories(), 'Khác', vals.cat].filter(Boolean))];

  if (saveBtn) {
    saveBtn.disabled = adhocEditorState.busy;
    saveBtn.textContent = isCreate ? 'Thêm vào danh sách' : 'Lưu thay đổi';
  }

  const errorHtml = adhocEditorState.error ? `
    <div id="adhoc-editor-error" class="auth-reason-card auth-reason-card--error" role="alert">
      ${icon('shield')}
      <span>${escapeHtml(adhocEditorState.error)}</span>
    </div>
  ` : '';

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:12px">
      <div>
        <h1 id="adhoc-editor-title" class="sheet-title">${isCreate ? 'Thêm món mua thêm' : 'Sửa món mua thêm'}</h1>
        <p style="font-size:12px;color:var(--app-muted);margin-top:2px">Món ngoài thực đơn được tính chung vào tổng tiền, tiến độ và bộ lọc đi chợ.</p>
      </div>
      ${errorHtml}
      <div class="form-field">
        <label class="form-label" for="adhoc-name-input">Tên món</label>
        <input id="adhoc-name-input" type="text" class="form-input" maxlength="100" placeholder="VD: Khăn giấy bếp, nước suối…" value="${escapeHtml(vals.name || '')}" />
      </div>
      <div class="form-row-2">
        <div class="form-field">
          <label class="form-label" for="adhoc-cat-input">Nhóm</label>
          <select id="adhoc-cat-input" class="form-select">
            ${catOptions.map((c) => `<option value="${escapeHtml(c)}" ${vals.cat === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="adhoc-qty-input">Số lượng / đơn vị</label>
          <input id="adhoc-qty-input" type="text" class="form-input" maxlength="60" placeholder="VD: 2 cuộn, 1 chai" value="${escapeHtml(vals.qtyLabel || '')}" />
        </div>
      </div>
      <div class="form-row-2">
        <div class="form-field">
          <label class="form-label" for="adhoc-estimated-price-input">Giá dự kiến (đ)</label>
          <input id="adhoc-estimated-price-input" type="number" min="0" step="1000" inputmode="numeric" class="form-input tabular-nums" placeholder="0" value="${vals.estimatedPrice !== '' && vals.estimatedPrice != null ? escapeHtml(String(vals.estimatedPrice)) : ''}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="adhoc-actual-price-input">Giá thực tế (tùy chọn)</label>
          <input id="adhoc-actual-price-input" type="number" min="0" step="1000" inputmode="numeric" class="form-input tabular-nums" placeholder="Để trống nếu chưa mua" value="${vals.actualPrice != null ? escapeHtml(String(vals.actualPrice)) : ''}" />
        </div>
      </div>
      <div class="form-field">
        <label class="form-label" for="adhoc-store-input">Nơi mua</label>
        <select id="adhoc-store-input" class="form-select">
          ${stores.map((s) => `<option value="${escapeHtml(s.id)}" ${vals.store === s.id ? 'selected' : ''}>${escapeHtml(s.label)}</option>`).join('')}
        </select>
      </div>
      <div class="form-field">
        <span class="form-label">Áp dụng cho</span>
        <div class="scope-toggle-pair" role="group" aria-label="Chọn phạm vi áp dụng">
          <button type="button" data-adhoc-scope="trip" class="scope-toggle-btn ${adhocEditorState.scopeType === 'trip' ? 'is-active' : ''}">Đợt đi chợ</button>
          <button type="button" data-adhoc-scope="day" class="scope-toggle-btn ${adhocEditorState.scopeType === 'day' ? 'is-active' : ''}">Theo ngày</button>
        </div>
      </div>
      ${adhocEditorState.scopeType === 'trip' ? `
        <div class="form-field">
          <label class="form-label" for="adhoc-trip-input">Chọn đợt đi chợ</label>
          <select id="adhoc-trip-input" class="form-select">
            ${trips.map((t) => `<option value="${escapeHtml(t.id)}" ${vals.tripId === t.id ? 'selected' : ''}>${escapeHtml(t.fullLabel)}</option>`).join('')}
          </select>
        </div>
      ` : `
        <div class="form-field">
          <label class="form-label" for="adhoc-day-input">Chọn ngày đi chợ</label>
          <select id="adhoc-day-input" class="form-select">
            ${days.map((d) => `<option value="${escapeHtml(d.id)}" ${vals.dayId === d.id ? 'selected' : ''}>${escapeHtml(d.label)}</option>`).join('')}
          </select>
        </div>
      `}
      <div class="form-field">
        <label class="form-label" for="adhoc-note-input">Ghi chú (tùy chọn)</label>
        <input id="adhoc-note-input" type="text" class="form-input" maxlength="160" placeholder="VD: Mua loại không đường…" value="${escapeHtml(vals.note || '')}" />
      </div>
      ${!isCreate ? `
        <button id="btn-adhoc-delete" type="button" class="app-btn-secondary" style="color:var(--tone-rose-ink);border-color:color-mix(in srgb, var(--tone-rose) 35%, transparent)">
          ${icon('trash')} <span>Xóa món mua thêm</span>
        </button>
      ` : ''}
    </div>
  `;

  bodyEl.querySelectorAll('[data-adhoc-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const current = readAdhocEditorFormValues();
      const nextScope = btn.dataset.adhocScope === 'day' ? 'day' : 'trip';
      adhocEditorState.scopeType = nextScope;
      renderAdhocEditorSheet({
        ...current,
        scopeType: nextScope,
        tripId: current.tripId || defaultTripId,
        dayId: current.dayId || defaultDayId
      });
    });
  });

  document.getElementById('btn-adhoc-delete')?.addEventListener('click', async () => {
    const dlg = document.getElementById('adhoc-editor-dialog');
    if (!(await ensureCanEditWorkspace(dlg, 'xóa món mua thêm'))) return;
    const targetId = adhocEditorState.editingId;
    if (!targetId) return;
    adhocEditorState.busy = true;
    adhocEditorState.error = '';
    renderAdhocEditorSheet(readAdhocEditorFormValues());

    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudWorkspaceMutation(
        `/api/workspace/adhoc-items/${encodeURIComponent(targetId)}`,
        { method: 'DELETE' },
        ['adhoc-editor-dialog']
      );
      adhocEditorState.busy = false;
      if (res.handled) return;
      if (!res.ok) {
        adhocEditorState.error = res.data?.error || 'Không thể xóa món mua thêm.';
        renderAdhocEditorSheet(readAdhocEditorFormValues());
        return;
      }
    } else {
      const res = MealFacade.deleteAdhocItem(targetId);
      adhocEditorState.busy = false;
      if (!res.ok) {
        adhocEditorState.error = res.error || 'Không thể xóa món mua thêm.';
        renderAdhocEditorSheet(readAdhocEditorFormValues());
        return;
      }
    }
    await closeTopLayer(dlg);
    render();
    showToast('Đã xóa món mua thêm');
  });
}

function openAdhocEditorSheet(existingItem = null) {
  adhocEditorState.editingId = existingItem?.id || null;
  adhocEditorState.scopeType = existingItem?.scopeType === 'day' ? 'day' : (MealFacade.getState().shopMode === 'day' && !existingItem ? 'day' : 'trip');
  adhocEditorState.error = '';
  adhocEditorState.busy = false;
  renderAdhocEditorSheet(existingItem ? { ...existingItem } : null);
  haptic(8);
  document.getElementById('adhoc-editor-dialog')?.showModal();
}

async function saveAdhocEditorSheet() {
  const dlg = document.getElementById('adhoc-editor-dialog');
  if (!(await ensureCanEditWorkspace(dlg, 'lưu món mua thêm'))) return;
  const isCreate = !adhocEditorState.editingId;
  const existing = isCreate ? null : MealFacade.getAdhocItemById(adhocEditorState.editingId);
  const vals = readAdhocEditorFormValues();
  const checked = MealFacade.validateAdhocItemInput(vals, { existing, partial: false });
  if (!checked.ok) {
    adhocEditorState.error = checked.error;
    renderAdhocEditorSheet(vals);
    return;
  }

  adhocEditorState.busy = true;
  adhocEditorState.error = '';
  renderAdhocEditorSheet(vals);

  if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
    const endpoint = isCreate
      ? '/api/workspace/adhoc-items'
      : `/api/workspace/adhoc-items/${encodeURIComponent(adhocEditorState.editingId)}`;
    const res = await applyCloudWorkspaceMutation(
      endpoint,
      {
        method: isCreate ? 'POST' : 'PUT',
        body: JSON.stringify(checked.value)
      },
      ['adhoc-editor-dialog']
    );
    adhocEditorState.busy = false;
    if (res.handled) return;
    if (!res.ok) {
      adhocEditorState.error = res.data?.error || 'Không thể lưu món mua thêm.';
      renderAdhocEditorSheet(vals);
      return;
    }
  } else {
    const res = isCreate
      ? MealFacade.createAdhocItem(checked.value)
      : MealFacade.updateAdhocItem(adhocEditorState.editingId, checked.value, { partial: false });
    adhocEditorState.busy = false;
    if (!res.ok) {
      adhocEditorState.error = res.error || 'Không thể lưu món mua thêm.';
      renderAdhocEditorSheet(vals);
      return;
    }
  }

  await closeTopLayer(dlg);
  render();
  showToast(isCreate ? `Đã thêm: ${checked.value.name}` : `Đã cập nhật: ${checked.value.name}`);
}

/* ==========================================================================
   Bottom Sheet 21: Selective System Template Import & Workspace Restore (#9)
   ========================================================================== */
const templateSyncState = {
  diff: null,
  dismissedNotice: false,
  selectedFoodIds: new Set(),
  selectedPlanIds: new Set(),
  restoreTargetId: '',
  confirmingRestore: false,
  confirmingReset: false,
  resetInputText: '',
  error: '',
  busy: false
};

let templateDiffInFlightPromise = null;

async function refreshTemplateDiffQuietly({ force = false } = {}) {
  if (!cloudState.enabled || MealFacade.getMode() !== 'authenticated' || !navigator.onLine) {
    templateSyncState.diff = MealFacade.getTemplateDiff(SYSTEM_TEMPLATE);
    return templateSyncState.diff;
  }
  if (templateDiffInFlightPromise && !force) {
    return templateDiffInFlightPromise;
  }
  const run = (async () => {
    try {
      const res = await apiRequest('/api/workspace/template-diff');
      if (res.ok && res.data) {
        templateSyncState.diff = res.data;
        if (res.data.hasUpdate && !templateSyncState.dismissedNotice && MealFacade.getState().activeTab === 'shop') {
          render();
        }
        return res.data;
      }
    } catch (e) {
      // Non-intrusive: ignore network failures
    } finally {
      if (templateDiffInFlightPromise === run) {
        templateDiffInFlightPromise = null;
      }
    }
    return templateSyncState.diff;
  })();
  templateDiffInFlightPromise = run;
  return run;
}

function renderTemplateSyncSheet() {
  const bodyEl = document.getElementById('template-sync-body');
  if (!bodyEl) return;

  const diff = templateSyncState.diff || MealFacade.getTemplateDiff(SYSTEM_TEMPLATE);
  const newFoods = diff.newFoodItems || [];
  const newPlans = diff.newMenuPlans || [];
  const restorable = diff.restorableMenuPlans || [];
  if (!templateSyncState.restoreTargetId && restorable.length > 0) {
    templateSyncState.restoreTargetId = restorable[0].id;
  }

  const errorHtml = templateSyncState.error ? `
    <div class="auth-reason-card auth-reason-card--error" role="alert">
      ${icon('shield')}
      <span>${escapeHtml(templateSyncState.error)}</span>
    </div>
  ` : '';

  const hasNewContent = newFoods.length > 0 || newPlans.length > 0;
  const importSection = `
    <div class="bento-card" style="padding:12px;display:flex;flex-direction:column;gap:10px;box-shadow:none">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <div style="font-size:14px;font-weight:700">Nhập chọn lọc từ System Template</div>
        <span class="badge ${diff.hasUpdate ? 'badge--emerald' : 'badge--neutral'} tabular-nums">v${escapeHtml(diff.workspaceVersion)} → v${escapeHtml(diff.latestVersion)}</span>
      </div>
      <p style="font-size:12px;color:var(--app-muted);line-height:1.45">Chỉ thêm các mục bạn chọn. Mọi chỉnh sửa thực phẩm, thực đơn và món mua thêm hiện có đều được giữ nguyên.</p>
      ${hasNewContent ? `
        ${newPlans.length > 0 ? `
          <div style="display:flex;flex-direction:column;gap:6px">
            <span class="micro-label">Bộ thực đơn mới (${newPlans.length})</span>
            ${newPlans.map((m) => `
              <label class="tpl-check-row">
                <input type="checkbox" data-tpl-plan="${escapeHtml(m.id)}" ${templateSyncState.selectedPlanIds.has(m.id) ? 'checked' : ''} ${templateSyncState.busy ? 'disabled' : ''} />
                <span style="min-inline-size:0;flex:1">
                  <strong style="font-size:13px;display:block">${escapeHtml(m.name)}</strong>
                  <span style="font-size:11px;color:var(--app-muted)">${escapeHtml(m.subtitle || m.fullName)}</span>
                </span>
              </label>
            `).join('')}
          </div>
        ` : ''}
        ${newFoods.length > 0 ? `
          <div style="display:flex;flex-direction:column;gap:6px">
            <span class="micro-label">Thực phẩm mới (${newFoods.length})</span>
            ${newFoods.map((f) => `
              <label class="tpl-check-row">
                <input type="checkbox" data-tpl-food="${escapeHtml(f.id)}" ${templateSyncState.selectedFoodIds.has(f.id) ? 'checked' : ''} ${templateSyncState.busy ? 'disabled' : ''} />
                <span style="min-inline-size:0;flex:1">
                  <strong style="font-size:13px;display:block">${escapeHtml(f.name)}</strong>
                  <span style="font-size:11px;color:var(--app-muted)">${escapeHtml(f.cat)} · ${escapeHtml(f.packLabel)} (${fmtVnd(f.packPrice)})</span>
                </span>
              </label>
            `).join('')}
          </div>
        ` : ''}
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button id="btn-tpl-import" type="button" class="app-btn-accent" style="height:42px;font-size:13px;flex:1" ${templateSyncState.busy ? 'disabled' : ''}>
            Nhập mục đã chọn
          </button>
          ${diff.hasUpdate ? `
            <button id="btn-tpl-ack" type="button" class="app-btn-secondary" style="height:42px;font-size:13px" ${templateSyncState.busy ? 'disabled' : ''}>
              Bỏ qua bản này
            </button>
          ` : ''}
        </div>
      ` : `
        <p style="font-size:13px;color:var(--app-accent-ink);font-weight:600">Personal Workspace đã có đủ nội dung của System Template v${escapeHtml(diff.latestVersion)}.</p>
        ${diff.hasUpdate ? `
          <button id="btn-tpl-ack" type="button" class="app-btn-secondary" style="height:40px;font-size:13px" ${templateSyncState.busy ? 'disabled' : ''}>
            Đánh dấu đã cập nhật lên v${escapeHtml(diff.latestVersion)}
          </button>
        ` : ''}
      `}
    </div>
  `;

  const restoreSection = restorable.length > 0 ? `
    <div class="bento-card" style="padding:12px;display:flex;flex-direction:column;gap:10px;box-shadow:none">
      <div style="font-size:14px;font-weight:700">Khôi phục một bộ thực đơn mẫu</div>
      <p style="font-size:12px;color:var(--app-muted);line-height:1.45">Chỉ thay thế bữa ăn và bước sơ chế của bộ thực đơn được chọn. Các bộ thực đơn khác vẫn giữ nguyên.</p>
      <div class="form-field">
        <label class="form-label" for="tpl-restore-select">Chọn bộ thực đơn mẫu</label>
        <select id="tpl-restore-select" class="form-select" ${templateSyncState.busy ? 'disabled' : ''}>
          ${restorable.map((m) => `<option value="${escapeHtml(m.id)}" ${templateSyncState.restoreTargetId === m.id ? 'selected' : ''}>${escapeHtml(m.name)}${m.existsInWorkspace ? '' : ' (đã xóa — thêm lại)'}</option>`).join('')}
        </select>
      </div>
      ${templateSyncState.confirmingRestore ? `
        <div class="tpl-danger-card" role="alert">
          <p style="font-size:12px;font-weight:600;color:var(--tone-rose-ink)">Xác nhận khôi phục bộ thực đơn này về bản mẫu gốc? Mọi tùy chỉnh bữa ăn &amp; sơ chế của bộ này sẽ bị ghi đè.</p>
          <div style="display:flex;gap:8px">
            <button id="btn-tpl-restore-confirm" type="button" class="app-btn-primary" style="height:40px;font-size:13px;background:var(--tone-rose);color:#fff;flex:1" ${templateSyncState.busy ? 'disabled' : ''}>Xác nhận khôi phục</button>
            <button id="btn-tpl-restore-cancel" type="button" class="app-btn-secondary" style="height:40px;font-size:13px" ${templateSyncState.busy ? 'disabled' : ''}>Hủy</button>
          </div>
        </div>
      ` : `
        <button id="btn-tpl-restore-start" type="button" class="app-btn-secondary" style="height:40px;font-size:13px" ${templateSyncState.busy ? 'disabled' : ''}>
          Khôi phục bộ thực đơn này
        </button>
      `}
    </div>
  ` : '';

  const resetSection = `
    <div class="tpl-danger-card">
      <div>
        <div style="font-size:14px;font-weight:700;color:var(--tone-rose-ink)">Đặt lại toàn bộ Personal Workspace</div>
        <p style="font-size:12px;color:var(--app-muted);margin-top:3px;line-height:1.45">Xóa mọi thực phẩm tự tạo, thực đơn chỉnh sửa, món mua thêm và đưa toàn bộ về System Template v${escapeHtml(diff.latestVersion)}.</p>
      </div>
      ${templateSyncState.confirmingReset ? `
        <div class="form-field">
          <label class="form-label" for="tpl-reset-confirm-input">Nhập <strong>RESET</strong> để xác nhận:</label>
          <input id="tpl-reset-confirm-input" type="text" class="form-input" placeholder="RESET" value="${escapeHtml(templateSyncState.resetInputText)}" autocomplete="off" />
        </div>
        <div style="display:flex;gap:8px">
          <button id="btn-tpl-reset-confirm" type="button" class="app-btn-primary" style="height:40px;font-size:13px;background:var(--tone-rose);color:#fff;flex:1" ${templateSyncState.busy ? 'disabled' : ''}>Đặt lại ngay</button>
          <button id="btn-tpl-reset-cancel" type="button" class="app-btn-secondary" style="height:40px;font-size:13px" ${templateSyncState.busy ? 'disabled' : ''}>Hủy</button>
        </div>
      ` : `
        <button id="btn-tpl-reset-start" type="button" class="app-btn-secondary" style="height:40px;font-size:13px;color:var(--tone-rose-ink);border-color:color-mix(in srgb, var(--tone-rose) 35%, transparent)" ${templateSyncState.busy ? 'disabled' : ''}>
          Đặt lại về System Template…
        </button>
      `}
    </div>
  `;

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:12px">
      <div>
        <h1 id="template-sync-title" class="sheet-title">Cập nhật &amp; Khôi phục mẫu</h1>
        <p style="font-size:12px;color:var(--app-muted);margin-top:2px">Quản lý phiên bản System Template cho Personal Workspace của bạn.</p>
      </div>
      ${errorHtml}
      ${importSection}
      ${restoreSection}
      ${resetSection}
    </div>
  `;

  bodyEl.querySelectorAll('[data-tpl-plan]').forEach((el) => {
    el.addEventListener('change', () => {
      if (el.checked) templateSyncState.selectedPlanIds.add(el.dataset.tplPlan);
      else templateSyncState.selectedPlanIds.delete(el.dataset.tplPlan);
    });
  });
  bodyEl.querySelectorAll('[data-tpl-food]').forEach((el) => {
    el.addEventListener('change', () => {
      if (el.checked) templateSyncState.selectedFoodIds.add(el.dataset.tplFood);
      else templateSyncState.selectedFoodIds.delete(el.dataset.tplFood);
    });
  });

  const runImport = async (ackOnly = false) => {
    const dlg = document.getElementById('template-sync-dialog');
    if (!(await ensureCanEditWorkspace(dlg, 'nhập dữ liệu từ System Template'))) return;
    const foodIds = ackOnly ? [] : [...templateSyncState.selectedFoodIds];
    const menuPlanIds = ackOnly ? [] : [...templateSyncState.selectedPlanIds];
    if (!ackOnly && foodIds.length === 0 && menuPlanIds.length === 0) {
      templateSyncState.error = 'Hãy chọn ít nhất 1 thực đơn hoặc thực phẩm để nhập.';
      renderTemplateSyncSheet();
      return;
    }
    templateSyncState.busy = true;
    templateSyncState.error = '';
    renderTemplateSyncSheet();

    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudWorkspaceMutation(
        '/api/workspace/template/import',
        { method: 'POST', body: JSON.stringify({ foodIds, menuPlanIds, acknowledgeVersion: ackOnly }) },
        ['template-sync-dialog']
      );
      templateSyncState.busy = false;
      if (res.handled) return;
      if (!res.ok) {
        templateSyncState.error = res.data?.error || 'Không thể nhập dữ liệu mẫu.';
        renderTemplateSyncSheet();
        return;
      }
    } else {
      const res = MealFacade.importFromSystemTemplate(SYSTEM_TEMPLATE, { foodIds, menuPlanIds, acknowledgeVersion: ackOnly });
      templateSyncState.busy = false;
      if (!res.ok) {
        templateSyncState.error = res.error || 'Không thể nhập dữ liệu mẫu.';
        renderTemplateSyncSheet();
        return;
      }
    }
    templateSyncState.selectedFoodIds.clear();
    templateSyncState.selectedPlanIds.clear();
    if (ackOnly) templateSyncState.dismissedNotice = true;
    await refreshTemplateDiffQuietly({ force: true });
    renderTemplateSyncSheet();
    render();
    showToast(ackOnly ? 'Đã đánh dấu đã cập nhật bản mẫu' : 'Đã nhập chọn lọc từ System Template');
  };

  document.getElementById('btn-tpl-import')?.addEventListener('click', () => runImport(false));
  document.getElementById('btn-tpl-ack')?.addEventListener('click', () => runImport(true));

  document.getElementById('tpl-restore-select')?.addEventListener('change', (e) => {
    templateSyncState.restoreTargetId = e.target.value;
    templateSyncState.confirmingRestore = false;
    renderTemplateSyncSheet();
  });
  document.getElementById('btn-tpl-restore-start')?.addEventListener('click', () => {
    templateSyncState.confirmingRestore = true;
    renderTemplateSyncSheet();
  });
  document.getElementById('btn-tpl-restore-cancel')?.addEventListener('click', () => {
    templateSyncState.confirmingRestore = false;
    renderTemplateSyncSheet();
  });
  document.getElementById('btn-tpl-restore-confirm')?.addEventListener('click', async () => {
    const dlg = document.getElementById('template-sync-dialog');
    if (!(await ensureCanEditWorkspace(dlg, 'khôi phục bộ thực đơn mẫu'))) return;
    templateSyncState.busy = true;
    templateSyncState.error = '';
    renderTemplateSyncSheet();

    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudWorkspaceMutation(
        '/api/workspace/template/restore-menu-plan',
        { method: 'POST', body: JSON.stringify({ templateMenuPlanId: templateSyncState.restoreTargetId, confirm: true }) },
        ['template-sync-dialog']
      );
      templateSyncState.busy = false;
      if (res.handled) return;
      if (!res.ok) {
        templateSyncState.error = res.data?.error || 'Không thể khôi phục bộ thực đơn.';
        renderTemplateSyncSheet();
        return;
      }
    } else {
      const res = MealFacade.restoreTemplateMenuPlan(SYSTEM_TEMPLATE, templateSyncState.restoreTargetId);
      templateSyncState.busy = false;
      if (!res.ok) {
        templateSyncState.error = res.error || 'Không thể khôi phục bộ thực đơn.';
        renderTemplateSyncSheet();
        return;
      }
    }
    templateSyncState.confirmingRestore = false;
    await refreshTemplateDiffQuietly({ force: true });
    renderTemplateSyncSheet();
    render();
    showToast('Đã khôi phục bộ thực đơn mẫu');
  });

  document.getElementById('btn-tpl-reset-start')?.addEventListener('click', () => {
    templateSyncState.confirmingReset = true;
    templateSyncState.resetInputText = '';
    renderTemplateSyncSheet();
  });
  document.getElementById('btn-tpl-reset-cancel')?.addEventListener('click', () => {
    templateSyncState.confirmingReset = false;
    templateSyncState.resetInputText = '';
    renderTemplateSyncSheet();
  });
  document.getElementById('tpl-reset-confirm-input')?.addEventListener('input', (e) => {
    templateSyncState.resetInputText = e.target.value;
  });
  document.getElementById('btn-tpl-reset-confirm')?.addEventListener('click', async () => {
    const dlg = document.getElementById('template-sync-dialog');
    if (!(await ensureCanEditWorkspace(dlg, 'đặt lại Personal Workspace'))) return;
    const text = (document.getElementById('tpl-reset-confirm-input')?.value || '').trim().toUpperCase();
    if (text !== 'RESET') {
      templateSyncState.error = 'Vui lòng nhập chính xác chữ RESET để xác nhận.';
      renderTemplateSyncSheet();
      return;
    }
    templateSyncState.busy = true;
    templateSyncState.error = '';
    renderTemplateSyncSheet();

    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudWorkspaceMutation(
        '/api/workspace/reset',
        { method: 'POST', body: JSON.stringify({ confirm: true, confirmText: 'RESET' }) },
        ['template-sync-dialog']
      );
      templateSyncState.busy = false;
      if (res.handled) return;
      if (!res.ok) {
        templateSyncState.error = res.data?.error || 'Không thể đặt lại Personal Workspace.';
        renderTemplateSyncSheet();
        return;
      }
    } else {
      const res = MealFacade.resetWorkspaceToTemplate(SYSTEM_TEMPLATE);
      templateSyncState.busy = false;
      if (!res.ok) {
        templateSyncState.error = res.error || 'Không thể đặt lại Personal Workspace.';
        renderTemplateSyncSheet();
        return;
      }
    }
    templateSyncState.confirmingReset = false;
    templateSyncState.resetInputText = '';
    templateSyncState.dismissedNotice = true;
    reconcileTimerState();
    await refreshTemplateDiffQuietly({ force: true });
    await closeTopLayer(dlg);
    render();
    showToast('Đã đặt lại Personal Workspace về System Template');
  });
}

async function openTemplateSyncSheet() {
  templateSyncState.error = '';
  templateSyncState.confirmingRestore = false;
  templateSyncState.confirmingReset = false;
  templateSyncState.resetInputText = '';
  templateSyncState.busy = false;
  await refreshTemplateDiffQuietly();
  renderTemplateSyncSheet();
  haptic(8);
  document.getElementById('template-sync-dialog')?.showModal();
}

/* ==========================================================================
   Tab 1: Đi chợ — Calm Luxury Bento + First-Time Quick-Start Facade
   ========================================================================== */
function renderShopTab() {
  const state = MealFacade.getState();
  const vm = MealFacade.getShopViewModel();
  const circ = 2 * Math.PI * 25;
  const dashOffset = circ * (1 - vm.pct / 100);

  const trips = vm.shoppingTrips;
  const firstTripId = trips[0]?.id || 'week';
  const onboardingHtml = !state.dismissedOnboarding ? `
    <section class="onboarding-card stagger-in" style="--i:0" aria-label="Hướng dẫn bắt đầu nhanh">
      <div class="onboarding-head">
        <span class="micro-label" style="color:var(--app-accent-ink)">Lần đầu mở app</span>
        <h2 class="onboarding-title">Bắt đầu nhẹ nhàng trong 3 bước</h2>
      </div>
      <ol class="onboarding-steps">
        <li class="onboarding-step">
          <span class="onboarding-num">1</span>
          <div><strong>Mua ${escapeHtml(trips[0]?.fullLabel || 'Cả tuần')}</strong><span>Chạm vòng tròn hoặc vuốt ngang để bỏ giỏ</span></div>
        </li>
        <li class="onboarding-step">
          <span class="onboarding-num">2</span>
          <div><strong>Sơ chế 60 phút</strong><span>Làm theo từng bước có đồng hồ đếm ngược</span></div>
        </li>
        <li class="onboarding-step">
          <span class="onboarding-num">3</span>
          <div><strong>Ăn theo thực đơn</strong><span>Đủ dinh dưỡng mỗi ngày, không cần tự tính</span></div>
        </li>
      </ol>
      <button id="btn-dismiss-onboarding" type="button" class="app-btn-primary" style="height:44px;font-size:14px">Đã hiểu, bắt đầu đi chợ</button>
    </section>
  ` : '';

  const scopePillLabel = state.shopMode === 'week'
    ? 'Đang xem: Cả tuần'
    : `Đang xem: ${MealFacade.getDayLabel(state.shopDay)}`;

  const heroCard = `
    <section class="bento-card hero-card stagger-in" style="--i:0">
      <div class="hero-top-row">
        <div class="hero-metrics-col">
          <span class="micro-label">Còn cần mua</span>
          <p class="display-num">${fmtVnd(vm.remainBudget)}</p>
          <p class="hero-summary-line tabular-nums">Đã bỏ giỏ <strong>${fmtVnd(vm.spentBudget)}</strong> · Tổng ${fmtVnd(vm.totalBudget)}</p>
        </div>
        <div class="ring-wrap" aria-label="Tiến độ ${vm.doneItems} trên ${vm.totalItems} món">
          <svg class="ring-svg" viewBox="0 0 60 60" aria-hidden="true">
            <circle class="ring-track" cx="30" cy="30" r="25"></circle>
            <circle class="ring-fill" cx="30" cy="30" r="25" stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}"></circle>
          </svg>
          <div class="ring-center tabular-nums">
            <span>${vm.doneItems}/${vm.totalItems}</span>
            <span class="ring-unit">món</span>
          </div>
        </div>
      </div>

      ${vm.isTripMode ? `
        ${renderTripScopeButtons(trips, state.shopMode, 'data-shop-mode')}
      ` : `
        <div class="scope-banner">
          <span class="scope-banner-label">${scopePillLabel}</span>
          <button data-shop-mode="${escapeHtml(firstTripId)}" type="button" class="scope-reset-link">Về ${trips.length} đợt</button>
        </div>
        ${state.shopMode === 'day' ? `
          <div class="day-grid-7" role="group" aria-label="Chọn ngày đi chợ">
            ${vm.days.map((d) => {
              const active = state.shopDay === d.id;
              return `
                <button data-shop-day="${escapeHtml(d.id)}" type="button" class="day-capsule ${active ? 'is-active' : ''} ${d.id === vm.todayId ? 'is-today' : ''}" ${active ? 'aria-current="true"' : ''}>
                  <span class="day-capsule-id">${escapeHtml(d.short)}</span>
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}
      `}
    </section>
  `;

  const storeRail = `
    <div class="store-rail stagger-in" style="--i:1" role="group" aria-label="Lọc nơi mua">
      ${vm.storeStats.map((st) => `
        <button data-store="${escapeHtml(st.key)}" type="button" class="store-pill ${st.active ? 'is-active' : ''}">
          <span class="store-dot store-dot--${escapeHtml(st.tone)}"></span>
          <span>${escapeHtml(st.label)}</span>
          <span class="store-pill-count tabular-nums">${st.count}</span>
        </button>
      `).join('')}
    </div>
  `;

  const activeChips = [];
  if (state.shopFilter !== 'Tất cả') {
    activeChips.push(`<button type="button" class="active-chip" data-clear-filter="cat">${escapeHtml(state.shopFilter)} ${icon('close')}</button>`);
  }
  if ((state.searchQuery || '').trim()) {
    activeChips.push(`<button type="button" class="active-chip" data-clear-filter="search">“${escapeHtml(state.searchQuery.trim())}” ${icon('close')}</button>`);
  }
  if (state.hideChecked) {
    activeChips.push(`<button type="button" class="active-chip" data-clear-filter="hide">Đang ẩn đã mua ${icon('close')}</button>`);
  }
  const activeFiltersBar = activeChips.length > 0 ? `
    <div class="active-filters-bar stagger-in" style="--i:1">
      ${activeChips.join('')}
      <button type="button" class="active-chip active-chip--clear" data-clear-filter="all">Xóa lọc</button>
    </div>
  ` : '';

  let globalIdx = 0;
  const groupEntries = Object.entries(vm.groups);
  const listHtml = groupEntries.length === 0
    ? `<div class="bento-card ${vm.isNoBuyScope ? 'bento-card--accent' : ''}" style="padding:32px 20px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px">
         <span style="width:46px;height:46px;border-radius:999px;background:var(--app-accent-soft);color:var(--app-accent-ink);display:inline-flex;align-items:center;justify-content:center">${icon('check')}</span>
         <p style="font-size:15px;font-weight:700">${vm.isNoBuyScope ? (vm.isLaterTrip && vm.activeTrip ? `${escapeHtml(vm.activeTrip.label)} đã đủ nguyên liệu` : `Hôm nay (${escapeHtml(state.shopDay)}) không cần đi chợ`) : 'Không có món nào khớp bộ lọc'}</p>
         <p style="font-size:13px;color:var(--app-muted);max-width:260px;line-height:1.45">${vm.isNoBuyScope ? 'Toàn bộ nguyên liệu đã có sẵn từ đợt/ngày bạn mua trước đó.' : 'Thử đổi cửa hàng hoặc nhấn Xóa lọc để xem lại danh sách.'}</p>
       </div>`
    : groupEntries.map(([cat, items], gIdx) => {
        const catSum = items.reduce((s, it) => s + it.activePrice, 0);
        const headId = `shop-cat-${gIdx}`;
        return `
          <section style="display:flex;flex-direction:column;gap:8px">
            <div class="section-head">
              <h2 id="${headId}" class="section-title" tabindex="-1">${escapeHtml(cat)}</h2>
              <span class="section-meta tabular-nums">${items.length} món · ${fmtVnd(catSum)}</span>
            </div>
            <ul class="shop-list" role="list" aria-labelledby="${headId}">
              ${items.map((item) => {
                const checked = !!state.checkedShop[item.checkKey];
                const st = MealFacade.getStoreMeta(item.store);
                const eager = globalIdx++ < 6;
                const rowBadges = `${item.isAdhoc ? '<span class="badge badge--sky shop-store-badge">Ngoài TĐ</span>' : ''}${item.hasOverride ? '<span class="badge badge--emerald shop-store-badge">Đã sửa</span>' : ''}${item.hasActualPrice ? '<span class="badge badge--emerald shop-store-badge">Thực tế</span>' : ''}`;
                return `
                  <li class="shop-row ${checked ? 'is-checked' : ''}" data-check-key="${item.checkKey}" data-item-id="${item.id}" data-item-name="${escapeHtml(item.name)}">
                    <div class="shop-track">
                      <div class="shop-card">
                        <button type="button" class="shop-check-btn" data-toggle-key="${item.checkKey}" aria-pressed="${checked}" aria-label="${checked ? 'Bỏ chọn' : 'Đánh dấu đã mua'} ${escapeHtml(item.name)}">
                          <span class="check-circle">${checked ? icon('check') : ''}</span>
                        </button>
                        <button type="button" class="shop-body-btn" data-open-item="${item.id}">
                          ${renderFoodThumb(item.img, item.name, 'shop-thumb', 48, 48, eager ? 'eager' : 'lazy')}
                          <span class="shop-text-col">
                            <span class="shop-head-row">
                              <span class="shop-name">${escapeHtml(item.name)}</span>
                              <span class="badge badge--${escapeHtml(st.tone)} shop-store-badge">${escapeHtml(st.short)}</span>
                            </span>
                            ${item.shortNote ? `
                              <span class="shop-sub">
                                <span>${escapeHtml(item.activeQty)}</span>
                                ${rowBadges}
                              </span>
                              <span class="shop-bottom-row">
                                <span class="shop-sub-note">${escapeHtml(item.shortNote)}</span>
                                <span class="shop-price tabular-nums">${fmtVnd(item.activePrice)}</span>
                              </span>
                            ` : `
                              <span class="shop-bottom-row">
                                <span class="shop-sub">
                                  <span>${escapeHtml(item.activeQty)}</span>
                                  ${rowBadges}
                                </span>
                                <span class="shop-price tabular-nums">${fmtVnd(item.activePrice)}</span>
                              </span>
                            `}
                          </span>
                        </button>
                      </div>
                    </div>
                  </li>
                `;
              }).join('')}
            </ul>
          </section>
        `;
      }).join('');

  const showInStockSection = (state.shopMode === 'day' || vm.isLaterTrip) && vm.filteredInStock.length > 0;
  const srcSummary = vm.inStockSourceLabels && vm.inStockSourceLabels.length > 0
    ? vm.inStockSourceLabels.join(', ')
    : vm.previousTripLabel;
  const inStockTitle = vm.isLaterTrip && srcSummary
    ? `Đã có sẵn từ ${escapeHtml(srcSummary)} (${vm.filteredInStock.length} món)`
    : `Đã có sẵn trong tủ (${vm.filteredInStock.length} món)`;

  const inStockHtml = showInStockSection ? `
    <section style="display:flex;flex-direction:column;gap:8px">
      <button id="btn-toggle-instock" type="button" class="instock-toggle" aria-expanded="${state.showInStock}">
        <span style="display:flex;align-items:center;gap:8px">${icon('fridge')} <span>${inStockTitle}</span></span>
        ${icon(state.showInStock ? 'chevron-up' : 'chevron-down')}
      </button>
      ${state.showInStock ? `
        <div style="display:flex;flex-direction:column;gap:8px">
          ${vm.filteredInStock.map((item) => `
            <button type="button" class="instock-card" data-open-instock="${item.id}" style="width:100%;text-align:left">
              ${renderFoodThumb(item.img, item.name, 'food-thumb food-thumb--instock', 42, 42, 'lazy')}
              <div style="flex:1;min-inline-size:0;display:flex;flex-direction:column;gap:2px">
                <p style="font-size:14px;font-weight:600;color:var(--app-text)">${escapeHtml(item.name)}</p>
                <p style="font-size:12px;color:var(--app-muted)">${escapeHtml(item.activeQty)} · ${escapeHtml(item.shortNote)}</p>
              </div>
              <span class="badge badge--emerald tabular-nums">0đ</span>
            </button>
          `).join('')}
        </div>
      ` : ''}
    </section>
  ` : '';

  const pantryStaples = vm.pantryStaples;
  const pantryHtml = `
    <section class="bento-card bento-card--warm pantry-accordion">
      <button id="btn-toggle-pantry" type="button" class="pantry-accordion-btn" aria-expanded="${state.pantryExpanded}">
        <span class="pantry-accordion-lead">
          <span style="color:var(--app-accent-ink);display:inline-flex">${icon('package')}</span>
          <span>
            <span class="pantry-accordion-title">Tủ đồ khô &amp; Gia vị Việt</span>
            <span class="pantry-accordion-sub">${pantryStaples.length} món dự trữ · không tính vào giỏ tuần</span>
          </span>
        </span>
        ${icon(state.pantryExpanded ? 'chevron-up' : 'chevron-down')}
      </button>
      ${state.pantryExpanded ? `
        <div class="pantry-accordion-body">
          ${pantryStaples.map((p) => {
            const detailText = `${p.packLabel} — ${fmtVnd(p.packPrice)}${p.isOverridden ? ' · Đã sửa giá' : ''}`;
            return `
              <div class="pantry-row">
                ${p.img
                  ? `<img src="${p.img}" alt="${escapeHtml(p.name)}" width="40" height="40" loading="lazy" class="pantry-thumb" />`
                  : `<span class="pantry-thumb">${icon('sparkles')}</span>`}
                <div style="min-inline-size:0">
                  <p style="font-size:13px;font-weight:600;color:var(--app-text)">${escapeHtml(p.name)}</p>
                  <p style="font-size:12px;color:var(--app-muted);margin-top:1px">${escapeHtml(detailText)}</p>
                </div>
              </div>
            `;
          }).join('')}
          <button id="btn-open-catalog-pantry" type="button" class="app-btn-secondary" style="height:40px;font-size:13px;margin-top:8px">
            Sửa giá trong Kho thực phẩm
          </button>
        </div>
      ` : ''}
    </section>
  `;

  const activeTargets = MealFacade.getActiveTargets();
  const macroChipHtml = activeTargets.isCustom ? `
    <button type="button" data-open-macro-target class="macro-target-chip stagger-in" style="--i:0" aria-label="Chỉnh mục tiêu Calo và Đạm">
      <span class="macro-target-chip-lead">
        ${icon('sliders')}
        <span class="tabular-nums"><strong>${activeTargets.kcal.toLocaleString('vi-VN')} kcal</strong> · <strong>${fmtNum(activeTargets.p)}g Đạm</strong> <span class="macro-target-chip-muted">· C ${activeTargets.c}g · F ${activeTargets.f}g</span></span>
      </span>
      <span class="macro-target-chip-cta">Chỉnh</span>
    </button>
  ` : '';

  const adhocBar = `
    <div class="shop-adhoc-bar stagger-in" style="--i:1">
      <button id="btn-shop-add-adhoc" type="button" class="btn-shop-add-adhoc">
        ${icon('plus')}
        <span>Thêm món mua thêm</span>
      </button>
    </div>
  `;

  const diff = templateSyncState.diff;
  const templateNoticeHtml = (MealFacade.getMode() === 'authenticated' && diff?.hasUpdate && !templateSyncState.dismissedNotice) ? `
    <div class="tpl-update-banner stagger-in" style="--i:0" role="status">
      <div style="min-inline-size:0;font-size:12px;line-height:1.4">
        <strong style="display:block;color:var(--app-accent-ink)">System Template v${escapeHtml(diff.latestVersion)} đã sẵn sàng</strong>
        <span>${(diff.newMenuPlans?.length || 0)} thực đơn mới · ${(diff.newFoodItems?.length || 0)} thực phẩm mới</span>
      </div>
      <div style="display:flex;align-items:center;gap:6px;flex:none">
        <button id="btn-tpl-notice-open" type="button" class="filter-pill is-active" style="height:32px;min-block-size:32px;font-size:12px;padding:0 10px">Xem</button>
        <button id="btn-tpl-notice-dismiss" type="button" class="app-icon-btn" style="width:28px;height:28px" aria-label="Ẩn thông báo">${icon('close')}</button>
      </div>
    </div>
  ` : '';

  return `
    ${templateNoticeHtml}
    ${renderMenuThemeRail()}
    ${macroChipHtml}
    ${onboardingHtml}
    ${heroCard}
    ${storeRail}
    ${adhocBar}
    ${activeFiltersBar}
    <div style="display:flex;flex-direction:column;gap:16px">${listHtml}</div>
    ${inStockHtml}
    ${pantryHtml}
  `;
}

/* Native Scroll-Snap Swipe Lifecycle for Grocery Rows */
const needsScrollWorkaround = !(window.CSS?.supports?.('scroll-initial-target', 'nearest'));
let activeShopDisposers = [];

function cleanupShopObservers() {
  activeShopDisposers.forEach((fn) => fn());
  activeShopDisposers = [];
}

function setupSwipeableShopLists() {
  cleanupShopObservers();
  const rows = document.querySelectorAll('.shop-row');
  if (!rows.length) return;

  const state = MealFacade.getState();
  const rowHandles = new WeakMap();
  const resizeObs = needsScrollWorkaround
    ? new ResizeObserver((entries) => {
        for (const entry of entries) {
          const t = entry.target;
          if (!t.dataset.animating) t.scrollLeft = t.clientWidth;
        }
      })
    : null;

  const viewportObs = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const row = entry.target;
      if (entry.isIntersecting) {
        const h = rowHandles.get(row) ?? wireRow(row);
        h.innerObs.observe(h.card);
      } else {
        const h = rowHandles.get(row);
        if (h) h.innerObs.unobserve(h.card);
      }
    }
  });

  function wireRow(row) {
    const track = row.querySelector('.shop-track');
    const card = row.querySelector('.shop-card');
    row.classList.add('is-initialized');

    if (needsScrollWorkaround) {
      track.scrollLeft = track.clientWidth;
      resizeObs.observe(track);
    }

    let armed = false;
    let locked = false;
    const mountedAt = performance.now();
    const activateThreshold = 0.78;
    const commitThreshold = 0.3;

    const innerObs = new IntersectionObserver((entries) => {
      const entry = entries.at(-1);
      if (!entry || !entry.rootBounds) return;
      const ratio = entry.intersectionRatio;

      if (ratio > 0.9) {
        armed = true;
        locked = false;
        row.classList.remove('is-activating');
        delete track.dataset.animating;
        return;
      }
      if (!armed || locked || (performance.now() - mountedAt) < 450) return;

      const direction = (entry.boundingClientRect.x - entry.rootBounds.x) > 0 ? 'left' : 'right';
      row.dataset.swipeDirection = direction;
      row.classList.toggle('is-activating', ratio < activateThreshold);

      if (ratio < commitThreshold) {
        if (Math.abs(track.scrollLeft - track.clientWidth) < track.clientWidth * 0.45) {
          return;
        }
        locked = true;
        track.dataset.animating = '1';
        commitRowSwipe(row, track, card, direction, entry);
      }
    }, {
      root: track,
      threshold: [commitThreshold, activateThreshold, 0.92]
    });

    // Unified Pointer Events for mouse drag-to-swipe on grocery rows
    let pActive = false;
    let pDragging = false;
    let pStartX = 0;
    let pStartY = 0;
    let pStartScroll = 0;
    let pSuppressClick = false;
    let pId = null;

    const onRowPointerDown = (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || locked) return;
      pActive = true;
      pDragging = false;
      pId = e.pointerId;
      pStartX = e.clientX;
      pStartY = e.clientY;
      pStartScroll = track.scrollLeft;
    };

    const onRowPointerMove = (e) => {
      if (!pActive || e.pointerId !== pId) return;
      const dx = e.clientX - pStartX;
      const dy = e.clientY - pStartY;
      if (!pDragging) {
        if (Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy)) {
          pDragging = true;
          track.style.scrollSnapType = 'none';
          track.classList.add('is-pointer-dragging');
          track.setPointerCapture?.(e.pointerId);
        } else if (Math.abs(dy) > 8) {
          pActive = false;
          return;
        } else {
          return;
        }
      }
      e.preventDefault();
      track.scrollLeft = pStartScroll - dx;
    };

    const onRowPointerEnd = (e) => {
      if (!pActive || e.pointerId !== pId) return;
      pActive = false;
      if (!pDragging) return;
      pDragging = false;
      track.classList.remove('is-pointer-dragging');
      const dx = e.clientX - pStartX;
      pSuppressClick = true;
      setTimeout(() => { pSuppressClick = false; }, 120);

      if (!locked) {
        const threshold = Math.min(110, track.clientWidth * 0.30);
        if (Math.abs(dx) >= threshold) {
          const targetLeft = dx < 0 ? track.clientWidth * 2 : 0;
          track.scrollTo({ left: targetLeft, behavior: reduceMotion() ? 'instant' : 'smooth' });
        } else {
          track.scrollTo({ left: track.clientWidth, behavior: reduceMotion() ? 'instant' : 'smooth' });
        }
      }
      setTimeout(() => { track.style.scrollSnapType = ''; }, 260);
    };

    const onRowClickCapture = (e) => {
      if (pSuppressClick) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    track.addEventListener('pointerdown', onRowPointerDown);
    track.addEventListener('pointermove', onRowPointerMove);
    track.addEventListener('pointerup', onRowPointerEnd);
    track.addEventListener('pointercancel', onRowPointerEnd);
    row.addEventListener('click', onRowClickCapture, true);

    const handle = {
      innerObs,
      card,
      track,
      dispose() {
        track.removeEventListener('pointerdown', onRowPointerDown);
        track.removeEventListener('pointermove', onRowPointerMove);
        track.removeEventListener('pointerup', onRowPointerEnd);
        track.removeEventListener('pointercancel', onRowPointerEnd);
        row.removeEventListener('click', onRowClickCapture, true);
      }
    };
    rowHandles.set(row, handle);
    return handle;
  }

  async function commitRowSwipe(row, track, card, direction, entry) {
    const key = row.dataset.checkKey;
    const name = row.dataset.itemName || '';
    if (isGuestMode() || isOfflineReadOnly()) {
      track.scrollTo({ left: track.clientWidth, behavior: reduceMotion() ? 'instant' : 'smooth' });
      if (isGuestMode()) {
        openAuthSheet('Đăng nhập để đánh dấu món đã mua vào Personal Workspace.', 'login');
      } else {
        showToast('Đang ngoại tuyến (chỉ đọc) — Không thể lưu thay đổi lúc này.');
      }
      setTimeout(() => {
        delete track.dataset.animating;
      }, 280);
      return;
    }
    const willBeChecked = !state.checkedShop[key];

    if (state.hideChecked && willBeChecked) {
      MealFacade.toggleShopItem(key);
      if (cloudState.enabled && MealFacade.getMode() === 'authenticated') queueCloudStateSync();
      haptic(12);
      announceLive(`${name || 'Món'}: đã bỏ giỏ`);
      viewportObs.unobserve(row);
      if (resizeObs) resizeObs.unobserve(track);
      rowHandles.get(row)?.innerObs.disconnect();

      const reduce = reduceMotion();
      const opts = { duration: reduce ? 140 : 260, easing: 'ease', fill: 'forwards' };
      const rect = entry.boundingClientRect;
      const x = rect.x - entry.rootBounds.x;
      const translate = direction === 'left' ? rect.width - x : -(x + rect.width);

      row.classList.add('is-removing');
      row.animate([{ height: `${rect.height}px` }, { height: '0px', marginBottom: '0px' }], opts);
      if (!reduce) card.animate([{ translate: `${translate}px` }], opts);
      await Promise.allSettled(row.getAnimations({ subtree: true }).map((a) => a.finished));

      if (globalThis.GestureEvent) {
        row.inert = true;
        setTimeout(() => render(), 350);
      } else {
        render();
      }
      return;
    }

    const nowChecked = MealFacade.toggleShopItem(key);
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') queueCloudStateSync();
    haptic(12);
    announceLive(`${name || 'Món'}: ${nowChecked ? 'đã bỏ giỏ' : 'đã bỏ chọn'}`);
    showToast(`${nowChecked ? 'Đã bỏ giỏ' : 'Đã hoàn tác'}: ${name}`);

    if (state.shopMode !== 'week') {
      track.scrollTo({ left: track.clientWidth, behavior: reduceMotion() ? 'instant' : 'smooth' });
      setTimeout(() => render(), 240);
      return;
    }

    row.classList.toggle('is-checked', nowChecked);
    row.classList.remove('is-activating');
    const checkBtn = row.querySelector('.shop-check-btn');
    const box = row.querySelector('.check-circle');
    if (checkBtn) checkBtn.setAttribute('aria-pressed', String(nowChecked));
    if (box) box.innerHTML = nowChecked ? icon('check') : '';
    renderHeader();
    track.scrollTo({ left: track.clientWidth, behavior: reduceMotion() ? 'instant' : 'smooth' });
    setTimeout(() => render(), 260);
  }

  rows.forEach((r) => viewportObs.observe(r));

  activeShopDisposers.push(() => {
    viewportObs.disconnect();
    resizeObs?.disconnect();
    rows.forEach((r) => {
      const h = rowHandles.get(r);
      h?.innerObs.disconnect();
      h?.dispose?.();
    });
  });
}

/* ==========================================================================
   Tab 2: Thực đơn — Today-First Editorial Magazine
   ========================================================================== */
function buildMenuSummaryInner(day) {
  const state = MealFacade.getState();
  const vm = MealFacade.getMenuViewModel();
  const activeTargets = MealFacade.getActiveTargets();
  const tot = vm.dayTotalsMap[day.id];
  const avg = vm.weeklyAvg;
  const pctP = Math.min(100, Math.round((tot.p / Math.max(1, activeTargets.p)) * 100));
  const pctC = Math.min(100, Math.round((tot.c / Math.max(1, activeTargets.c)) * 100));
  const pctF = Math.min(100, Math.round((tot.f / Math.max(1, activeTargets.f)) * 100));

  const weekRows = vm.mealPlan.map((d) => {
    const t = vm.dayTotalsMap[d.id];
    return `
      <tr class="${d.id === day.id ? 'is-highlight' : ''}">
        <td style="font-weight:700">${d.short}</td>
        <td>${Math.round(t.kcal)}</td>
        <td style="color:var(--tone-amber-ink)">${fmtNum(t.p)}</td>
        <td style="color:var(--tone-sky-ink)">${fmtNum(t.c)}</td>
        <td style="color:var(--tone-rose-ink)">${fmtNum(t.f)}</td>
      </tr>
    `;
  }).join('');

  const constrainedBanner = vm.preset.isConstrained ? `
    <div class="macro-notice-banner macro-notice-banner--amber" role="status">
      <span class="macro-notice-icon">${icon('bulb')}</span>
      <span class="tabular-nums">
        Khẩu phần đã điều chỉnh gần mục tiêu nhất (TB tuần: <strong>${Math.round(avg.kcal).toLocaleString('vi-VN')} kcal · ${fmtNum(avg.p)}g P</strong>).
      </span>
    </div>
  ` : '';

  const gap = vm.targetGap || MealFacade.getTargetGap();
  const gapBanner = gap && gap.needsScale ? `
    <div class="macro-gap-banner" role="status">
      <span class="tabular-nums">TB tuần lệch mục tiêu <strong>${gap.deltaKcal > 0 ? '+' : ''}${gap.deltaKcal} kcal</strong> · Đạm <strong>${gap.deltaP > 0 ? '+' : ''}${fmtNum(gap.deltaP)}g</strong></span>
      <button id="btn-menu-open-scale" type="button" class="filter-pill" style="height:30px;min-block-size:30px;font-size:11.5px;padding:0 10px;background:var(--app-surface);flex:none">Cân chỉnh</button>
    </div>
  ` : '';

  const undoBanner = vm.lastScaleUndo ? `
    <div class="macro-undo-banner" role="status">
      <span>Vừa cân chỉnh ${vm.lastScaleUndo.entries.length} nguyên liệu</span>
      <button id="btn-menu-undo-scale" type="button" class="filter-pill" style="height:30px;min-block-size:30px;font-size:11.5px;padding:0 10px;background:var(--app-surface);flex:none">Hoàn tác</button>
    </div>
  ` : '';

  return `
    <div class="macro-hero-top">
      <div>
        <span class="micro-label">${escapeHtml(day.label)}${activeTargets.isCustom ? ' · Tùy chỉnh' : ''}</span>
        <div style="display:flex;align-items:baseline;gap:6px;margin-top:3px">
          <span class="display-num">${Math.round(tot.kcal).toLocaleString('vi-VN')}</span>
          <span class="tabular-nums" style="font-size:13px;font-weight:600;color:var(--app-muted)">/${activeTargets.kcal.toLocaleString('vi-VN')} kcal</span>
        </div>
      </div>
      <div class="macro-hero-actions">
        <button id="btn-open-macro-target" type="button" class="filter-pill ${activeTargets.isCustom ? 'is-active' : ''}" style="height:34px;min-block-size:34px;font-size:12px;padding:0 11px;gap:5px">
          ${icon('sliders')}
          <span>Chỉnh mục tiêu</span>
        </button>
        <button id="btn-toggle-week" type="button" class="filter-pill" style="height:34px;min-block-size:34px;font-size:12px;padding:0 11px;background:var(--app-surface-subtle);border-color:transparent">
          ${state.showWeekTable ? 'Ẩn bảng' : 'Bảng 7 ngày'}
        </button>
      </div>
    </div>

    <div class="bento-grid-3">
      <div class="macro-mini">
        <div class="macro-mini-top">
          <span class="macro-mini-lbl">Đạm</span>
          <span class="macro-mini-val tabular-nums">${fmtNum(tot.p)}g</span>
        </div>
        <div class="macro-mini-track"><div class="macro-mini-fill" style="width:${pctP}%;background:var(--tone-amber)"></div></div>
        <span class="macro-mini-target tabular-nums">/${fmtNum(activeTargets.p)}g</span>
      </div>
      <div class="macro-mini">
        <div class="macro-mini-top">
          <span class="macro-mini-lbl">Carb</span>
          <span class="macro-mini-val tabular-nums">${fmtNum(tot.c)}g</span>
        </div>
        <div class="macro-mini-track"><div class="macro-mini-fill" style="width:${pctC}%;background:var(--tone-sky)"></div></div>
        <span class="macro-mini-target tabular-nums">/${fmtNum(activeTargets.c)}g</span>
      </div>
      <div class="macro-mini">
        <div class="macro-mini-top">
          <span class="macro-mini-lbl">Fat</span>
          <span class="macro-mini-val tabular-nums">${fmtNum(tot.f)}g</span>
        </div>
        <div class="macro-mini-track"><div class="macro-mini-fill" style="width:${pctF}%;background:var(--tone-rose)"></div></div>
        <span class="macro-mini-target tabular-nums">/${fmtNum(activeTargets.f)}g</span>
      </div>
    </div>

    ${gapBanner}
    ${undoBanner}
    ${constrainedBanner}

    ${state.showWeekTable ? `
      <div class="table-scroll" style="margin-top:12px">
        <table class="data-table">
          <thead>
            <tr><th>Ngày</th><th>Kcal</th><th>P(g)</th><th>C(g)</th><th>F(g)</th></tr>
          </thead>
          <tbody>
            ${weekRows}
            <tr class="is-total">
              <td>TB tuần</td>
              <td>${Math.round(avg.kcal)}</td>
              <td style="color:var(--tone-amber-ink)">${fmtScaled(avg.p, 1)}</td>
              <td style="color:var(--tone-sky-ink)">${fmtScaled(avg.c, 1)}</td>
              <td style="color:var(--tone-rose-ink)">${fmtScaled(avg.f, 1)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    ` : ''}
  `;
}

function renderMenuTab() {
  const vm = MealFacade.getMenuViewModel();
  const activeDayObj = vm.activeDayObj;

  const dayPills = vm.mealPlan.map((d) => {
    const active = d.id === activeDayObj.id;
    const isToday = d.id === vm.todayId;
    return `
      <button data-day-pill="${d.id}" type="button" class="day-capsule ${active ? 'is-active' : ''} ${isToday ? 'is-today' : ''}" ${active ? 'aria-current="true"' : ''}>
        <span class="day-capsule-id">${d.short}</span>
        <span class="day-capsule-sub tabular-nums">${Math.round(vm.dayTotalsMap[d.id].kcal)}</span>
      </button>
    `;
  }).join('');

  const pagesHtml = vm.mealPlan.map((d) => {
    const isInitialDay = d.id === activeDayObj.id;
    const planId = vm.preset.id;
    const cards = d.meals.map((m, idx) => {
      const mt = MealFacade.getMealDetail(d.id, idx).totals;
      const isLcp = isInitialDay && idx === 0;
      const visibleItems = m.items.slice(0, 3);
      const extraCount = m.items.length - visibleItems.length;
      return `
        <div class="meal-card-shell">
          <div class="meal-card-toolbar">
            <button type="button" class="shop-edit-btn" data-meal-up="${escapeHtml(m.id)}" data-meal-day="${escapeHtml(d.id)}" ${idx === 0 ? 'disabled' : ''} aria-label="Đưa bữa lên">${icon('chevron-up')}</button>
            <button type="button" class="shop-edit-btn" data-meal-down="${escapeHtml(m.id)}" data-meal-day="${escapeHtml(d.id)}" ${idx === d.meals.length - 1 ? 'disabled' : ''} aria-label="Đưa bữa xuống">${icon('chevron-down')}</button>
            <button type="button" class="shop-edit-btn" data-meal-edit="${escapeHtml(m.id)}" data-meal-day="${escapeHtml(d.id)}" aria-label="Sửa bữa ăn">${icon('edit')}</button>
          </div>
          <button type="button" data-meal-day="${escapeHtml(d.id)}" data-meal-idx="${idx}" class="meal-card">
            <div class="meal-hero">
              ${renderMealHeroMedia(m.imgKey, m.title, isLcp, false)}
              <div class="meal-hero-shade"></div>
              <div class="meal-hero-top">
                <div style="display:flex;align-items:center;gap:6px">
                  <span class="glass-pill">${escapeHtml(m.type)}</span>
                </div>
                <span class="glass-pill glass-pill--light tabular-nums">${Math.round(mt.kcal)} kcal</span>
              </div>
              <div class="meal-hero-bottom">
                <h3 class="meal-hero-title">${escapeHtml(m.title)}</h3>
              </div>
            </div>
            <div class="meal-body">
              <ul class="bullet-list">
                ${visibleItems.map((it) => `<li class="bullet-item"><span class="bullet-dot"></span><span>${escapeHtml(it.name)}</span></li>`).join('')}
                ${extraCount > 0 ? `<li class="bullet-item meal-more-line">+${extraCount} nguyên liệu khác</li>` : ''}
                ${m.items.length === 0 ? `<li class="bullet-item meal-more-line">Chưa có nguyên liệu — chạm để thêm</li>` : ''}
              </ul>
              <div class="meal-macro-footer">
                <div class="meal-macro-pills">
                  <span class="badge badge--amber tabular-nums">P ${fmtNum(mt.p)}g</span>
                  <span class="badge badge--sky tabular-nums">C ${fmtNum(mt.c)}g</span>
                  <span class="badge badge--rose tabular-nums">F ${fmtNum(mt.f)}g</span>
                </div>
                <span class="meal-cta">Chi tiết ${icon('chevron-right')}</span>
              </div>
            </div>
          </button>
        </div>
      `;
    }).join('');

    const addBtn = `
      <button type="button" class="meal-add-btn" data-add-meal-day="${escapeHtml(d.id)}" data-plan-id="${escapeHtml(planId)}">
        ${icon('plus')}
        <span>Thêm bữa ăn cho ${escapeHtml(d.label)}</span>
      </button>
    `;
    return `<section class="snap-page" data-pane-id="${escapeHtml(d.id)}" aria-label="Thực đơn ${escapeHtml(d.label)}">${cards}${addBtn}</section>`;
  }).join('');

  return `
    ${renderMenuThemeRail()}
    <div id="menu-day-rail" class="day-grid-7 stagger-in" style="--i:0" role="navigation" aria-label="Chọn ngày thực đơn">${dayPills}</div>
    <section id="menu-day-summary" class="bento-card stagger-in" style="--i:1">
      ${buildMenuSummaryInner(activeDayObj)}
    </section>
    <div id="menu-pager" class="snap-pager">${pagesHtml}</div>
  `;
}

/* ==========================================================================
   Tab 3: Sơ chế — Focus Mode Dark Kitchen Timer Studio & Prep Steps CRUD
   ========================================================================== */
const FALLBACK_TIMER_PRESET = Object.freeze({ id: null, seconds: 600, short: "10'", label: "Đồng hồ bếp (10')" });
const initialTimerPreset = MealFacade.getKitchenTimerPresets()[0] || FALLBACK_TIMER_PRESET;
let timerState = {
  presetId: initialTimerPreset.id || null,
  seconds: initialTimerPreset.seconds,
  total: initialTimerPreset.seconds,
  label: initialTimerPreset.label,
  running: false,
  intervalId: null
};

function reconcileTimerState() {
  const presets = MealFacade.getKitchenTimerPresets();
  const matched = timerState.presetId ? presets.find((p) => p.id === timerState.presetId) : null;
  if (matched) {
    timerState.label = matched.label;
    if (!timerState.running && timerState.total !== matched.seconds) {
      timerState.total = matched.seconds;
      timerState.seconds = matched.seconds;
    }
    return;
  }
  if (!timerState.presetId && (presets.length === 0 || timerState.running)) {
    return;
  }
  if (timerState.intervalId) {
    clearInterval(timerState.intervalId);
  }
  const next = presets[0] || FALLBACK_TIMER_PRESET;
  timerState = {
    presetId: next.id || null,
    seconds: next.seconds,
    total: next.seconds,
    label: next.label,
    running: false,
    intervalId: null
  };
}

function formatTimer(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getTimerPct() {
  if (!timerState.total) return 0;
  return Math.min(100, Math.max(0, Math.round(((timerState.total - timerState.seconds) / timerState.total) * 100)));
}

/* Prep Step Editor State & Handlers */
const prepStepEditorState = {
  planId: null,
  editingId: null,
  error: '',
  busy: false
};

function readPrepStepFormValues() {
  const bulletsRaw = document.getElementById('prep-bullets-input')?.value || '';
  return {
    time: (document.getElementById('prep-time-input')?.value || '').trim(),
    title: (document.getElementById('prep-title-input')?.value || '').trim(),
    bullets: bulletsRaw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
    tip: (document.getElementById('prep-tip-input')?.value || '').trim()
  };
}

function renderPrepStepEditorSheet(overrideValues = null) {
  const bodyEl = document.getElementById('prep-step-editor-body');
  const saveBtn = document.getElementById('btn-prep-step-editor-save');
  if (!bodyEl) return;

  const isCreate = !prepStepEditorState.editingId;
  const plan = MealFacade.getMenuPresets().find((m) => m.id === prepStepEditorState.planId) || MealFacade.getActivePreset();
  const existing = isCreate ? null : (plan?.prepSteps || []).find((s) => s.id === prepStepEditorState.editingId);
  const vals = overrideValues || (existing ? { ...existing } : { time: '', title: '', bullets: [], tip: '' });
  const bulletsText = Array.isArray(vals.bullets) ? vals.bullets.join('\n') : String(vals.bullets || '');

  if (saveBtn) {
    saveBtn.disabled = prepStepEditorState.busy;
    saveBtn.textContent = isCreate ? 'Thêm bước sơ chế' : 'Lưu thay đổi';
  }

  const errorHtml = prepStepEditorState.error ? `
    <div class="auth-reason-card auth-reason-card--error" role="alert">
      ${icon('shield')}
      <span>${escapeHtml(prepStepEditorState.error)}</span>
    </div>
  ` : '';

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:12px">
      <div>
        <h1 id="prep-step-editor-title" class="sheet-title">${isCreate ? 'Thêm bước sơ chế' : 'Chỉnh sửa bước sơ chế'}</h1>
        <p style="font-size:12px;color:var(--app-muted);margin-top:2px">Áp dụng cho thực đơn: ${escapeHtml(plan?.name || '')}</p>
      </div>
      ${errorHtml}
      <div class="form-field">
        <label class="form-label" for="prep-time-input">Mốc thời gian</label>
        <input id="prep-time-input" type="text" class="form-input" maxlength="40" placeholder="VD: 00–10 phút" value="${escapeHtml(vals.time || '')}" />
      </div>
      <div class="form-field">
        <label class="form-label" for="prep-title-input">Tiêu đề</label>
        <input id="prep-title-input" type="text" class="form-input" maxlength="120" placeholder="VD: Ướp thịt &amp; sơ chế rau" value="${escapeHtml(vals.title || '')}" />
      </div>
      <div class="form-field">
        <label class="form-label" for="prep-bullets-input">Hướng dẫn chi tiết (mỗi dòng 1 ý)</label>
        <textarea id="prep-bullets-input" rows="4" class="form-input" style="min-height:96px;padding:10px 12px;resize:vertical" placeholder="Rửa sạch rau củ&#10;Cắt miếng vừa ăn">${escapeHtml(bulletsText)}</textarea>
      </div>
      <div class="form-field">
        <label class="form-label" for="prep-tip-input">Mẹo nhỏ (tùy chọn)</label>
        <input id="prep-tip-input" type="text" class="form-input" maxlength="240" placeholder="VD: Lót giấy thấm đáy hộp…" value="${escapeHtml(vals.tip || '')}" />
      </div>
      ${!isCreate ? `
        <button id="btn-prep-step-delete" type="button" class="app-btn-secondary" style="color:var(--tone-rose-ink);border-color:color-mix(in srgb, var(--tone-rose) 35%, transparent)">
          ${icon('trash')} <span>Xóa bước sơ chế</span>
        </button>
      ` : ''}
    </div>
  `;

  document.getElementById('btn-prep-step-delete')?.addEventListener('click', async () => {
    const dlg = document.getElementById('prep-step-editor-dialog');
    if (!(await ensureCanEditWorkspace(dlg, 'xóa bước sơ chế'))) return;
    const planId = prepStepEditorState.planId;
    const stepId = prepStepEditorState.editingId;
    if (!planId || !stepId) return;
    prepStepEditorState.busy = true;
    renderPrepStepEditorSheet(readPrepStepFormValues());
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudWorkspaceMutation(
        `/api/workspace/menu-plans/${encodeURIComponent(planId)}/prep-steps/${encodeURIComponent(stepId)}`,
        { method: 'DELETE' },
        ['prep-step-editor-dialog']
      );
      prepStepEditorState.busy = false;
      if (res.handled) return;
      if (!res.ok) {
        prepStepEditorState.error = res.data?.error || 'Không thể xóa bước sơ chế.';
        renderPrepStepEditorSheet(readPrepStepFormValues());
        return;
      }
    } else {
      const res = MealFacade.deletePrepStep(planId, stepId);
      prepStepEditorState.busy = false;
      if (!res.ok) {
        prepStepEditorState.error = res.error || 'Không thể xóa bước sơ chế.';
        renderPrepStepEditorSheet(readPrepStepFormValues());
        return;
      }
    }
    await closeTopLayer(dlg);
    render();
    showToast('Đã xóa bước sơ chế');
  });
}

function openPrepStepEditorSheet(step = null) {
  prepStepEditorState.planId = MealFacade.getActivePreset().id;
  prepStepEditorState.editingId = step?.id || null;
  prepStepEditorState.error = '';
  prepStepEditorState.busy = false;
  renderPrepStepEditorSheet(step ? { ...step } : null);
  haptic(8);
  document.getElementById('prep-step-editor-dialog')?.showModal();
}

async function savePrepStepEditorSheet() {
  const dlg = document.getElementById('prep-step-editor-dialog');
  if (!(await ensureCanEditWorkspace(dlg, 'lưu bước sơ chế'))) return;
  const vals = readPrepStepFormValues();
  const checked = MealFacade.validatePrepStepInput(vals, { partial: false });
  if (!checked.ok) {
    prepStepEditorState.error = checked.error;
    renderPrepStepEditorSheet(vals);
    return;
  }
  const planId = prepStepEditorState.planId;
  const isCreate = !prepStepEditorState.editingId;
  prepStepEditorState.busy = true;
  prepStepEditorState.error = '';
  renderPrepStepEditorSheet(vals);

  if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
    const endpoint = isCreate
      ? `/api/workspace/menu-plans/${encodeURIComponent(planId)}/prep-steps`
      : `/api/workspace/menu-plans/${encodeURIComponent(planId)}/prep-steps/${encodeURIComponent(prepStepEditorState.editingId)}`;
    const res = await applyCloudWorkspaceMutation(
      endpoint,
      { method: isCreate ? 'POST' : 'PUT', body: JSON.stringify(checked.value) },
      ['prep-step-editor-dialog']
    );
    prepStepEditorState.busy = false;
    if (res.handled) return;
    if (!res.ok) {
      prepStepEditorState.error = res.data?.error || 'Không thể lưu bước sơ chế.';
      renderPrepStepEditorSheet(vals);
      return;
    }
  } else {
    const res = isCreate
      ? MealFacade.createPrepStep(planId, checked.value)
      : MealFacade.updatePrepStep(planId, prepStepEditorState.editingId, checked.value, { partial: false });
    prepStepEditorState.busy = false;
    if (!res.ok) {
      prepStepEditorState.error = res.error || 'Không thể lưu bước sơ chế.';
      renderPrepStepEditorSheet(vals);
      return;
    }
  }

  await closeTopLayer(dlg);
  render();
  showToast(isCreate ? 'Đã thêm bước sơ chế' : 'Đã cập nhật bước sơ chế');
}

async function movePrepStep(stepId, delta) {
  if (!(await ensureCanEditWorkspace(null, 'sắp xếp bước sơ chế'))) return;
  const plan = MealFacade.getActivePreset();
  const ids = (plan.prepSteps || []).map((s) => s.id);
  const idx = ids.indexOf(stepId);
  const targetIdx = idx + delta;
  if (idx < 0 || targetIdx < 0 || targetIdx >= ids.length) return;
  [ids[idx], ids[targetIdx]] = [ids[targetIdx], ids[idx]];

  if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
    const res = await applyCloudWorkspaceMutation(
      `/api/workspace/menu-plans/${encodeURIComponent(plan.id)}/prep-steps/reorder`,
      { method: 'PUT', body: JSON.stringify({ stepIds: ids }) },
      []
    );
    if (res.handled) return;
    if (!res.ok) {
      showToast(res.data?.error || 'Không thể sắp xếp bước sơ chế.');
      return;
    }
  } else {
    const res = MealFacade.reorderPrepSteps(plan.id, ids);
    if (!res.ok) {
      showToast(res.error || 'Không thể sắp xếp bước sơ chế.');
      return;
    }
  }
  haptic(6);
  render();
}

/* Kitchen Timer Presets Manager State & Handlers */
const timersManagerState = {
  editingId: null,
  unit: 'min',
  error: '',
  busy: false
};

function renderTimersManagerSheet(overrideValues = null) {
  const bodyEl = document.getElementById('timers-dialog-body');
  if (!bodyEl) return;

  const presets = MealFacade.getKitchenTimerPresets();
  const isEdit = Boolean(timersManagerState.editingId);
  const existing = isEdit ? presets.find((p) => p.id === timersManagerState.editingId) : null;
  if (!overrideValues) {
    const baseSeconds = existing ? existing.seconds : 600;
    timersManagerState.unit = baseSeconds % 60 === 0 ? 'min' : 'sec';
  }
  const vals = overrideValues || (existing
    ? {
        short: existing.short,
        label: existing.label,
        duration: timersManagerState.unit === 'min' ? existing.seconds / 60 : existing.seconds
      }
    : { short: '', label: '', duration: 10 });

  const errorHtml = timersManagerState.error ? `
    <div class="auth-reason-card auth-reason-card--error" role="alert">
      ${icon('shield')}
      <span>${escapeHtml(timersManagerState.error)}</span>
    </div>
  ` : '';

  const listHtml = presets.length === 0
    ? '<p style="font-size:13px;color:var(--app-muted);text-align:center;padding:12px">Chưa có mốc giờ nào. Thêm mốc mới ở biểu mẫu bên trên.</p>'
    : presets.map((p, idx) => `
      <div class="timer-preset-row">
        <div style="min-inline-size:0;flex:1">
          <div style="font-size:14px;font-weight:700">${escapeHtml(p.short)} <span style="font-weight:500;color:var(--app-muted);font-size:12px">· ${formatTimer(p.seconds)}</span></div>
          <div style="font-size:12px;color:var(--app-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(p.label)}</div>
        </div>
        <div style="display:flex;align-items:center;gap:4px;flex:none">
          <button type="button" class="prep-action-btn" data-timer-up="${escapeHtml(p.id)}" ${idx === 0 || timersManagerState.busy ? 'disabled' : ''} aria-label="Di chuyển lên">↑</button>
          <button type="button" class="prep-action-btn" data-timer-down="${escapeHtml(p.id)}" ${idx === presets.length - 1 || timersManagerState.busy ? 'disabled' : ''} aria-label="Di chuyển xuống">↓</button>
          <button type="button" class="prep-action-btn" data-timer-edit="${escapeHtml(p.id)}" ${timersManagerState.busy ? 'disabled' : ''}>Sửa</button>
          <button type="button" class="prep-action-btn" style="color:var(--tone-rose-ink)" data-timer-del="${escapeHtml(p.id)}" ${timersManagerState.busy ? 'disabled' : ''} aria-label="Xóa mốc">${icon('trash')}</button>
        </div>
      </div>
    `).join('');

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:12px">
      <div>
        <h1 id="timers-dialog-title" class="sheet-title">Quản lý mốc đồng hồ bếp</h1>
        <p style="font-size:12px;color:var(--app-muted);margin-top:2px">Mốc giờ được dùng chung cho mọi bộ thực đơn trong Personal Workspace.</p>
      </div>
      ${errorHtml}
      <div class="bento-card" style="padding:12px;display:flex;flex-direction:column;gap:10px;box-shadow:none">
        <div style="font-size:13px;font-weight:700">${isEdit ? 'Sửa mốc giờ' : 'Thêm mốc giờ mới'}</div>
        <div class="form-row-2">
          <div class="form-field">
            <label class="form-label" for="timer-short-input">Nhãn ngắn</label>
            <input id="timer-short-input" type="text" class="form-input" maxlength="20" placeholder="VD: 15p" value="${escapeHtml(vals.short || '')}" />
          </div>
          <div class="form-field">
            <label class="form-label" for="timer-duration-input">Thời lượng</label>
            <div style="display:grid;grid-template-columns:1fr auto;gap:6px">
              <input id="timer-duration-input" type="number" min="1" step="${timersManagerState.unit === 'min' ? '0.5' : '1'}" inputmode="decimal" class="form-input tabular-nums" value="${escapeHtml(String(vals.duration ?? 10))}" />
              <select id="timer-unit-select" class="form-select" style="width:auto;min-width:74px;padding:0 8px">
                <option value="min" ${timersManagerState.unit === 'min' ? 'selected' : ''}>Phút</option>
                <option value="sec" ${timersManagerState.unit === 'sec' ? 'selected' : ''}>Giây</option>
              </select>
            </div>
          </div>
        </div>
        <div class="form-field">
          <label class="form-label" for="timer-label-input">Tên đầy đủ</label>
          <input id="timer-label-input" type="text" class="form-input" maxlength="80" placeholder="VD: Hấp khoai tây (15 phút)" value="${escapeHtml(vals.label || '')}" />
        </div>
        <div style="display:flex;gap:8px">
          <button id="btn-timer-preset-save" type="button" class="app-btn-accent" style="height:40px;font-size:13px" ${timersManagerState.busy ? 'disabled' : ''}>${isEdit ? 'Cập nhật mốc' : 'Thêm mốc giờ'}</button>
          ${isEdit ? '<button id="btn-timer-preset-cancel" type="button" class="app-btn-secondary" style="height:40px;font-size:13px">Hủy</button>' : ''}
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px">${listHtml}</div>
    </div>
  `;

  document.getElementById('timer-unit-select')?.addEventListener('change', (e) => {
    const nextUnit = e.target.value === 'sec' ? 'sec' : 'min';
    const rawVal = Number(document.getElementById('timer-duration-input')?.value);
    const short = (document.getElementById('timer-short-input')?.value || '').trim();
    const label = (document.getElementById('timer-label-input')?.value || '').trim();
    let converted = rawVal;
    if (Number.isFinite(rawVal) && rawVal > 0 && nextUnit !== timersManagerState.unit) {
      converted = nextUnit === 'sec' ? Math.round(rawVal * 60) : +(rawVal / 60).toFixed(2);
    }
    timersManagerState.unit = nextUnit;
    renderTimersManagerSheet({ short, label, duration: Number.isFinite(converted) ? converted : '' });
  });

  document.getElementById('btn-timer-preset-cancel')?.addEventListener('click', () => {
    timersManagerState.editingId = null;
    timersManagerState.error = '';
    renderTimersManagerSheet();
  });

  document.getElementById('btn-timer-preset-save')?.addEventListener('click', async () => {
    const dlg = document.getElementById('timers-dialog');
    if (!(await ensureCanEditWorkspace(dlg, 'lưu mốc đồng hồ'))) return;
    const rawDuration = Number(document.getElementById('timer-duration-input')?.value);
    const seconds = timersManagerState.unit === 'min' ? Math.round(rawDuration * 60) : rawDuration;
    const payload = {
      short: (document.getElementById('timer-short-input')?.value || '').trim(),
      label: (document.getElementById('timer-label-input')?.value || '').trim(),
      duration: document.getElementById('timer-duration-input')?.value ?? '',
      seconds
    };
    const checked = MealFacade.validateTimerPresetInput(payload, { partial: false });
    if (!checked.ok) {
      timersManagerState.error = checked.error;
      renderTimersManagerSheet(payload);
      return;
    }

    timersManagerState.busy = true;
    timersManagerState.error = '';
    const editId = timersManagerState.editingId;
    renderTimersManagerSheet(payload);

    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const endpoint = editId
        ? `/api/workspace/timer-presets/${encodeURIComponent(editId)}`
        : '/api/workspace/timer-presets';
      const res = await applyCloudWorkspaceMutation(
        endpoint,
        { method: editId ? 'PUT' : 'POST', body: JSON.stringify(checked.value) },
        ['timers-dialog']
      );
      timersManagerState.busy = false;
      if (res.handled) return;
      if (!res.ok) {
        timersManagerState.error = res.data?.error || 'Không thể lưu mốc đồng hồ.';
        renderTimersManagerSheet(payload);
        return;
      }
    } else {
      const res = editId
        ? MealFacade.updateTimerPreset(editId, checked.value, { partial: false })
        : MealFacade.createTimerPreset(checked.value);
      timersManagerState.busy = false;
      if (!res.ok) {
        timersManagerState.error = res.error || 'Không thể lưu mốc đồng hồ.';
        renderTimersManagerSheet(payload);
        return;
      }
    }

    timersManagerState.editingId = null;
    reconcileTimerState();
    renderTimersManagerSheet();
    render();
    showToast(editId ? 'Đã cập nhật mốc đồng hồ' : 'Đã thêm mốc đồng hồ');
  });

  bodyEl.querySelectorAll('[data-timer-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      timersManagerState.editingId = btn.dataset.timerEdit;
      timersManagerState.error = '';
      renderTimersManagerSheet();
    });
  });

  const handleTimerMove = async (presetId, delta) => {
    if (timersManagerState.busy) return;
    const dlg = document.getElementById('timers-dialog');
    if (!(await ensureCanEditWorkspace(dlg, 'sắp xếp mốc đồng hồ'))) return;
    const ids = MealFacade.getKitchenTimerPresets().map((p) => p.id);
    const idx = ids.indexOf(presetId);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ids.length) return;
    [ids[idx], ids[targetIdx]] = [ids[targetIdx], ids[idx]];

    timersManagerState.busy = true;
    renderTimersManagerSheet();
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudWorkspaceMutation(
        '/api/workspace/timer-presets/reorder',
        { method: 'PUT', body: JSON.stringify({ presetIds: ids }) },
        ['timers-dialog']
      );
      timersManagerState.busy = false;
      if (res.handled) return;
      if (!res.ok) {
        timersManagerState.error = res.data?.error || 'Không thể sắp xếp mốc đồng hồ.';
        renderTimersManagerSheet();
        return;
      }
    } else {
      const res = MealFacade.reorderTimerPresets(ids);
      timersManagerState.busy = false;
      if (!res.ok) {
        timersManagerState.error = res.error || 'Không thể sắp xếp mốc đồng hồ.';
        renderTimersManagerSheet();
        return;
      }
    }
    haptic(6);
    renderTimersManagerSheet();
    render();
  };

  bodyEl.querySelectorAll('[data-timer-up]').forEach((btn) => {
    btn.addEventListener('click', () => handleTimerMove(btn.dataset.timerUp, -1));
  });
  bodyEl.querySelectorAll('[data-timer-down]').forEach((btn) => {
    btn.addEventListener('click', () => handleTimerMove(btn.dataset.timerDown, 1));
  });

  bodyEl.querySelectorAll('[data-timer-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (timersManagerState.busy) return;
      const dlg = document.getElementById('timers-dialog');
      if (!(await ensureCanEditWorkspace(dlg, 'xóa mốc đồng hồ'))) return;
      const targetId = btn.dataset.timerDel;
      timersManagerState.busy = true;
      renderTimersManagerSheet();
      if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
        const res = await applyCloudWorkspaceMutation(
          `/api/workspace/timer-presets/${encodeURIComponent(targetId)}`,
          { method: 'DELETE' },
          ['timers-dialog']
        );
        timersManagerState.busy = false;
        if (res.handled) return;
        if (!res.ok) {
          timersManagerState.error = res.data?.error || 'Không thể xóa mốc đồng hồ.';
          renderTimersManagerSheet();
          return;
        }
      } else {
        const res = MealFacade.deleteTimerPreset(targetId);
        timersManagerState.busy = false;
        if (!res.ok) {
          timersManagerState.error = res.error || 'Không thể xóa mốc đồng hồ.';
          renderTimersManagerSheet();
          return;
        }
      }
      if (timersManagerState.editingId === targetId) timersManagerState.editingId = null;
      reconcileTimerState();
      renderTimersManagerSheet();
      render();
      showToast('Đã xóa mốc đồng hồ');
    });
  });
}

function openTimersManagerSheet() {
  timersManagerState.editingId = null;
  timersManagerState.error = '';
  timersManagerState.busy = false;
  renderTimersManagerSheet();
  haptic(8);
  document.getElementById('timers-dialog')?.showModal();
}

function renderPrepTab() {
  reconcileTimerState();
  const vm = MealFacade.getPrepViewModel();
  const presets = vm.timerPresets;

  const stepsHtml = vm.steps.length === 0
    ? `<div class="bento-card" style="padding:28px 18px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px">
         <p style="font-size:15px;font-weight:700">Chưa có bước sơ chế nào</p>
         <p style="font-size:13px;color:var(--app-muted);max-width:260px">Thêm hướng dẫn sơ chế để dễ chuẩn bị nguyên liệu cho thực đơn này.</p>
       </div>`
    : vm.steps.map((step, idx) => {
        const actionRow = `
          <div class="prep-step-actions">
            <button type="button" class="prep-action-btn" data-prep-up="${escapeHtml(step.id)}" ${idx === 0 ? 'disabled' : ''} aria-label="Di chuyển lên">↑</button>
            <button type="button" class="prep-action-btn" data-prep-down="${escapeHtml(step.id)}" ${idx === vm.steps.length - 1 ? 'disabled' : ''} aria-label="Di chuyển xuống">↓</button>
            <button type="button" class="prep-action-btn" data-prep-edit="${escapeHtml(step.id)}">Sửa</button>
          </div>
        `;
        if (step.done) {
          return `
            <div class="bento-card prep-step-card is-done stagger-in prep-step-wrap" style="--i:${idx + 1}">
              <button data-prep-id="${escapeHtml(step.id)}" type="button" aria-pressed="true" class="prep-step-card-row" style="align-items:center">
                <span class="check-circle" style="flex:none">${icon('check')}</span>
                <span class="prep-done-title" style="flex:1">${escapeHtml(step.title)}</span>
                <span class="badge badge--neutral tabular-nums" style="flex:none">${escapeHtml(step.time)}</span>
              </button>
              ${actionRow}
            </div>
          `;
        }
        return `
          <div class="bento-card prep-step-card stagger-in prep-step-wrap" style="--i:${idx + 1}">
            <button data-prep-id="${escapeHtml(step.id)}" type="button" aria-pressed="false" class="prep-step-card-row">
              <span class="check-circle" style="margin-top:2px;flex:none"></span>
              <div style="flex:1;min-inline-size:0;display:flex;flex-direction:column;gap:8px">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                  <span class="badge badge--emerald">${escapeHtml(step.time)}</span>
                  <span class="prep-step-num">${step.stepNum}</span>
                </div>
                <h3 style="font-size:15px;font-weight:700;line-height:1.3">${escapeHtml(step.title)}</h3>
                <ul class="bullet-list">
                  ${(step.bullets || []).map((b) => `<li class="bullet-item"><span class="bullet-dot"></span><span>${escapeHtml(b)}</span></li>`).join('')}
                </ul>
                ${step.tip ? `
                  <div class="bento-card--amber" style="border-radius:14px;padding:9px 11px;display:flex;align-items:flex-start;gap:7px;font-size:12px;color:var(--tone-amber-ink);line-height:1.4">
                    <span style="margin-top:1px;flex:none">${icon('bulb')}</span>
                    <span>${escapeHtml(step.tip)}</span>
                  </div>
                ` : ''}
              </div>
            </button>
            ${actionRow}
          </div>
        `;
      }).join('');

  return `
    <section class="bento-card bento-card--dark timer-studio-card stagger-in" style="--i:0">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div>
          <span class="micro-label" style="color:#6ee7b7">Đồng hồ bếp</span>
          <p id="timer-display" class="timer-display" style="margin-top:6px;color:#f8fafc">${formatTimer(timerState.seconds)}</p>
          <p id="timer-label" style="font-size:12px;color:var(--app-dark-card-muted);margin-top:6px">${escapeHtml(timerState.label)}</p>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">
          <span class="badge tabular-nums" style="background:rgba(255,255,255,0.1);color:#f8fafc;padding:5px 10px">${vm.doneCount}/${vm.total} · ${vm.pct}%</span>
          <button id="btn-manage-timers" type="button" class="timer-manage-btn">
            ${icon('sliders')}<span>Mốc giờ</span>
          </button>
        </div>
      </div>

      ${presets.length > 0 ? `
        <div class="timer-presets">
          ${presets.map((p) => {
            const active = timerState.presetId === p.id;
            return `<button data-preset-id="${escapeHtml(p.id)}" data-preset="${p.seconds}" data-preset-label="${escapeHtml(p.label)}" type="button" class="btn-preset ${active ? 'is-active' : ''}">${escapeHtml(p.short)}</button>`;
          }).join('')}
        </div>
      ` : `
        <div style="font-size:12px;color:var(--app-dark-card-muted)">Chưa có mốc giờ nhanh. Nhấn <strong>Mốc giờ</strong> để thêm mốc mới.</div>
      `}

      <div style="display:grid;grid-template-columns:1fr auto;gap:8px">
        <button id="btn-timer-toggle" type="button" class="app-btn-accent" style="${timerState.running ? 'background:#f59e0b;color:#111315' : ''}">
          ${icon(timerState.running ? 'pause' : 'play')}
          <span>${timerState.running ? 'Tạm dừng' : 'Bắt đầu'}</span>
        </button>
        <button id="btn-timer-reset" type="button" class="btn-preset" aria-label="Đặt lại đồng hồ" style="width:48px;height:48px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center">
          ${icon('rotate')}
        </button>
      </div>

      <div class="timer-progress-bar" aria-hidden="true">
        <span id="timer-progress-fill" class="timer-progress-fill" style="width:${getTimerPct()}%"></span>
      </div>
    </section>

    <div class="prep-header-row stagger-in" style="--i:1">
      <h2 class="section-title">Các bước sơ chế (${vm.total})</h2>
      <button id="btn-add-prep-step" type="button" class="btn-catalog-add">${icon('plus')}<span>Thêm bước</span></button>
    </div>

    <div style="display:flex;flex-direction:column;gap:10px">${stepsHtml}</div>
  `;
}

/* ==========================================================================
   Tab 4: Cẩm nang — Scannable Editorial Reader Cards
   ========================================================================== */
function renderGuideTab() {
  const vm = MealFacade.getGuideViewModel();

  const plateCard = `
    <section class="bento-card stagger-in" style="--i:0;display:flex;flex-direction:column;gap:12px">
      <div>
        <span class="micro-label" style="color:var(--app-accent-ink)">Công thức dễ nhớ</span>
        <h2 style="font-size:17px;font-weight:700;margin-top:3px;letter-spacing:-0.02em">Tỷ lệ đĩa ăn cân bằng mỗi ngày</h2>
      </div>
      <div class="mag-plate-grid">
        <div class="mag-plate-item">
          <span class="mag-plate-num" style="color:var(--app-accent-ink)">1/2</span>
          <span class="mag-plate-label">Rau củ &amp; trái cây</span>
          <span class="mag-plate-desc">Canh rau nóng, rau cuốn sống, cà chua và ổi</span>
        </div>
        <div class="mag-plate-item">
          <span class="mag-plate-num" style="color:var(--tone-amber-ink)">1/4</span>
          <span class="mag-plate-label">Đạm nạc luân phiên</span>
          <span class="mag-plate-desc">Cá biển, gà, thăn lợn, sườn, bò, tôm &amp; trứng</span>
        </div>
        <div class="mag-plate-item">
          <span class="mag-plate-num" style="color:var(--tone-sky-ink)">1/4</span>
          <span class="mag-plate-label">Tinh bột hợp vị Việt</span>
          <span class="mag-plate-desc">Cơm ST25, bún tươi, bánh tráng &amp; khoai</span>
        </div>
        <div class="mag-plate-item">
          <span class="mag-plate-num" style="color:var(--tone-purple-ink)">2–2,5L</span>
          <span class="mag-plate-label">Nước lọc mỗi ngày</span>
          <span class="mag-plate-desc">Uống rải đều trong ngày hỗ trợ chuyển hóa</span>
        </div>
      </div>
    </section>
  `;

  const articlesHtml = vm.articles.map((art, idx) => `
    <button type="button" data-open-article="${art.id}" class="mag-preview-card stagger-in" style="--i:${idx + 1}">
      <div class="mag-preview-media">
        <img src="${art.img}" alt="${escapeHtml(art.title)}" width="160" height="160" loading="${idx < 2 ? 'eager' : 'lazy'}" />
      </div>
      <div class="mag-preview-body">
        <span class="mag-preview-kicker" style="color:var(--tone-${art.tone}-ink, var(--app-accent-ink))">${escapeHtml(art.category)}</span>
        <h3 class="mag-preview-title">${escapeHtml(art.title)}</h3>
        <p class="mag-preview-lead">${escapeHtml(art.lead)}</p>
        <span class="mag-preview-cta">Đọc bài ${icon('arrow-right')}</span>
      </div>
    </button>
  `).join('');

  return `
    ${plateCard}
    <div class="section-head" style="margin-top:4px">
      <h2 class="section-title">Chuyên đề dinh dưỡng</h2>
      <span class="section-meta tabular-nums">${vm.articles.length} bài viết</span>
    </div>
    <div style="display:flex;flex-direction:column;gap:12px">${articlesHtml}</div>
  `;
}

/* ==========================================================================
   Unified Pointer Drag & Wheel-to-Horizontal Rail Helper (Mouse + Touch)
   ========================================================================== */
function wirePointerDragRail(el) {
  if (!el || el.dataset.pointerRailWired === '1') return;
  el.dataset.pointerRailWired = '1';

  let active = false;
  let dragging = false;
  let startX = 0;
  let startScroll = 0;
  let suppressClick = false;
  let pointerId = null;

  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    if (el.scrollWidth <= el.clientWidth + 2) return;
    active = true;
    dragging = false;
    pointerId = e.pointerId;
    startX = e.clientX;
    startScroll = el.scrollLeft;
  });

  el.addEventListener('pointermove', (e) => {
    if (!active || e.pointerId !== pointerId) return;
    const dx = e.clientX - startX;
    if (!dragging && Math.abs(dx) > 5) {
      dragging = true;
      el.classList.add('is-pointer-dragging');
      el.setPointerCapture?.(e.pointerId);
    }
    if (dragging) {
      e.preventDefault();
      el.scrollLeft = startScroll - dx;
    }
  });

  const endDrag = (e) => {
    if (!active || e.pointerId !== pointerId) return;
    active = false;
    if (dragging) {
      dragging = false;
      el.classList.remove('is-pointer-dragging');
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 120);
    }
  };

  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);
  el.addEventListener('click', (e) => {
    if (suppressClick) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  el.addEventListener('wheel', (e) => {
    if (el.scrollWidth <= el.clientWidth + 2) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  }, { passive: false });
}

function wireAllPointerRails(root = document) {
  root.querySelectorAll('.menu-theme-rail, .store-rail, .trip-rail, .filter-pills-wrap, .table-scroll').forEach(wirePointerDragRail);
}

/* ==========================================================================
   Horizontal Snap Pager Wiring (scrollsnapchange + IO + Pointer Drag)
   ========================================================================== */
let activePagerCleanup = null;

function wireHorizontalPager(pagerId, activeId, onSnap) {
  if (activePagerCleanup) {
    activePagerCleanup();
    activePagerCleanup = null;
  }
  const pager = document.getElementById(pagerId);
  if (!pager) return;

  const panes = [...pager.querySelectorAll('.snap-page')];
  const initialPane = panes.find((p) => p.dataset.paneId === activeId) || panes[0];
  if (initialPane) {
    pager.scrollLeft = initialPane.offsetLeft;
  }

  const suppressUntil = performance.now() + 140;
  let observerCleanup = () => {};

  if ('onscrollsnapchange' in HTMLElement.prototype) {
    const handler = (e) => {
      const snapped = e.snapTargetInline;
      if (snapped?.dataset?.paneId) onSnap(snapped.dataset.paneId);
    };
    pager.addEventListener('scrollsnapchange', handler);
    observerCleanup = () => pager.removeEventListener('scrollsnapchange', handler);
  } else {
    const io = new IntersectionObserver((entries) => {
      if (performance.now() < suppressUntil) return;
      for (const entry of entries) {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
          const id = entry.target.dataset.paneId;
          if (id) onSnap(id);
        }
      }
    }, { root: pager, threshold: [0.65] });
    panes.forEach((p) => io.observe(p));
    observerCleanup = () => io.disconnect();
  }

  // Mouse drag-to-swipe via Pointer Events
  let pActive = false;
  let pDragging = false;
  let pStartX = 0;
  let pStartY = 0;
  let pLastX = 0;
  let pLastT = 0;
  let pVel = 0;
  let pStartScroll = 0;
  let pSuppressClick = false;
  let pId = null;

  const onPointerDown = (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    if (e.target.closest?.('.table-scroll')) return;
    pActive = true;
    pDragging = false;
    pId = e.pointerId;
    pStartX = pLastX = e.clientX;
    pStartY = e.clientY;
    pLastT = performance.now();
    pVel = 0;
    pStartScroll = pager.scrollLeft;
  };

  const onPointerMove = (e) => {
    if (!pActive || e.pointerId !== pId) return;
    const dx = e.clientX - pStartX;
    const dy = e.clientY - pStartY;
    if (!pDragging) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        pDragging = true;
        pager.style.scrollSnapType = 'none';
        pager.classList.add('is-pointer-dragging');
        pager.setPointerCapture?.(e.pointerId);
      } else if (Math.abs(dy) > 10) {
        pActive = false;
        return;
      } else {
        return;
      }
    }
    const now = performance.now();
    const dt = Math.max(1, now - pLastT);
    pVel = (e.clientX - pLastX) / dt;
    pLastX = e.clientX;
    pLastT = now;
    e.preventDefault();
    pager.scrollLeft = pStartScroll - dx;
  };

  const onPointerEnd = (e) => {
    if (!pActive || e.pointerId !== pId) return;
    pActive = false;
    if (!pDragging) return;
    pDragging = false;
    pager.classList.remove('is-pointer-dragging');
    const dx = e.clientX - pStartX;
    pSuppressClick = true;
    setTimeout(() => { pSuppressClick = false; }, 120);

    // Pick closest pane based on drag distance / velocity
    let nearestIdx = 0;
    let bestDist = Infinity;
    panes.forEach((p, i) => {
      const dist = Math.abs(p.offsetLeft - pStartScroll);
      if (dist < bestDist) {
        bestDist = dist;
        nearestIdx = i;
      }
    });
    let targetIdx = nearestIdx;
    if (dx < -65 || pVel < -0.45) targetIdx = Math.min(panes.length - 1, nearestIdx + 1);
    else if (dx > 65 || pVel > 0.45) targetIdx = Math.max(0, nearestIdx - 1);

    const targetPane = panes[targetIdx];
    if (targetPane) {
      pager.scrollTo({ left: targetPane.offsetLeft, behavior: reduceMotion() ? 'instant' : 'smooth' });
      if (targetPane.dataset.paneId) onSnap(targetPane.dataset.paneId);
    }
    setTimeout(() => { pager.style.scrollSnapType = ''; }, 320);
  };

  const onClickCapture = (e) => {
    if (pSuppressClick) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  pager.addEventListener('pointerdown', onPointerDown);
  pager.addEventListener('pointermove', onPointerMove);
  pager.addEventListener('pointerup', onPointerEnd);
  pager.addEventListener('pointercancel', onPointerEnd);
  pager.addEventListener('click', onClickCapture, true);

  activePagerCleanup = () => {
    observerCleanup();
    pager.removeEventListener('pointerdown', onPointerDown);
    pager.removeEventListener('pointermove', onPointerMove);
    pager.removeEventListener('pointerup', onPointerEnd);
    pager.removeEventListener('pointercancel', onPointerEnd);
    pager.removeEventListener('click', onClickCapture, true);
  };
}

/* ==========================================================================
   Master Render & Event Delegation
   ========================================================================== */
function render() {
  cleanupShopObservers();
  if (activePagerCleanup) {
    activePagerCleanup();
    activePagerCleanup = null;
  }

  renderHeader();
  const state = MealFacade.getState();
  const main = document.getElementById('main-content');
  const banner = renderWorkspaceBanner();
  if (state.activeTab === 'shop') main.innerHTML = banner + renderShopTab();
  else if (state.activeTab === 'menu') main.innerHTML = banner + renderMenuTab();
  else if (state.activeTab === 'prep') main.innerHTML = banner + renderPrepTab();
  else main.innerHTML = banner + renderGuideTab();

  bindDynamicEvents();
  wireAllPointerRails(main);
}

function bindMenuSummaryToggle() {
  const weekBtn = document.getElementById('btn-toggle-week');
  if (weekBtn) {
    weekBtn.onclick = () => {
      MealFacade.toggleWeekTable();
      const day = MealFacade.getMenuViewModel().activeDayObj;
      document.getElementById('menu-day-summary').innerHTML = buildMenuSummaryInner(day);
      wireAllPointerRails(document.getElementById('menu-day-summary'));
      bindMenuSummaryToggle();
    };
  }
  const targetBtn = document.getElementById('btn-open-macro-target');
  if (targetBtn) {
    targetBtn.onclick = () => openMacroTargetSheet();
  }
  document.getElementById('btn-menu-open-scale')?.addEventListener('click', () => openMacroTargetSheet());
  document.getElementById('btn-menu-undo-scale')?.addEventListener('click', async () => {
    const planId = MealFacade.getActivePreset().id;
    if (!(await ensureCanEditWorkspace(null, 'hoàn tác cân chỉnh'))) return;
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
      const res = await applyCloudWorkspaceMutation(
        `/api/workspace/menu-plans/${encodeURIComponent(planId)}/scale/undo`,
        { method: 'POST', body: '{}' },
        []
      );
      if (res.handled) return;
      if (!res.ok) { showToast(res.data?.error || 'Không thể hoàn tác.'); return; }
    } else {
      const res = MealFacade.undoLastMacroScale(planId);
      if (!res.ok) { showToast(res.error); return; }
    }
    haptic(10);
    render();
    showToast('Đã hoàn tác cân chỉnh thực đơn');
  });
}

function bindDynamicEvents() {
  const state = MealFacade.getState();

  document.getElementById('btn-banner-signin')?.addEventListener('click', () => {
    openAuthSheet('Đăng nhập hoặc tạo tài khoản để lưu tùy chỉnh vào Personal Workspace riêng.', 'login');
  });
  document.getElementById('btn-banner-retry-sync')?.addEventListener('click', () => {
    bootstrapCloudSession();
  });

  document.querySelectorAll('[data-select-menu]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.selectMenu;
      if (state.activeMenuId === id) return;
      MealFacade.setActiveMenu(id);
      syncAuthenticatedPreference('thực đơn đang chọn');
      render();
      if (!isOfflineReadOnly()) {
        showToast(`Đã chuyển sang bộ: ${MealFacade.getActivePreset().fullName}`);
      }
    });
  });

  document.querySelectorAll('[data-open-menu-picker]').forEach((btn) => {
    btn.addEventListener('click', openMenuPickerSheet);
  });

  document.querySelectorAll('[data-open-macro-target]').forEach((btn) => {
    btn.addEventListener('click', openMacroTargetSheet);
  });

  if (state.activeTab === 'shop') {
    setupSwipeableShopLists();

    document.getElementById('btn-dismiss-onboarding')?.addEventListener('click', () => {
      MealFacade.dismissOnboarding();
      syncAuthenticatedPreference('hướng dẫn');
      render();
    });

    document.getElementById('btn-open-catalog-pantry')?.addEventListener('click', openCatalogSheet);

    document.getElementById('btn-toggle-pantry')?.addEventListener('click', () => {
      MealFacade.togglePantry();
      haptic(6);
      render();
    });

    document.querySelectorAll('[data-shop-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        MealFacade.setShopScope(btn.dataset.shopMode);
        haptic(6);
        render();
      });
    });

    document.querySelectorAll('[data-shop-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        MealFacade.setShopScope('day', btn.dataset.shopDay);
        haptic(6);
        render();
      });
    });

    document.querySelectorAll('[data-store]').forEach((btn) => {
      btn.addEventListener('click', () => {
        MealFacade.setStoreFilter(btn.dataset.store);
        haptic(6);
        render();
      });
    });

    document.querySelectorAll('[data-clear-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.clearFilter;
        if (kind === 'cat') MealFacade.setCategoryFilter('Tất cả');
        else if (kind === 'search') MealFacade.setSearchQuery('');
        else if (kind === 'hide') MealFacade.toggleHideChecked();
        else MealFacade.resetShopFilters();
        haptic(6);
        render();
      });
    });

    document.getElementById('btn-tpl-notice-open')?.addEventListener('click', openTemplateSyncSheet);
    document.getElementById('btn-tpl-notice-dismiss')?.addEventListener('click', () => {
      templateSyncState.dismissedNotice = true;
      render();
    });

    document.getElementById('btn-shop-add-adhoc')?.addEventListener('click', async () => {
      if (!(await ensureCanEditWorkspace(null, 'thêm món mua thêm'))) return;
      openAdhocEditorSheet(null);
    });

    document.getElementById('btn-toggle-instock')?.addEventListener('click', () => {
      MealFacade.toggleInStock();
      haptic(6);
      render();
    });

    document.querySelectorAll('[data-toggle-key]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const row = btn.closest('.shop-row');
        const name = row?.dataset.itemName || '';
        const next = await guardWrite('đánh dấu món đã mua', () => MealFacade.toggleShopItem(btn.dataset.toggleKey));
        if (next === false) return;
        haptic(12);
        announceLive(`${name || 'Món'}: ${next ? 'đã bỏ giỏ' : 'đã bỏ chọn'}`);
        render();
      });
    });

    document.querySelectorAll('[data-open-item]').forEach((el) => {
      el.addEventListener('click', () => {
        openItemSheet(el.dataset.openItem, false);
      });
    });

    document.querySelectorAll('[data-open-instock]').forEach((el) => {
      el.addEventListener('click', () => {
        openItemSheet(el.dataset.openInstock, true);
      });
    });
  } else if (state.activeTab === 'menu') {
    bindMenuSummaryToggle();

    const syncActiveDayUI = (dayId) => {
      if (MealFacade.getState().activeDay === dayId) return;
      MealFacade.setActiveDay(dayId);
      haptic(6);
      renderHeader();
      const day = MealFacade.getMenuViewModel().activeDayObj;
      const summary = document.getElementById('menu-day-summary');
      if (summary) {
        summary.innerHTML = buildMenuSummaryInner(day);
        bindMenuSummaryToggle();
      }
      document.querySelectorAll('[data-day-pill]').forEach((pill) => {
        const active = pill.dataset.dayPill === dayId;
        pill.classList.toggle('is-active', active);
        if (active) {
          pill.setAttribute('aria-current', 'true');
          pill.scrollIntoView({ behavior: reduceMotion() ? 'instant' : 'smooth', inline: 'center', block: 'nearest' });
        } else {
          pill.removeAttribute('aria-current');
        }
      });
    };

    wireHorizontalPager('menu-pager', state.activeDay, syncActiveDayUI);

    document.querySelectorAll('[data-day-pill]').forEach((pill) => {
      pill.addEventListener('click', () => {
        const id = pill.dataset.dayPill;
        const pager = document.getElementById('menu-pager');
        const target = pager?.querySelector(`[data-pane-id="${id}"]`);
        if (target && pager) {
          pager.scrollTo({ left: target.offsetLeft, behavior: reduceMotion() ? 'instant' : 'smooth' });
        }
        syncActiveDayUI(id);
      });
    });

    document.querySelectorAll('.meal-card[data-meal-day]').forEach((card) => {
      card.addEventListener('click', () => {
        openMealSheet(card.dataset.mealDay, Number(card.dataset.mealIdx));
      });
    });

    document.querySelectorAll('[data-add-meal-day]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!(await ensureCanEditWorkspace(null, 'thêm bữa ăn mới'))) return;
        openMealEditorSheet(btn.dataset.planId, btn.dataset.addMealDay, null);
      });
    });

    document.querySelectorAll('[data-meal-edit]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!(await ensureCanEditWorkspace(null, 'chỉnh sửa bữa ăn'))) return;
        openMealEditorSheet(MealFacade.getActivePreset().id, btn.dataset.mealDay, btn.dataset.mealEdit);
      });
    });

    const moveMeal = async (dayId, mealId, delta) => {
      if (!(await ensureCanEditWorkspace(null, 'sắp xếp bữa ăn'))) return;
      const plan = MealFacade.getActivePreset();
      const day = plan.mealPlan.find((d) => d.id === dayId);
      if (!day) return;
      const idx = day.meals.findIndex((m) => m.id === mealId);
      const nextIdx = idx + delta;
      if (idx < 0 || nextIdx < 0 || nextIdx >= day.meals.length) return;
      const ids = day.meals.map((m) => m.id);
      [ids[idx], ids[nextIdx]] = [ids[nextIdx], ids[idx]];
      if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
        const res = await applyCloudWorkspaceMutation(
          `/api/workspace/menu-plans/${encodeURIComponent(plan.id)}/days/${encodeURIComponent(dayId)}/meals/reorder`,
          { method: 'PUT', body: JSON.stringify({ mealIds: ids }) },
          []
        );
        if (res.handled) return;
        if (!res.ok) { showToast(res.data?.error || 'Không thể sắp xếp bữa ăn.'); return; }
      } else {
        const res = MealFacade.reorderDayMeals(plan.id, dayId, ids);
        if (!res.ok) { showToast(res.error); return; }
      }
      haptic(8);
      render();
    };
    document.querySelectorAll('[data-meal-up]').forEach((btn) => {
      btn.addEventListener('click', () => moveMeal(btn.dataset.mealDay, btn.dataset.mealUp, -1));
    });
    document.querySelectorAll('[data-meal-down]').forEach((btn) => {
      btn.addEventListener('click', () => moveMeal(btn.dataset.mealDay, btn.dataset.mealDown, 1));
    });
  } else if (state.activeTab === 'prep') {
    document.getElementById('btn-manage-timers')?.addEventListener('click', openTimersManagerSheet);
    document.getElementById('btn-add-prep-step')?.addEventListener('click', async () => {
      if (!(await ensureCanEditWorkspace(null, 'thêm bước sơ chế'))) return;
      openPrepStepEditorSheet(null);
    });

    document.querySelectorAll('[data-prep-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await guardWrite('đánh dấu bước sơ chế', () => MealFacade.togglePrepStep(btn.dataset.prepId));
        if (ok === false) return;
        render();
      });
    });

    document.querySelectorAll('[data-prep-up]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        movePrepStep(btn.dataset.prepUp, -1);
      });
    });
    document.querySelectorAll('[data-prep-down]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        movePrepStep(btn.dataset.prepDown, 1);
      });
    });
    document.querySelectorAll('[data-prep-edit]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!(await ensureCanEditWorkspace(null, 'chỉnh sửa bước sơ chế'))) return;
        const step = (MealFacade.getActivePreset().prepSteps || []).find((s) => s.id === btn.dataset.prepEdit);
        if (step) openPrepStepEditorSheet(step);
      });
    });

    document.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        clearInterval(timerState.intervalId);
        const secs = Number(btn.dataset.preset);
        timerState = {
          presetId: btn.dataset.presetId || null,
          seconds: secs,
          total: secs,
          label: btn.dataset.presetLabel,
          running: false,
          intervalId: null
        };
        haptic(8);
        render();
      });
    });

    document.getElementById('btn-timer-toggle')?.addEventListener('click', () => {
      haptic(12);
      if (timerState.running) {
        clearInterval(timerState.intervalId);
        timerState.running = false;
        timerState.intervalId = null;
      } else {
        if (timerState.seconds <= 0) timerState.seconds = timerState.total;
        timerState.running = true;
        timerState.intervalId = setInterval(() => {
          timerState.seconds -= 1;
          const disp = document.getElementById('timer-display');
          if (disp) disp.textContent = formatTimer(Math.max(0, timerState.seconds));
          const fill = document.getElementById('timer-progress-fill');
          if (fill) fill.style.width = `${getTimerPct()}%`;
          if (timerState.seconds <= 0) {
            clearInterval(timerState.intervalId);
            timerState.running = false;
            timerState.intervalId = null;
            haptic([40, 60, 40]);
            showToast('Hết giờ! Kiểm tra món ăn ngay.');
            render();
          }
        }, 1000);
      }
      render();
    });

    document.getElementById('btn-timer-reset')?.addEventListener('click', () => {
      clearInterval(timerState.intervalId);
      timerState.running = false;
      timerState.intervalId = null;
      timerState.seconds = timerState.total;
      render();
    });
  } else if (state.activeTab === 'guide') {
    document.querySelectorAll('[data-open-article]').forEach((card) => {
      card.addEventListener('click', () => {
        openArticleSheet(card.dataset.openArticle);
      });
    });
  }
}

/* ==========================================================================
   Same-Document View Transitions & Global Dialog Wiring
   ========================================================================== */
function switchTab(nextTab, viaKeyboard = false) {
  const state = MealFacade.getState();
  const scroller = document.getElementById('scroll-viewport');
  if (state.activeTab === nextTab) {
    scroller?.scrollTo({ top: 0, behavior: reduceMotion() ? 'instant' : 'smooth' });
    return;
  }
  MealFacade.setTab(nextTab);
  haptic(8);
  try { history.replaceState(null, '', `#${nextTab}`); } catch (e) {}

  const apply = () => {
    render();
    if (scroller) scroller.scrollTop = 0;
  };

  const routeFocus = () => {
    if (viaKeyboard) document.getElementById('header-title')?.focus();
  };

  if (!document.startViewTransition || reduceMotion()) {
    apply();
    routeFocus();
    return;
  }
  const vt = document.startViewTransition(apply);
  vt.finished.finally(routeFocus);
}

document.querySelectorAll('.app-dock-btn').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    switchTab(btn.dataset.nav, e.detail === 0);
  });
});

document.getElementById('btn-tools-open')?.addEventListener('click', openToolsSheet);
document.getElementById('btn-auth-open')?.addEventListener('click', () => {
  if (cloudState.user) {
    openToolsSheet();
  } else {
    openAuthSheet('Đăng nhập hoặc tạo tài khoản để lưu thay đổi vào Personal Workspace riêng.', 'login');
  }
});
document.addEventListener('dragstart', (e) => {
  if (e.target?.tagName === 'IMG') e.preventDefault();
});

const mealDialog = document.getElementById('meal-dialog');
const itemDialog = document.getElementById('item-dialog');
const editQtyDialog = document.getElementById('edit-qty-dialog');
const catalogDialog = document.getElementById('catalog-dialog');
const resetDialog = document.getElementById('reset-dialog');
const filterDialog = document.getElementById('filter-dialog');
const toolsDialog = document.getElementById('tools-dialog');
const articleDialog = document.getElementById('article-dialog');
const menuPickerDialog = document.getElementById('menu-picker-dialog');
const macroTargetDialog = document.getElementById('macro-target-dialog');
const authDialog = document.getElementById('auth-dialog');
const foodEditorDialog = document.getElementById('food-editor-dialog');
const storesDialog = document.getElementById('stores-dialog');
const storeEditorDialog = document.getElementById('store-editor-dialog');
const tripsDialog = document.getElementById('trips-dialog');
const menuPlanEditorDialog = document.getElementById('menu-plan-editor-dialog');
const mealEditorDialog = document.getElementById('meal-editor-dialog');
const adhocEditorDialog = document.getElementById('adhoc-editor-dialog');
const prepStepEditorDialog = document.getElementById('prep-step-editor-dialog');
const timersDialog = document.getElementById('timers-dialog');
const templateSyncDialog = document.getElementById('template-sync-dialog');

[mealDialog, itemDialog, editQtyDialog, catalogDialog, resetDialog, filterDialog, toolsDialog, articleDialog, menuPickerDialog, macroTargetDialog, authDialog, foodEditorDialog, storesDialog, storeEditorDialog, tripsDialog, menuPlanEditorDialog, mealEditorDialog, adhocEditorDialog, prepStepEditorDialog, timersDialog, templateSyncDialog].forEach(wireBottomSheet);

document.getElementById('btn-meal-dialog-close')?.addEventListener('click', () => closeTopLayer(mealDialog));
document.getElementById('btn-item-dialog-close')?.addEventListener('click', () => closeTopLayer(itemDialog));
document.getElementById('btn-edit-qty-close')?.addEventListener('click', () => closeTopLayer(editQtyDialog));
document.getElementById('btn-catalog-dialog-close')?.addEventListener('click', () => closeTopLayer(catalogDialog));
document.getElementById('btn-tools-close')?.addEventListener('click', () => closeTopLayer(toolsDialog));
document.getElementById('btn-article-close')?.addEventListener('click', () => closeTopLayer(articleDialog));
document.getElementById('btn-menu-picker-close')?.addEventListener('click', () => closeTopLayer(menuPickerDialog));
document.getElementById('btn-macro-target-close')?.addEventListener('click', () => closeTopLayer(macroTargetDialog));
document.getElementById('btn-auth-close')?.addEventListener('click', () => closeTopLayer(authDialog));
document.getElementById('btn-food-editor-close')?.addEventListener('click', () => closeTopLayer(foodEditorDialog));
document.getElementById('btn-food-editor-save')?.addEventListener('click', saveFoodEditorSheet);
document.getElementById('btn-stores-close')?.addEventListener('click', () => closeTopLayer(storesDialog));
document.getElementById('btn-store-editor-close')?.addEventListener('click', () => closeTopLayer(storeEditorDialog));
document.getElementById('btn-store-editor-save')?.addEventListener('click', saveStoreEditorSheet);
document.getElementById('btn-trips-close')?.addEventListener('click', () => closeTopLayer(tripsDialog));
document.getElementById('btn-trips-save')?.addEventListener('click', saveTripsSheet);
document.getElementById('btn-menu-plan-editor-close')?.addEventListener('click', () => closeTopLayer(menuPlanEditorDialog));
document.getElementById('btn-menu-plan-editor-save')?.addEventListener('click', saveMenuPlanEditorSheet);
document.getElementById('btn-meal-editor-close')?.addEventListener('click', () => closeTopLayer(mealEditorDialog));
document.getElementById('btn-meal-editor-save')?.addEventListener('click', saveMealEditorSheet);
document.getElementById('btn-adhoc-editor-close')?.addEventListener('click', () => closeTopLayer(adhocEditorDialog));
document.getElementById('btn-adhoc-editor-save')?.addEventListener('click', saveAdhocEditorSheet);
document.getElementById('btn-prep-step-editor-close')?.addEventListener('click', () => closeTopLayer(prepStepEditorDialog));
document.getElementById('btn-prep-step-editor-save')?.addEventListener('click', savePrepStepEditorSheet);
document.getElementById('btn-timers-close')?.addEventListener('click', () => closeTopLayer(timersDialog));
document.getElementById('btn-template-sync-close')?.addEventListener('click', () => closeTopLayer(templateSyncDialog));

document.getElementById('btn-macro-target-scale')?.addEventListener('click', async () => {
  const kVal = document.getElementById('macro-kcal-input')?.value;
  const pVal = document.getElementById('macro-p-input')?.value;
  if (!(await ensureCanEditWorkspace(macroTargetDialog, 'cân chỉnh thực đơn theo mục tiêu'))) return;
  const planId = MealFacade.getActivePreset().id;
  let changedCount = 0;
  if (cloudState.enabled && MealFacade.getMode() === 'authenticated') {
    const res = await applyCloudWorkspaceMutation(
      `/api/workspace/menu-plans/${encodeURIComponent(planId)}/scale`,
      { method: 'POST', body: JSON.stringify({ kcal: Number(kVal), p: Number(pVal), saveTarget: true }) },
      ['macro-target-dialog']
    );
    if (res.handled) return;
    if (!res.ok) {
      showToast(res.data?.error || 'Không thể cân chỉnh thực đơn.');
      return;
    }
    changedCount = res.data?.changedCount || 0;
  } else {
    const res = MealFacade.applyMacroScale(kVal, pVal, { presetId: planId, saveTarget: true });
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    changedCount = res.changedCount || 0;
  }
  await closeTopLayer(macroTargetDialog);
  render();
  showToast(`Đã cân chỉnh ${changedCount} nguyên liệu. Nhấn Hoàn tác để khôi phục.`);
});

document.getElementById('btn-macro-target-save')?.addEventListener('click', async () => {
  const kVal = document.getElementById('macro-kcal-input')?.value;
  const pVal = document.getElementById('macro-p-input')?.value;
  const res = await guardWrite(
    'lưu mục tiêu Calo & Đạm',
    () => MealFacade.setCustomTargets(kVal, pVal),
    { activeDialog: macroTargetDialog }
  );
  if (res === false) return;
  if (!res.ok) {
    renderMacroLivePreview(kVal, pVal);
    showToast(res.error);
    return;
  }
  await closeTopLayer(macroTargetDialog);
  render();
  const active = MealFacade.getActiveTargets();
  showToast(active.isCustom
    ? `Đã lưu mục tiêu: ${active.kcal.toLocaleString('vi-VN')} kcal · ${active.p}g P (chưa thay đổi thực đơn)`
    : 'Đã đưa mục tiêu về mức mặc định (chưa thay đổi thực đơn)');
});

document.getElementById('btn-macro-target-reset')?.addEventListener('click', async () => {
  const defaults = MealFacade.getDefaultTargets();
  const ok = await guardWrite(
    'đưa mục tiêu về mặc định',
    () => MealFacade.resetCustomTargets(),
    { activeDialog: macroTargetDialog }
  );
  if (ok === false) return;
  await closeTopLayer(macroTargetDialog);
  render();
  showToast(`Đã về mặc định (${defaults.kcal.toLocaleString('vi-VN')} kcal · ${defaults.p}g P)`);
});

document.getElementById('btn-filter-apply')?.addEventListener('click', () => closeTopLayer(filterDialog));
document.getElementById('btn-filter-reset')?.addEventListener('click', () => {
  MealFacade.resetShopFilters();
  haptic(10);
  renderFilterSheet();
  render();
  showToast('Đã đặt lại bộ lọc mặc định');
});

document.getElementById('btn-edit-qty-save')?.addEventListener('click', async () => {
  if (!currentEditTarget) return;
  const qtyRaw = Number(document.getElementById('edit-qty-input')?.value);
  const qty = Number.isFinite(qtyRaw) && qtyRaw >= 0 ? +qtyRaw.toFixed(2) : 0;
  const priceStr = (document.getElementById('edit-price-input')?.value || '').trim();
  const customPrice = priceStr === '' ? null : Math.max(0, Math.round(Number(priceStr) || 0));

  const ok = await guardWrite(
    'lưu số lượng thực mua',
    () => MealFacade.savePurchaseOverride(currentEditTarget.checkKey, qty, customPrice),
    { activeDialog: editQtyDialog }
  );
  if (ok === false) return;
  const savedName = currentEditTarget.name;
  const savedUnit = currentEditTarget.packUnit;
  await closeTopLayer(editQtyDialog);
  render();
  showToast(qty > 0 ? `Đã lưu ${fmtQty(qty, savedUnit)}: ${savedName}` : `Đã cập nhật chưa mua (0): ${savedName}`);
});

document.getElementById('btn-edit-qty-reset')?.addEventListener('click', async () => {
  if (!currentEditTarget) return;
  const ok = await guardWrite(
    'đưa số lượng về mức quy định',
    () => MealFacade.resetPurchaseOverride(currentEditTarget.checkKey),
    { activeDialog: editQtyDialog }
  );
  if (ok === false) return;
  await closeTopLayer(editQtyDialog);
  render();
  showToast('Đã đưa số lượng về mức quy định');
});

document.getElementById('btn-reset-cancel')?.addEventListener('click', () => closeTopLayer(resetDialog));
document.getElementById('btn-reset-confirm')?.addEventListener('click', async () => {
  const ok = await guardWrite(
    'đặt lại danh sách cho tuần mới',
    () => MealFacade.resetWeek(),
    { activeDialog: resetDialog }
  );
  if (ok === false) return;
  await closeTopLayer(resetDialog);
  render();
  showToast('Đã đặt lại danh sách cho tuần mới');
});

(function initPwaAutoUpdate() {
  if (!location.protocol.startsWith('http')) return;

  const RELOAD_KEY = 'meal_pwa_reloaded_ver';
  const CHECK_INTERVAL_MS = 20000;
  const currentBuild = document.querySelector('meta[name="app-build"]')?.getAttribute('content') || 'dev';

  let registration = null;
  let pendingRemoteVersion = '';
  let lastCheckAt = 0;
  let reloadScheduled = false;
  let waitingForDialogClose = false;
  const hadController = !!('serviceWorker' in navigator && navigator.serviceWorker.controller);

  function executeReload(targetVersion) {
    if (reloadScheduled) return;
    try {
      if (targetVersion && sessionStorage.getItem(RELOAD_KEY) === targetVersion) return;
      sessionStorage.setItem(RELOAD_KEY, targetVersion || 'sw');
    } catch (e) {}
    reloadScheduled = true;
    location.reload();
  }

  function triggerSafeReload(targetVersion) {
    if (reloadScheduled) return;
    try {
      if (targetVersion && sessionStorage.getItem(RELOAD_KEY) === targetVersion) return;
    } catch (e) {}

    const openDialog = document.querySelector('dialog[open]');
    if (openDialog) {
      if (waitingForDialogClose) return;
      waitingForDialogClose = true;
      const onClose = () => {
        waitingForDialogClose = false;
        if (!document.querySelector('dialog[open]')) {
          executeReload(targetVersion);
        } else {
          triggerSafeReload(targetVersion);
        }
      };
      openDialog.addEventListener('close', onClose, { once: true });
      return;
    }
    executeReload(targetVersion);
  }

  function watchInstallingWorker(worker) {
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) {
        worker.postMessage({ type: 'SKIP_WAITING' });
      }
    });
  }

  async function checkForAppUpdate(force = false) {
    if (navigator.onLine === false) return;
    const now = Date.now();
    if (!force && now - lastCheckAt < CHECK_INTERVAL_MS) return;
    lastCheckAt = now;

    if (registration) {
      registration.update().catch(() => {});
    }

    if (currentBuild === 'dev') return;
    try {
      const res = await fetch(`./version.json?t=${now}`, { cache: 'no-store' });
      if (!res || !res.ok) return;
      const data = await res.json();
      if (data && typeof data.version === 'string' && data.version && data.version !== currentBuild) {
        pendingRemoteVersion = data.version;
        if (registration) {
          registration.update().catch(() => {});
        }
        setTimeout(() => triggerSafeReload(data.version), 1200);
      }
    } catch (e) {}
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) {
        triggerSafeReload(pendingRemoteVersion || 'sw');
      }
    });
  }

  window.addEventListener('load', () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          registration = reg;
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
          reg.addEventListener('updatefound', () => watchInstallingWorker(reg.installing));
          checkForAppUpdate(true);
        })
        .catch(() => {
          checkForAppUpdate(true);
        });
    } else {
      checkForAppUpdate(true);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForAppUpdate(false);
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) checkForAppUpdate(false);
  });
  window.addEventListener('focus', () => checkForAppUpdate(false));
  window.addEventListener('online', () => checkForAppUpdate(false));
})();

window.addEventListener('offline', () => {
  if (!cloudState.enabled) return;
  cloudState.syncStatus = 'offline';
  render();
});

window.addEventListener('online', () => {
  if (!cloudState.enabled) return;
  bootstrapCloudSession();
});

render();
if (cloudState.enabled) {
  bootstrapCloudSession();
}
