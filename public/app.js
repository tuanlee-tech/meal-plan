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
   Bottom Sheet 1: Meal Macro Breakdown
   ========================================================================== */
function openMealSheet(dayId, mealIdx) {
  const detail = MealFacade.getMealDetail(dayId, mealIdx);
  if (!detail) return;
  const { day, meal, totals: mt, imgSrc } = detail;

  const rowsHtml = meal.items.map((it) => `
    <tr>
      <td style="font-weight:500;color:var(--app-text);line-height:1.35">
        ${escapeHtml(it.name)}
        ${it.isScaled ? '<span class="scaled-item-tag">đã chỉnh</span>' : ''}
      </td>
      <td style="font-weight:700">${Math.round(it.kcal)}</td>
      <td style="font-weight:600;color:var(--tone-amber-ink)">${fmtNum(it.p)}</td>
      <td style="font-weight:600;color:var(--tone-sky-ink)">${fmtNum(it.c)}</td>
      <td style="font-weight:600;color:var(--tone-rose-ink)">${fmtNum(it.f)}</td>
    </tr>
  `).join('');

  const dialog = document.getElementById('meal-dialog');
  document.getElementById('meal-dialog-body').innerHTML = `
    <div class="meal-hero meal-hero--sheet">
      <img src="${imgSrc}" alt="${escapeHtml(meal.title)}" width="640" height="400" />
      <div class="meal-hero-shade"></div>
      <div class="meal-hero-top">
        <span class="glass-pill">Bữa ${escapeHtml(meal.type)}</span>
        <span class="glass-pill glass-pill--light">${escapeHtml(meal.method)}</span>
      </div>
      <div class="meal-hero-bottom">
        <p style="font-size:11px;font-weight:600;opacity:0.86;margin-bottom:2px">${escapeHtml(day.label)}</p>
        <h1 id="meal-dialog-title" class="meal-hero-title">${escapeHtml(meal.title)}</h1>
      </div>
    </div>
    <div style="padding:16px;display:flex;flex-direction:column;gap:14px">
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
        <p class="section-title" style="margin-bottom:8px">Chi tiết từng nguyên liệu</p>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Thực phẩm</th>
                <th>Kcal</th>
                <th style="color:var(--tone-amber-ink)">P(g)</th>
                <th style="color:var(--tone-sky-ink)">C(g)</th>
                <th style="color:var(--tone-rose-ink)">F(g)</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
              <tr class="is-total">
                <td>Tổng bữa</td>
                <td style="color:var(--app-accent-ink)">${Math.round(mt.kcal)}</td>
                <td style="color:var(--tone-amber-ink)">${fmtNum(mt.p)}</td>
                <td style="color:var(--tone-sky-ink)">${fmtNum(mt.c)}</td>
                <td style="color:var(--tone-rose-ink)">${fmtNum(mt.f)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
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

  const dialog = document.getElementById('item-dialog');
  document.getElementById('item-dialog-body').innerHTML = `
    <div style="padding:8px 16px 16px;display:flex;flex-direction:column;gap:14px">
      <div style="display:flex;align-items:center;gap:14px">
        <img src="${base.img}" alt="${escapeHtml(base.name)}" width="84" height="84" style="width:84px;height:84px;border-radius:20px;object-fit:cover;border:1px solid var(--app-border);background:var(--app-surface-subtle);flex:none" />
        <div style="min-inline-size:0;display:flex;flex-direction:column;gap:5px">
          <div style="display:flex;flex-wrap:wrap;gap:5px">
            <span class="badge badge--${st.tone}">${escapeHtml(st.label)}</span>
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

  const actionBtn = document.getElementById('btn-item-dialog-toggle');
  const editBtn = document.getElementById('btn-item-dialog-edit');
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
        <img src="${scopedItem.img}" alt="${escapeHtml(scopedItem.name)}" width="56" height="56" style="width:56px;height:56px;border-radius:16px;object-fit:cover;border:1px solid var(--app-border);flex:none" />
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
   Bottom Sheet 4: Food Warehouse & Price Editor (Kho & Giá)
   ========================================================================== */
function renderCatalogSheet() {
  const state = MealFacade.getState();
  const { foods, totalCount, overrideCount, estimatedCount } = MealFacade.getCatalogViewModel();
  const cats = ['Tất cả', 'Giá ước lượng', ...MealFacade.getFoodCategories()];
  const storeOptions = [...MealFacade.getStores(), MealFacade.getStoreMeta('pantry')];

  const bodyEl = document.getElementById('catalog-dialog-body');
  const prevScroll = bodyEl.scrollTop;

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:12px">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div>
          <h1 id="catalog-dialog-title" class="sheet-title">Kho thực phẩm &amp; Giá</h1>
          <p style="font-size:12px;color:var(--app-muted);margin-top:2px">${totalCount} thực phẩm · ${estimatedCount} giá ước lượng</p>
        </div>
        ${overrideCount > 0 ? `<button id="btn-catalog-reset-all" type="button" class="filter-pill" style="height:32px;min-block-size:32px;font-size:11px;padding:0 10px;color:var(--tone-rose-ink)">Khôi phục (${overrideCount})</button>` : ''}
      </div>

      <div class="search-wrap">
        <span class="search-icon">${icon('search')}</span>
        <input id="catalog-search-input" class="search-input" type="search" value="${escapeHtml(state.catalogSearch)}" placeholder="Tìm trong ${totalCount} thực phẩm..." aria-label="Tìm thực phẩm trong kho" />
      </div>

      <div class="filter-pills-wrap">
        ${cats.map((c) => `<button type="button" data-catalog-cat="${c}" class="filter-pill ${state.catalogFilter === c ? 'is-active' : ''}">${c}${c === 'Giá ước lượng' ? ` (${estimatedCount})` : ''}</button>`).join('')}
      </div>

      <div class="catalog-list">
        ${foods.length === 0 ? `
          <div class="bento-card bento-card--warm" style="text-align:center;padding:24px 16px">
            <p style="font-size:14px;font-weight:600">Không tìm thấy thực phẩm phù hợp</p>
          </div>
        ` : foods.map((f) => {
          const st = MealFacade.getStoreMeta(f.store);
          const isEditing = state.editingCatalogId === f.id;
          return `
            <div class="catalog-card ${f.isOverridden ? 'is-overridden' : ''}" data-catalog-card="${f.id}">
              <div class="catalog-card-top">
                <div style="min-inline-size:0;display:flex;flex-direction:column;gap:4px">
                  <p style="font-size:14px;font-weight:700;color:var(--app-text);line-height:1.3">${escapeHtml(f.name)}</p>
                  <div style="display:flex;flex-wrap:wrap;gap:5px">
                    <span class="badge badge--${st.tone}">${escapeHtml(st.short)}</span>
                    <span class="badge badge--neutral">${escapeHtml(f.cat)}</span>
                    ${f.isOverridden ? '<span class="badge badge--emerald">Đã sửa giá</span>' : (f.estimated ? '<span class="badge badge--amber">Giá ước lượng</span>' : '')}
                  </div>
                </div>
                <button type="button" class="shop-edit-btn ${isEditing || f.isOverridden ? 'is-edited' : ''}" data-catalog-edit="${f.id}" aria-label="Sửa giá ${escapeHtml(f.name)}">
                  ${icon('edit')}
                </button>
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

              ${isEditing ? `
                <div class="catalog-edit-panel">
                  <div class="form-grid-2">
                    <div class="form-field">
                      <label class="form-label" for="cat-price-${f.id}">Giá pack (đ)</label>
                      <input id="cat-price-${f.id}" class="form-input tabular-nums" type="number" inputmode="numeric" step="500" min="0" value="${f.packPrice}" />
                    </div>
                    <div class="form-field">
                      <label class="form-label" for="cat-size-${f.id}">Định lượng (${escapeHtml(f.packUnit)})</label>
                      <input id="cat-size-${f.id}" class="form-input tabular-nums" type="number" inputmode="decimal" step="any" min="1" value="${fmtNum(f.packSize)}" />
                    </div>
                  </div>
                  <div class="form-grid-2">
                    <div class="form-field">
                      <label class="form-label" for="cat-label-${f.id}">Quy cách hiển thị</label>
                      <input id="cat-label-${f.id}" class="form-input form-input--text" type="text" value="${escapeHtml(f.packLabel)}" />
                    </div>
                    <div class="form-field">
                      <label class="form-label" for="cat-store-${f.id}">Nơi mua</label>
                      <select id="cat-store-${f.id}" class="form-select">
                        ${storeOptions.map((opt) => `<option value="${escapeHtml(opt.id)}" ${f.store === opt.id ? 'selected' : ''}>${escapeHtml(opt.short)}</option>`).join('')}
                      </select>
                    </div>
                  </div>
                  <div style="display:flex;gap:8px">
                    <button type="button" class="app-btn-accent" style="height:40px;font-size:13px" data-catalog-save="${f.id}">Lưu giá</button>
                    ${f.isOverridden ? `<button type="button" class="app-btn-secondary" style="height:40px;font-size:13px" data-catalog-restore="${f.id}">Mặc định</button>` : ''}
                    <button type="button" class="app-btn-secondary" style="height:40px;font-size:13px" data-catalog-cancel="${f.id}">Đóng</button>
                  </div>
                </div>
              ` : ''}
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

  bodyEl.querySelectorAll('[data-catalog-edit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (isGuestMode()) {
        await closeTopLayer(document.getElementById('catalog-dialog'));
        openAuthSheet('Đăng nhập để chỉnh giá và quy cách trong Kho thực phẩm của bạn.', 'login');
        return;
      }
      if (isOfflineReadOnly()) {
        showToast('Đang ngoại tuyến (chỉ đọc) — Không thể lưu thay đổi lúc này.');
        return;
      }
      const id = btn.dataset.catalogEdit;
      MealFacade.setEditingCatalogId(state.editingCatalogId === id ? null : id);
      haptic(6);
      renderCatalogSheet();
    });
  });

  bodyEl.querySelectorAll('[data-catalog-cancel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      MealFacade.setEditingCatalogId(null);
      renderCatalogSheet();
    });
  });

  bodyEl.querySelectorAll('[data-catalog-save]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.catalogSave;
      const base = MealFacade.getFoodById(id);
      if (!base) return;
      const packPrice = Math.max(0, Math.round(Number(document.getElementById(`cat-price-${id}`)?.value) || 0));
      const packSize = Math.max(1, Number(document.getElementById(`cat-size-${id}`)?.value) || base.packSize);
      const packLabel = (document.getElementById(`cat-label-${id}`)?.value || '').trim() || base.packLabel;
      const store = document.getElementById(`cat-store-${id}`)?.value || base.store;

      const ok = await guardWrite(
        'lưu giá thực phẩm',
        () => MealFacade.saveCatalogOverride(id, { packPrice, packSize, packLabel, store }),
        { activeDialog: document.getElementById('catalog-dialog') }
      );
      if (ok === false) return;
      haptic(12);
      renderCatalogSheet();
      render();
      showToast(`Đã cập nhật giá: ${base.name} (${fmtVnd(packPrice)})`);
    });
  });

  bodyEl.querySelectorAll('[data-catalog-restore]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.catalogRestore;
      const ok = await guardWrite(
        'khôi phục giá mặc định',
        () => MealFacade.resetCatalogOverride(id),
        { activeDialog: document.getElementById('catalog-dialog') }
      );
      if (ok === false) return;
      haptic(10);
      renderCatalogSheet();
      render();
      showToast('Đã khôi phục giá mặc định cho món này');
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

/* ==========================================================================
   Bottom Sheet 6: Filter & Scope Sheet (Facade)
   ========================================================================== */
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
        <span class="form-label">Chế độ xem danh sách</span>
        <div class="segmented segmented--3" role="group" aria-label="Chế độ đi chợ">
          <button data-f-mode="${escapeHtml(firstTripId)}" type="button" class="seg-btn ${isTwoTrips ? 'is-active' : ''}">${trips.length} đợt</button>
          <button data-f-mode="week" type="button" class="seg-btn ${state.shopMode === 'week' ? 'is-active' : ''}">Cả tuần</button>
          <button data-f-mode="day" type="button" class="seg-btn ${state.shopMode === 'day' ? 'is-active' : ''}">Theo ngày</button>
        </div>
        ${isTwoTrips ? `
          <div class="segmented segmented--${Math.max(1, Math.min(3, trips.length))}" style="margin-top:6px">
            ${trips.map((tr) => `
              <button data-f-mode="${escapeHtml(tr.id)}" type="button" class="seg-btn ${state.shopMode === tr.id ? 'is-active' : ''}">${escapeHtml(tr.fullLabel)}</button>
            `).join('')}
          </div>
        ` : ''}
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
        <span class="form-label">Nơi mua</span>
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
  document.getElementById('btn-tools-theme')?.addEventListener('click', () => {
    const nextDark = MealFacade.toggleTheme();
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated' && navigator.onLine !== false) {
      queueCloudStateSync();
    }
    applyTheme();
    haptic(8);
    renderToolsSheet();
    showToast(nextDark ? 'Đã bật giao diện tối' : 'Đã bật giao diện sáng');
  });
  document.getElementById('btn-tools-onboarding')?.addEventListener('click', async () => {
    await closeTopLayer(toolsDialog);
    MealFacade.showOnboarding();
    if (cloudState.enabled && MealFacade.getMode() === 'authenticated' && navigator.onLine !== false) {
      queueCloudStateSync();
    }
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
        <button type="button" data-open-menu-picker class="menu-theme-compare-btn" aria-label="So sánh 4 menu thực đơn">
          ${icon('layers')}
          <span>So sánh 4 menu</span>
        </button>
      </div>
      <div class="menu-theme-rail" role="group" aria-label="Danh sách menu">
        ${presets.map((p) => `
          <button type="button" data-select-menu="${p.id}" class="menu-theme-pill ${p.id === active.id ? 'is-active' : ''}" aria-pressed="${p.id === active.id}">
            <span>${escapeHtml(p.name)}</span>
          </button>
        `).join('')}
      </div>
    </section>
  `;
}

function openMenuPickerSheet() {
  const presets = MealFacade.getMenuPresets();
  const active = MealFacade.getActivePreset();
  const bodyEl = document.getElementById('menu-picker-body');
  if (!bodyEl) return;

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:14px">
      <div>
        <h1 id="menu-picker-title" class="sheet-title">Chọn bộ thực đơn</h1>
      </div>
      <div class="menu-preset-list">
        ${presets.map((p) => {
          const st = MealFacade.getPresetStats(p);
          const isActive = p.id === active.id;
          return `
            <button type="button" data-pick-menu="${p.id}" class="menu-preset-card ${isActive ? 'is-active' : ''}">
              <div class="menu-preset-media">
                <img src="${p.heroImg}" alt="${escapeHtml(p.fullName)}" width="76" height="76" loading="lazy" />
              </div>
              <div class="menu-preset-body">
                <div class="menu-preset-head">
                  <h2 class="menu-preset-title">${escapeHtml(p.fullName)}</h2>
                  ${isActive ? '<span class="badge badge--emerald">Đang dùng</span>' : ''}
                </div>
                <p class="menu-preset-sub">${escapeHtml(p.subtitle)}</p>
                <div class="menu-preset-meta tabular-nums">
                  <span>${st.itemCount} món · ${fmtVnd(st.weeklyTotal)}</span>
                  <span>~${st.avgKcal} kcal/ngày</span>
                </div>
                <div class="menu-preset-tags">
                  ${p.highlights.slice(0, 3).map((h) => `<span class="menu-preset-tag">${escapeHtml(h)}</span>`).join('')}
                </div>
              </div>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `;

  const dialog = document.getElementById('menu-picker-dialog');
  bodyEl.querySelectorAll('[data-pick-menu]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.pickMenu;
      MealFacade.setActiveMenu(id);
      if (cloudState.enabled && MealFacade.getMode() === 'authenticated' && navigator.onLine !== false) {
        queueCloudStateSync();
      }
      await closeTopLayer(dialog);
      render();
      const chosen = MealFacade.getActivePreset();
      showToast(`Đã chuyển sang bộ: ${chosen.fullName}`);
    });
  });

  haptic(8);
  dialog?.showModal();
}

/* ==========================================================================
   Bottom Sheet 10: Custom Calorie & Protein Target (Auto-Balanced Carb/Fat)
   ========================================================================== */
function renderMacroLivePreview(rawKcal, rawP) {
  const previewEl = document.getElementById('macro-live-preview');
  const saveBtn = document.getElementById('btn-macro-target-save');
  if (!previewEl) return;

  const preview = MealFacade.previewCustomTargets(rawKcal, rawP);
  if (!preview.valid) {
    if (saveBtn) saveBtn.disabled = true;
    previewEl.innerHTML = `
      <div class="macro-notice-banner macro-notice-banner--rose" role="alert">
        <span class="macro-notice-icon">${icon('shield')}</span>
        <span>${escapeHtml(preview.error)}</span>
      </div>
    `;
    return;
  }

  if (saveBtn) saveBtn.disabled = false;
  const deltaCost = preview.weeklyTotal - preview.baseWeeklyTotal;
  const costDeltaText = Math.abs(deltaCost) < 1000
    ? 'Tương đương mặc định'
    : `${deltaCost > 0 ? '+' : '−'}${fmtVnd(Math.abs(deltaCost))}/tuần so với mặc định`;

  const constrainedHtml = preview.isConstrained ? `
    <div class="macro-notice-banner macro-notice-banner--amber" role="status">
      <span class="macro-notice-icon">${icon('bulb')}</span>
      <span>Khẩu phần sẽ được điều chỉnh ở mức gần mục tiêu nhất có thể.</span>
    </div>
  ` : '';

  previewEl.innerHTML = `
    <div class="macro-preview-card">
      <div class="macro-preview-head">
        <span class="micro-label" style="color:var(--app-accent-ink)">Phân bổ dinh dưỡng</span>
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
        <p class="macro-sim-title">Dự kiến trên bộ <strong>${escapeHtml(preview.preset.name)}</strong> (TB 7 ngày)</p>
        <p class="macro-sim-vals tabular-nums">
          <strong>${Math.round(preview.previewAvg.kcal).toLocaleString('vi-VN')} kcal</strong>
          · <span style="color:var(--tone-amber-ink)">${fmtNum(preview.previewAvg.p)}g P</span>
          · <span style="color:var(--tone-sky-ink)">${fmtNum(preview.previewAvg.c)}g C</span>
          · <span style="color:var(--tone-rose-ink)">${fmtNum(preview.previewAvg.f)}g F</span>
        </p>
        <p class="macro-sim-cost tabular-nums">Đi chợ dự kiến: <strong>${fmtVnd(preview.weeklyTotal)}</strong> (${costDeltaText})</p>
      </div>
    </div>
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
        <div class="segmented segmented--${Math.max(1, Math.min(3, trips.length))}" role="group" aria-label="Chọn đợt đi chợ">
          ${trips.map((tr) => `
            <button data-shop-mode="${escapeHtml(tr.id)}" type="button" class="seg-btn ${state.shopMode === tr.id ? 'is-active' : ''}">${escapeHtml(tr.fullLabel)}</button>
          `).join('')}
        </div>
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
        <button data-store="${st.key}" type="button" class="store-pill ${st.active ? 'is-active' : ''}">
          <span class="store-dot store-dot--${st.tone}"></span>
          <span>${st.label}</span>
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
                return `
                  <li class="shop-row ${checked ? 'is-checked' : ''}" data-check-key="${item.checkKey}" data-item-id="${item.id}" data-item-name="${escapeHtml(item.name)}">
                    <div class="shop-track">
                      <div class="shop-card">
                        <button type="button" class="shop-check-btn" data-toggle-key="${item.checkKey}" aria-pressed="${checked}" aria-label="${checked ? 'Bỏ chọn' : 'Đánh dấu đã mua'} ${escapeHtml(item.name)}">
                          <span class="check-circle">${checked ? icon('check') : ''}</span>
                        </button>
                        <button type="button" class="shop-body-btn" data-open-item="${item.id}">
                          <img src="${item.img}" alt="${escapeHtml(item.name)}" width="48" height="48" class="shop-thumb" loading="${eager ? 'eager' : 'lazy'}" />
                          <span class="shop-text-col">
                            <span class="shop-head-row">
                              <span class="shop-name">${escapeHtml(item.name)}</span>
                              <span class="badge badge--${st.tone} shop-store-badge">${st.short}</span>
                            </span>
                            ${item.shortNote ? `
                              <span class="shop-sub">
                                <span>${escapeHtml(item.activeQty)}</span>
                                ${item.hasOverride ? '<span class="badge badge--emerald shop-store-badge">Đã sửa</span>' : ''}
                              </span>
                              <span class="shop-bottom-row">
                                <span class="shop-sub-note">${escapeHtml(item.shortNote)}</span>
                                <span class="shop-price tabular-nums">${fmtVnd(item.activePrice)}</span>
                              </span>
                            ` : `
                              <span class="shop-bottom-row">
                                <span class="shop-sub">
                                  <span>${escapeHtml(item.activeQty)}</span>
                                  ${item.hasOverride ? '<span class="badge badge--emerald shop-store-badge">Đã sửa</span>' : ''}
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
  const inStockTitle = vm.isLaterTrip && vm.previousTripLabel
    ? `Đã có sẵn từ ${escapeHtml(vm.previousTripLabel)} (${vm.filteredInStock.length} món)`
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
              <img src="${item.img}" alt="${escapeHtml(item.name)}" width="42" height="42" loading="lazy" style="width:42px;height:42px;border-radius:12px;object-fit:cover;border:1px solid var(--app-accent-ring);flex:none" />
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

  return `
    ${renderMenuThemeRail()}
    ${macroChipHtml}
    ${onboardingHtml}
    ${heroCard}
    ${storeRail}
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
    const cards = d.meals.map((m, idx) => {
      const mt = MealFacade.getMealDetail(d.id, idx).totals;
      const imgSrc = MealFacade.resolveMealImage(m.imgKey);
      const isLcp = isInitialDay && idx === 0;
      const visibleItems = m.items.slice(0, 3);
      const extraCount = m.items.length - visibleItems.length;
      return `
        <button type="button" data-meal-day="${d.id}" data-meal-idx="${idx}" class="meal-card">
          <div class="meal-hero">
            <img src="${imgSrc}" alt="${escapeHtml(m.title)}" width="640" height="400" loading="${isLcp ? 'eager' : 'lazy'}" fetchpriority="${isLcp ? 'high' : 'low'}" />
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
      `;
    }).join('');

    return `<section class="snap-page" data-pane-id="${d.id}" aria-label="Thực đơn ${escapeHtml(d.label)}">${cards}</section>`;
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
   Tab 3: Sơ chế — Focus Mode Dark Kitchen Timer Studio
   ========================================================================== */
const initialTimerPreset = MealFacade.getKitchenTimerPresets()[0] || { seconds: 600, label: "Đồng hồ bếp (10')" };
let timerState = { seconds: initialTimerPreset.seconds, total: initialTimerPreset.seconds, label: initialTimerPreset.label, running: false, intervalId: null };

function formatTimer(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getTimerPct() {
  if (!timerState.total) return 0;
  return Math.min(100, Math.max(0, Math.round(((timerState.total - timerState.seconds) / timerState.total) * 100)));
}

function renderPrepTab() {
  const vm = MealFacade.getPrepViewModel();
  const presets = vm.timerPresets;

  const stepsHtml = vm.steps.map((step, idx) => {
    if (step.done) {
      return `
        <button data-prep-id="${step.id}" type="button" aria-pressed="true" class="bento-card prep-step-card is-done stagger-in" style="--i:${idx + 1}">
          <span class="check-circle" style="flex:none">${icon('check')}</span>
          <span class="prep-done-title">${escapeHtml(step.title)}</span>
          <span class="badge badge--neutral tabular-nums" style="flex:none">${escapeHtml(step.time)}</span>
        </button>
      `;
    }
    return `
      <button data-prep-id="${step.id}" type="button" aria-pressed="false" class="bento-card prep-step-card stagger-in" style="--i:${idx + 1}">
        <span class="check-circle" style="margin-top:2px;flex:none"></span>
        <div style="flex:1;min-inline-size:0;display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <span class="badge badge--emerald">${escapeHtml(step.time)}</span>
            <span class="prep-step-num">${step.stepNum}</span>
          </div>
          <h3 style="font-size:15px;font-weight:700;line-height:1.3">${escapeHtml(step.title)}</h3>
          <ul class="bullet-list">
            ${step.bullets.map((b) => `<li class="bullet-item"><span class="bullet-dot"></span><span>${escapeHtml(b)}</span></li>`).join('')}
          </ul>
          <div class="bento-card--amber" style="border-radius:14px;padding:9px 11px;display:flex;align-items:flex-start;gap:7px;font-size:12px;color:var(--tone-amber-ink);line-height:1.4">
            <span style="margin-top:1px;flex:none">${icon('bulb')}</span>
            <span>${escapeHtml(step.tip)}</span>
          </div>
        </div>
      </button>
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
        <span class="badge tabular-nums" style="background:rgba(255,255,255,0.1);color:#f8fafc;padding:5px 10px">${vm.doneCount}/${vm.total} · ${vm.pct}%</span>
      </div>

      <div class="timer-presets">
        ${presets.map((p) => {
          const active = timerState.label === p.label;
          return `<button data-preset="${p.seconds}" data-preset-label="${escapeHtml(p.label)}" type="button" class="btn-preset ${active ? 'is-active' : ''}">${escapeHtml(p.short)}</button>`;
        }).join('')}
      </div>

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
  root.querySelectorAll('.menu-theme-rail, .store-rail, .filter-pills-wrap, .table-scroll').forEach(wirePointerDragRail);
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
      if (cloudState.enabled && MealFacade.getMode() === 'authenticated' && navigator.onLine !== false) {
        queueCloudStateSync();
      }
      render();
      showToast(`Đã chuyển sang bộ: ${MealFacade.getActivePreset().fullName}`);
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
      if (cloudState.enabled && MealFacade.getMode() === 'authenticated' && navigator.onLine !== false) {
        queueCloudStateSync();
      }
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

    document.querySelectorAll('[data-meal-day]').forEach((card) => {
      card.addEventListener('click', () => {
        openMealSheet(card.dataset.mealDay, Number(card.dataset.mealIdx));
      });
    });
  } else if (state.activeTab === 'prep') {
    document.querySelectorAll('[data-prep-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await guardWrite('đánh dấu bước sơ chế', () => MealFacade.togglePrepStep(btn.dataset.prepId));
        if (ok === false) return;
        render();
      });
    });

    document.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        clearInterval(timerState.intervalId);
        const secs = Number(btn.dataset.preset);
        timerState = { seconds: secs, total: secs, label: btn.dataset.presetLabel, running: false, intervalId: null };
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

[mealDialog, itemDialog, editQtyDialog, catalogDialog, resetDialog, filterDialog, toolsDialog, articleDialog, menuPickerDialog, macroTargetDialog, authDialog].forEach(wireBottomSheet);

document.getElementById('btn-meal-dialog-close')?.addEventListener('click', () => closeTopLayer(mealDialog));
document.getElementById('btn-item-dialog-close')?.addEventListener('click', () => closeTopLayer(itemDialog));
document.getElementById('btn-edit-qty-close')?.addEventListener('click', () => closeTopLayer(editQtyDialog));
document.getElementById('btn-catalog-dialog-close')?.addEventListener('click', () => closeTopLayer(catalogDialog));
document.getElementById('btn-tools-close')?.addEventListener('click', () => closeTopLayer(toolsDialog));
document.getElementById('btn-article-close')?.addEventListener('click', () => closeTopLayer(articleDialog));
document.getElementById('btn-menu-picker-close')?.addEventListener('click', () => closeTopLayer(menuPickerDialog));
document.getElementById('btn-macro-target-close')?.addEventListener('click', () => closeTopLayer(macroTargetDialog));
document.getElementById('btn-auth-close')?.addEventListener('click', () => closeTopLayer(authDialog));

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
    ? `Đã áp dụng: ${active.kcal.toLocaleString('vi-VN')} kcal · ${active.p}g P (C ${active.c}g · F ${active.f}g)`
    : 'Đã đưa mục tiêu về mức mặc định');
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
