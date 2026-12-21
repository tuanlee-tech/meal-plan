/* Editorial iOS Bento Mobile PWA Interaction Engine (v7 — Kho & Giá + 2-Trip Container Engine + Edit Qty) */
const STORAGE_KEY = 'meal_plan_vn_v7';
const PREV_STORAGE_KEY = 'meal_plan_vn_v6';
const TAB_INDEX = { shop: 0, menu: 1, prep: 2, guide: 3 };

const TRIP_PERIODS = [
  { id: 'trip1', label: 'Đợt 1', fullLabel: 'Đợt 1 (T2 – T4)', days: ['T2', 'T3', 'T4'] },
  { id: 'trip2', label: 'Đợt 2', fullLabel: 'Đợt 2 (T5 – CN)', days: ['T5', 'T6', 'T7', 'CN'] }
];

const DAY_PERIODS = DAY_IDS.map((d) => ({ id: d, label: d, fullLabel: `Ngày ${d}`, days: [d] }));

let state = {
  activeTab: 'shop',
  shopMode: 'trip1',         // 'week' | 'trip1' | 'trip2' | 'day'
  shopDay: 'T2',             // 'T2'..'CN'
  showInStock: true,
  storeFilter: 'all',
  shopFilter: 'Tất cả',
  hideChecked: false,
  searchQuery: '',
  checkedShop: {},
  purchasedOverrides: {},    // { [checkKey]: { qty: number, price: number | null } }
  catalogOverrides: {},      // { [foodId]: { packPrice, packSize, packLabel, store } }
  catalogFilter: 'Tất cả',
  catalogSearch: '',
  editingCatalogId: null,
  activeDay: 'T2',
  showWeekTable: false,
  checkedPrep: {},
  activeProfile: 'male_recomp',
  guideSubTab: 'profiles',
  checkedLifestyle: {},
  dismissedSwipeTip: false,
  darkMode: null             // null => follow OS preference
};

try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    state = { ...state, ...JSON.parse(saved), editingCatalogId: null };
  } else {
    const prev = localStorage.getItem(PREV_STORAGE_KEY);
    if (prev) {
      const parsed = JSON.parse(prev);
      state = {
        ...state,
        darkMode: typeof parsed.darkMode === 'boolean' ? parsed.darkMode : null,
        activeTab: ['shop', 'menu', 'prep', 'guide'].includes(parsed.activeTab) ? parsed.activeTab : 'shop',
        activeDay: DAY_IDS.includes(parsed.activeDay) ? parsed.activeDay : 'T2',
        dismissedSwipeTip: !!parsed.dismissedSwipeTip
      };
    }
  }
} catch (e) {}

const hashTab = (location.hash || '').replace('#', '');
if (['shop', 'menu', 'prep', 'guide'].includes(hashTab)) {
  state.activeTab = hashTab;
}

function isDarkActive() {
  if (typeof state.darkMode === 'boolean') return state.darkMode;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

function applyTheme() {
  const dark = isDarkActive();
  document.documentElement.classList.toggle('dark', dark);
  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', dark ? '#0b0d10' : '#f6f5f1');
  const btn = document.getElementById('btn-theme-toggle');
  if (btn) {
    btn.innerHTML = icon(dark ? 'sun' : 'moon');
    btn.setAttribute('aria-label', dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối');
  }
}

function saveState() {
  try {
    const persist = { ...state, editingCatalogId: null };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persist));
  } catch (e) {}
}

function reduceMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function haptic(ms = 12) {
  try { navigator.vibrate?.(ms); } catch (e) {}
}

function icon(name, cls = '') {
  return `<svg class="svg-icon ${cls}" aria-hidden="true"><use href="#ico-${name}"></use></svg>`;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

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

/* ==========================================================================
   Task 1 & 2: Effective Food Warehouse + Catalog Price/Pack Overrides
   ========================================================================== */
function getEffectiveFood(food) {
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
}

function getEffectiveShopItem(item) {
  const ov = item.foodId ? state.catalogOverrides?.[item.foodId] : null;
  const packSize = ov && ov.packSize > 0 ? ov.packSize : item.packSize;
  const packPrice = ov && ov.packPrice != null ? ov.packPrice : item.packPrice;
  const packLabel = ov && ov.packLabel ? ov.packLabel : item.packLabel;
  const store = ov && ov.store && ov.store !== 'pantry' ? ov.store : item.store;
  const totalNeed = Object.values(item.dayUsage || {}).reduce((s, v) => s + (v || 0), 0);
  const weekPacks = totalNeed > 0 ? Math.ceil(totalNeed / packSize) : 1;
  return {
    ...item,
    store,
    packSize,
    packPrice,
    packLabel,
    week: {
      qty: formatPackQty(weekPacks, packLabel),
      price: weekPacks * packPrice
    },
    isCatalogOverridden: !!ov
  };
}

function getActiveProfile() {
  return PROFILES.find((p) => p.id === state.activeProfile) || PROFILES[0];
}

function getMealTotals(meal) {
  return meal.items.reduce((acc, it) => ({
    kcal: +(acc.kcal + it.kcal).toFixed(1),
    p: +(acc.p + it.p).toFixed(1),
    c: +(acc.c + it.c).toFixed(1),
    f: +(acc.f + it.f).toFixed(1)
  }), { kcal: 0, p: 0, c: 0, f: 0 });
}

function getDayTotals(day) {
  return day.meals.reduce((acc, m) => {
    const t = getMealTotals(m);
    return {
      kcal: +(acc.kcal + t.kcal).toFixed(1),
      p: +(acc.p + t.p).toFixed(1),
      c: +(acc.c + t.c).toFixed(1),
      f: +(acc.f + t.f).toFixed(1)
    };
  }, { kcal: 0, p: 0, c: 0, f: 0 });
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
   Task 2: Unified Real-Pack FIFO Inventory Deduction Engine (2 đợt & Theo ngày)
   ========================================================================== */
function computePeriodsInventory(periods, targetIdx, keyFn, modeKind) {
  const toBuy = [];
  const inStock = [];
  const targetPeriod = periods[targetIdx];

  SHOPPING_ITEMS.forEach((rawItem) => {
    const item = getEffectiveShopItem(rawItem);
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

      const plannedPacks = shortfall > 0 ? Math.ceil(shortfall / item.packSize) : 0;
      const plannedQty = plannedPacks * item.packSize;
      const plannedPrice = plannedPacks * item.packPrice;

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

      // Target period (i === targetIdx)
      if (need === 0 && !hasOverride) continue;

      if (shortfall > 0 || hasOverride) {
        const actualQty = hasOverride ? Math.max(0, override.qty) : plannedQty;
        const autoPrice = Math.round((actualQty / item.packSize) * item.packPrice);
        const actualPrice = hasOverride
          ? (override.price != null ? override.price : autoPrice)
          : plannedPrice;

        const packQtyLabel = formatPackQty(plannedPacks, item.packLabel);
        const activeQtyLabel = hasOverride
          ? `${fmtQty(actualQty, item.packUnit)} (đã chỉnh)`
          : packQtyLabel;

        const afterStock = Math.max(0, (beforeStock - fromStock) + actualQty - shortfall);
        const unmet = Math.max(0, shortfall - actualQty);

        const lines = [];
        const scopeWord = modeKind === 'trip' ? period.label : 'hôm nay';
        if (fromStock > 0) {
          lines.push(`Đã trừ ${fmtQty(fromStock, item.packUnit)} tồn từ ${srcLabels.join(', ')}, cần mua thêm ${packQtyLabel}`);
        }
        if (need > 0) {
          lines.push(`Cần dùng ${scopeWord}: ${fmtQty(need, item.packUnit)}`);
        }
        if (hasOverride) {
          lines.push(`Thực tế đã nhập: ${fmtQty(actualQty, item.packUnit)} (${fmtVnd(actualPrice)}) · Quy định: ${packQtyLabel}`);
          if (unmet > 0) {
            lines.push(`Thiếu ${fmtQty(unmet, item.packUnit)} so với định lượng ${scopeWord}`);
          } else if (afterStock > 0) {
            lines.push(`Còn dư ${fmtQty(afterStock, item.packUnit)}${futurePeriods.length ? ` tự trừ cho ${futurePeriods.join(', ')}` : ''}`);
          }
        } else {
          if (earlierUnbought.length > 0 && fromStock === 0) {
            lines.push(`Món này có ở ${earlierUnbought.join(', ')} nhưng chưa đánh dấu mua — tick đã mua ở đợt/ngày trước để tự trừ tồn kho`);
          }
          if (afterStock > 0) {
            const nextText = futurePeriods.length ? `, tự trừ cho ${futurePeriods.join(', ')}` : '';
            lines.push(`Chưa dùng hết: ${fmtQty(afterStock, item.packUnit)}${nextText}`);
          } else if (plannedPacks > 0) {
            lines.push(`Dùng hết trọn pack trong ${scopeWord}`);
          }
        }

        let shortNote = '';
        if (hasOverride) {
          if (unmet > 0) shortNote = `Đã chỉnh · Thiếu ${fmtQty(unmet, item.packUnit)} (QĐ: ${fmtQty(plannedQty, item.packUnit)})`;
          else if (afterStock > 0) shortNote = `Đã chỉnh · Dư ${fmtQty(afterStock, item.packUnit)}${futurePeriods.length ? ` cho ${futurePeriods.join(', ')}` : ''}`;
          else shortNote = `Đã chỉnh · Khớp đủ ${scopeWord}`;
        } else if (earlierUnbought.length > 0 && fromStock === 0) {
          shortNote = `Chưa tick ở ${earlierUnbought.join(', ')} — tick để tự trừ tồn`;
        } else if (afterStock > 0) {
          shortNote = `Dư ${fmtQty(afterStock, item.packUnit)}${futurePeriods.length ? ` cho ${futurePeriods.join(', ')}` : ''}`;
        } else {
          shortNote = modeKind === 'trip' ? `Hết pack trong ${period.label}` : 'Hết pack hôm nay';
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
}

function getScopedShoppingData() {
  if (state.shopMode === 'day') {
    const idx = Math.max(0, DAY_IDS.indexOf(state.shopDay));
    return computePeriodsInventory(DAY_PERIODS, idx, (p, it) => `day_${p.id}_${it.id}`, 'day');
  }

  if (state.shopMode === 'trip1' || state.shopMode === 'trip2') {
    const idx = state.shopMode === 'trip1' ? 0 : 1;
    return computePeriodsInventory(TRIP_PERIODS, idx, (p, it) => `${p.id}_${it.id}`, 'trip');
  }

  // 'week' mode
  const res = SHOPPING_ITEMS.map((rawItem) => {
    const item = getEffectiveShopItem(rawItem);
    const checkKey = `week_${item.id}`;
    const totalNeed = Object.values(item.dayUsage || {}).reduce((s, v) => s + (v || 0), 0);
    const plannedPacks = totalNeed > 0 ? Math.ceil(totalNeed / item.packSize) : 1;
    const plannedQty = plannedPacks * item.packSize;
    const plannedPrice = plannedPacks * item.packPrice;
    const override = state.purchasedOverrides?.[checkKey];
    const hasOverride = override !== undefined;
    const actualQty = hasOverride ? Math.max(0, override.qty) : plannedQty;
    const autoPrice = Math.round((actualQty / item.packSize) * item.packPrice);
    const activePrice = hasOverride
      ? (override.price != null ? override.price : autoPrice)
      : plannedPrice;

    const activeQty = hasOverride
      ? `${fmtQty(actualQty, item.packUnit)} (đã chỉnh)`
      : formatPackQty(plannedPacks, item.packLabel);

    const shortNote = hasOverride
      ? `Đã chỉnh · Quy định tuần: ${fmtQty(plannedQty, item.packUnit)} (${fmtVnd(plannedPrice)})`
      : '';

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
      shortNote
    };
  });

  return { toBuy: res, inStock: [] };
}

function filterShoppingList(list, applyHideChecked = true) {
  const q = state.searchQuery.trim().toLowerCase();
  return list.filter((item) => {
    if (state.storeFilter !== 'all' && item.store !== state.storeFilter) return false;
    if (state.shopFilter !== 'Tất cả' && item.cat !== state.shopFilter) return false;
    if (applyHideChecked && state.hideChecked && state.checkedShop[item.checkKey]) return false;
    if (q) {
      const text = `${item.name} ${item.activeQty} ${item.lines.join(' ')} ${STORE_META[item.store].label}`.toLowerCase();
      if (!text.includes(q)) return false;
    }
    return true;
  });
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

  grabber.addEventListener('pointerdown', (e) => {
    dragging = true;
    startY = lastY = e.clientY;
    lastT = performance.now();
    velocity = 0;
    dialog.style.transition = 'none';
    grabber.setPointerCapture?.(e.pointerId);
  });

  grabber.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const now = performance.now();
    const dt = Math.max(1, now - lastT);
    velocity = (e.clientY - lastY) / dt;
    lastY = e.clientY;
    lastT = now;
    const dy = Math.max(0, e.clientY - startY);
    dialog.style.translate = `0 ${dy}px`;
  });

  const finishDrag = () => {
    if (!dragging) return;
    dragging = false;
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
  const day = MEAL_PLAN.find((d) => d.id === dayId);
  if (!day || !day.meals[mealIdx]) return;
  const meal = day.meals[mealIdx];
  const mt = getMealTotals(meal);
  const imgSrc = MEAL_IMAGES[meal.imgKey] || MEAL_IMAGES.chicken;

  const rowsHtml = meal.items.map((it) => `
    <tr>
      <td style="font-weight:500;color:var(--app-text);line-height:1.35">${escapeHtml(it.name)}</td>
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
        <span class="glass-pill">Bữa ${meal.type}</span>
        <span class="glass-pill glass-pill--light">${escapeHtml(meal.method)}</span>
      </div>
      <div class="meal-hero-bottom">
        <p style="font-size:11px;font-weight:600;opacity:0.86;margin-bottom:2px">${day.label}</p>
        <h1 id="meal-dialog-title" class="meal-hero-title">${escapeHtml(meal.title)}</h1>
      </div>
    </div>
    <div style="padding:14px 16px 16px;display:flex;flex-direction:column;gap:14px">
      <div class="bento-grid-4">
        <div class="macro-tile-sheet" style="background:var(--app-accent-soft);border-radius:14px;padding:9px 6px;text-align:center">
          <p class="micro-label" style="color:var(--app-accent-ink)">Kcal</p>
          <p class="tabular-nums" style="font-size:16px;font-weight:700;color:var(--app-text);margin-top:2px">${Math.round(mt.kcal)}</p>
        </div>
        <div style="background:var(--tone-amber-soft);border-radius:14px;padding:9px 6px;text-align:center">
          <p class="micro-label" style="color:var(--tone-amber-ink)">Đạm</p>
          <p class="tabular-nums" style="font-size:16px;font-weight:700;color:var(--app-text);margin-top:2px">${fmtNum(mt.p)}g</p>
        </div>
        <div style="background:var(--tone-sky-soft);border-radius:14px;padding:9px 6px;text-align:center">
          <p class="micro-label" style="color:var(--tone-sky-ink)">Carb</p>
          <p class="tabular-nums" style="font-size:16px;font-weight:700;color:var(--app-text);margin-top:2px">${fmtNum(mt.c)}g</p>
        </div>
        <div style="background:var(--tone-rose-soft);border-radius:14px;padding:9px 6px;text-align:center">
          <p class="micro-label" style="color:var(--tone-rose-ink)">Fat</p>
          <p class="tabular-nums" style="font-size:16px;font-weight:700;color:var(--app-text);margin-top:2px">${fmtNum(mt.f)}g</p>
        </div>
      </div>

      <div>
        <p class="section-title" style="margin-bottom:8px">Chi tiết từng thực phẩm (theo Kho đo chuẩn)</p>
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
}

/* ==========================================================================
   Bottom Sheet 2: Grocery Item Detail
   ========================================================================== */
function openItemSheet(scopedItem, isInStock = false) {
  if (!scopedItem) return;
  const rawBase = SHOPPING_ITEMS.find((i) => i.id === scopedItem.id);
  if (!rawBase) return;
  const base = getEffectiveShopItem(rawBase);
  const food = base.foodId ? FOOD_MAP[base.foodId] : null;
  const st = STORE_META[base.store];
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
            <span class="badge badge--${st.tone}">${st.label}</span>
            <span class="badge badge--neutral">${base.cat}</span>
          </div>
          <h1 id="item-dialog-title" class="sheet-title" style="line-height:1.25">${escapeHtml(base.name)}</h1>
          <p class="tabular-nums" style="font-size:15px;font-weight:700;color:var(--app-accent-ink)">${escapeHtml(scopedItem.activeQty)} — ${fmtVnd(scopedItem.activePrice)}</p>
        </div>
      </div>

      ${macroHtml}

      <div class="bento-card bento-card--warm" style="padding:14px">
        <p class="micro-label" style="margin-bottom:8px">Quy cách siêu thị &amp; sử dụng</p>
        <ul class="bullet-list">
          <li class="bullet-item"><span class="bullet-dot"></span><span>Pack chuẩn: <strong>${escapeHtml(base.packLabel)}</strong> (${fmtVnd(base.packPrice)}/pack), cả tuần <strong>${escapeHtml(base.week.qty)}</strong> (${fmtVnd(base.week.price)})</span></li>
          ${displayLines.map((l) => `<li class="bullet-item"><span class="bullet-dot"></span><span>${escapeHtml(l)}</span></li>`).join('')}
        </ul>
      </div>

      <div>
        <p class="section-title" style="margin-bottom:8px">Xem nhanh thực đơn có dùng món này</p>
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
      toggleShopCheck(checkKey, base.name);
      await closeTopLayer(dialog);
      render();
    };

    editBtn.hidden = false;
    editBtn.onclick = async () => {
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
      state.activeDay = d;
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
  const ov = state.purchasedOverrides?.[scopedItem.checkKey];
  const initQty = ov !== undefined ? ov.qty : scopedItem.plannedQty;
  const initCustomPrice = ov && ov.price != null ? String(ov.price) : '';
  const unitPrice = scopedItem.packPrice / scopedItem.packSize;

  const computeAutoPrice = (qty) => Math.round((Math.max(0, qty) / scopedItem.packSize) * scopedItem.packPrice);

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
          <strong class="tabular-nums">${fmtQty(scopedItem.plannedQty, scopedItem.packUnit)} (${fmtVnd(scopedItem.plannedPrice)})</strong>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:12px">
          <span style="color:var(--app-muted)">Pack siêu thị chuẩn:</span>
          <span class="tabular-nums">${escapeHtml(scopedItem.packLabel)} · ${fmtVnd(scopedItem.packPrice)}</span>
        </div>
      </div>

      <div class="form-field">
        <label class="form-label" for="edit-qty-input">
          <span>Số lượng thực tế đã mua (${escapeHtml(scopedItem.packUnit)})</span>
          <span class="tabular-nums" style="color:var(--app-muted)">~${fmtVnd(unitPrice)}/${escapeHtml(scopedItem.packUnit)}</span>
        </label>
        <input id="edit-qty-input" class="form-input tabular-nums" type="number" inputmode="decimal" step="any" min="0" value="${fmtNum(initQty)}" />
        <div class="stepper-row">
          <button type="button" class="stepper-btn" data-step-qty="-pack">-1 pack</button>
          <button type="button" class="stepper-btn" data-step-qty="+pack">+1 pack</button>
          <button type="button" class="stepper-btn stepper-btn--accent" data-step-qty="planned">Quy định</button>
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

      <p style="font-size:12px;color:var(--app-muted);line-height:1.45">
        Khi lưu số lượng &gt; 0, món sẽ tự đánh dấu <strong>Đã bỏ giỏ</strong> và tồn kho của các ngày / đợt tiếp theo sẽ tự tính lại dựa trên số lượng thực tế bạn vừa nhập.
      </p>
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
      if (action === '-pack') cur = Math.max(0, cur - scopedItem.packSize);
      else if (action === '+pack') cur = cur + scopedItem.packSize;
      else if (action === 'planned') cur = scopedItem.plannedQty;
      else if (action === 'zero') cur = 0;
      qtyInput.value = fmtNum(cur);
      syncAutoPrice();
      haptic(6);
    });
  });

  const resetBtn = document.getElementById('btn-edit-qty-reset');
  resetBtn.hidden = ov === undefined;

  haptic(8);
  dialog.showModal();
}

/* ==========================================================================
   Bottom Sheet 4: Food Warehouse & Price Editor (Kho & Giá — Task 1 & 2)
   ========================================================================== */
function renderCatalogSheet() {
  const overrideCount = Object.keys(state.catalogOverrides || {}).length;
  const cats = ['Tất cả', 'Đạm & Trứng', 'Tinh bột', 'Rau củ & Trái cây', 'Sữa & Đồ uống', 'Đồ khô & Gia vị'];
  const q = (state.catalogSearch || '').trim().toLowerCase();

  const foods = FOOD_DATABASE.map(getEffectiveFood).filter((f) => {
    if (state.catalogFilter !== 'Tất cả' && f.cat !== state.catalogFilter) return false;
    if (q) {
      const hay = `${f.name} ${f.cat} ${f.packLabel} ${STORE_META[f.store]?.label || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const bodyEl = document.getElementById('catalog-dialog-body');
  const prevScroll = bodyEl.scrollTop;

  bodyEl.innerHTML = `
    <div class="sheet-form-wrap" style="gap:12px">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div>
          <h1 id="catalog-dialog-title" class="sheet-title">Kho thực phẩm &amp; Giá</h1>
          <p style="font-size:12px;color:var(--app-muted);margin-top:2px">${FOOD_DATABASE.length} thực phẩm đã đo chuẩn · Sửa giá tự cập nhật giỏ hàng</p>
        </div>
        ${overrideCount > 0 ? `<button id="btn-catalog-reset-all" type="button" class="filter-pill" style="height:32px;min-block-size:32px;font-size:11px;padding:0 10px;color:var(--tone-rose-ink)">Khôi phục (${overrideCount})</button>` : ''}
      </div>

      <div class="search-wrap">
        <span class="search-icon">${icon('search')}</span>
        <input id="catalog-search-input" class="search-input" type="search" value="${escapeHtml(state.catalogSearch)}" placeholder="Tìm trong 36 thực phẩm..." aria-label="Tìm thực phẩm trong kho" />
      </div>

      <div class="filter-pills-wrap">
        ${cats.map((c) => `<button type="button" data-catalog-cat="${c}" class="filter-pill ${state.catalogFilter === c ? 'is-active' : ''}">${c}</button>`).join('')}
      </div>

      <div class="catalog-list">
        ${foods.length === 0 ? `
          <div class="bento-card bento-card--warm" style="text-align:center;padding:24px 16px">
            <p style="font-size:14px;font-weight:600">Không tìm thấy thực phẩm phù hợp</p>
          </div>
        ` : foods.map((f) => {
          const st = STORE_META[f.store] || STORE_META.pantry;
          const isEditing = state.editingCatalogId === f.id;
          return `
            <div class="catalog-card ${f.isOverridden ? 'is-overridden' : ''}" data-catalog-card="${f.id}">
              <div class="catalog-card-top">
                <div style="min-inline-size:0;display:flex;flex-direction:column;gap:4px">
                  <p style="font-size:14px;font-weight:700;color:var(--app-text);line-height:1.3">${escapeHtml(f.name)}</p>
                  <div style="display:flex;flex-wrap:wrap;gap:5px">
                    <span class="badge badge--${st.tone}">${st.short}</span>
                    <span class="badge badge--neutral">${escapeHtml(f.cat)}</span>
                    ${f.isOverridden ? '<span class="badge badge--amber">Đã sửa giá</span>' : ''}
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
                        <option value="kfm" ${f.store === 'kfm' ? 'selected' : ''}>Kingfoodmart</option>
                        <option value="supermarket" ${f.store === 'supermarket' ? 'selected' : ''}>Siêu thị</option>
                        <option value="market" ${f.store === 'market' ? 'selected' : ''}>Chợ</option>
                        <option value="pantry" ${f.store === 'pantry' ? 'selected' : ''}>Tủ đồ khô</option>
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
      state.catalogSearch = e.target.value;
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
      state.catalogFilter = btn.dataset.catalogCat;
      renderCatalogSheet();
    });
  });

  bodyEl.querySelectorAll('[data-catalog-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.catalogEdit;
      state.editingCatalogId = state.editingCatalogId === id ? null : id;
      haptic(6);
      renderCatalogSheet();
    });
  });

  bodyEl.querySelectorAll('[data-catalog-cancel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.editingCatalogId = null;
      renderCatalogSheet();
    });
  });

  bodyEl.querySelectorAll('[data-catalog-save]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.catalogSave;
      const base = FOOD_MAP[id];
      if (!base) return;
      const packPrice = Math.max(0, Math.round(Number(document.getElementById(`cat-price-${id}`)?.value) || 0));
      const packSize = Math.max(1, Number(document.getElementById(`cat-size-${id}`)?.value) || base.packSize);
      const packLabel = (document.getElementById(`cat-label-${id}`)?.value || '').trim() || base.packLabel;
      const store = document.getElementById(`cat-store-${id}`)?.value || base.store;

      state.catalogOverrides[id] = { packPrice, packSize, packLabel, store };
      state.editingCatalogId = null;
      saveState();
      haptic(12);
      renderCatalogSheet();
      render();
      showToast(`Đã cập nhật giá: ${base.name} (${fmtVnd(packPrice)})`);
    });
  });

  bodyEl.querySelectorAll('[data-catalog-restore]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.catalogRestore;
      delete state.catalogOverrides[id];
      state.editingCatalogId = null;
      saveState();
      haptic(10);
      renderCatalogSheet();
      render();
      showToast('Đã khôi phục giá mặc định cho món này');
    });
  });

  const resetAllBtn = document.getElementById('btn-catalog-reset-all');
  if (resetAllBtn) {
    resetAllBtn.addEventListener('click', () => {
      state.catalogOverrides = {};
      state.editingCatalogId = null;
      saveState();
      haptic(12);
      renderCatalogSheet();
      render();
      showToast('Đã khôi phục toàn bộ giá mặc định');
    });
  }
}

function openCatalogSheet() {
  state.editingCatalogId = null;
  renderCatalogSheet();
  const dialog = document.getElementById('catalog-dialog');
  haptic(8);
  dialog.showModal();
}

/* ==========================================================================
   Header & Sliding Concentric Dock
   ========================================================================== */
function updateNavActive() {
  const dock = document.querySelector('.app-dock');
  if (dock) dock.style.setProperty('--dock-idx', String(TAB_INDEX[state.activeTab] ?? 0));

  const scopedShop = getScopedShoppingData().toBuy.filter((it) => state.storeFilter === 'all' || it.store === state.storeFilter);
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
  const titleEl = document.getElementById('header-title');
  if (state.activeTab === 'shop') {
    titleEl.textContent = 'Đi chợ siêu thị';
  } else if (state.activeTab === 'menu') {
    titleEl.textContent = 'Thực đơn 7 ngày';
  } else if (state.activeTab === 'prep') {
    titleEl.textContent = 'Sơ chế 60 phút';
  } else {
    titleEl.textContent = 'Tạp chí dinh dưỡng';
  }
  applyTheme();
  updateNavActive();
}

/* ==========================================================================
   Tab 1: Đi chợ siêu thị — Editorial Bento Layout
   ========================================================================== */
function renderShopTab() {
  const scopedData = getScopedShoppingData();
  const scopedAll = scopedData.toBuy;
  const scopedByStore = scopedAll.filter((it) => state.storeFilter === 'all' || it.store === state.storeFilter);
  const filtered = filterShoppingList(scopedData.toBuy, true);
  const filteredInStock = filterShoppingList(scopedData.inStock, false);

  const totalItems = scopedByStore.length;
  const doneItems = scopedByStore.filter((it) => state.checkedShop[it.checkKey]).length;
  const pct = totalItems ? Math.round((doneItems / totalItems) * 100) : 100;
  const circ = 2 * Math.PI * 25;
  const dashOffset = circ * (1 - pct / 100);

  const totalBudget = scopedByStore.reduce((s, it) => s + it.activePrice, 0);
  const spentBudget = scopedByStore.filter((it) => state.checkedShop[it.checkKey]).reduce((s, it) => s + it.activePrice, 0);
  const remainBudget = Math.max(0, totalBudget - spentBudget);

  const scopeLabel = state.shopMode === 'week'
    ? 'Ngân sách cả tuần'
    : state.shopMode === 'trip1'
      ? 'Đợt 1 (T2 đến T4)'
      : state.shopMode === 'trip2'
        ? 'Đợt 2 (T5 đến CN)'
        : `Cần mua ngày ${state.shopDay}`;

  const isTwoTrips = state.shopMode === 'trip1' || state.shopMode === 'trip2';
  const catalogOverrideCount = Object.keys(state.catalogOverrides || {}).length;

  const heroCard = `
    <section class="bento-card stagger-in" style="--i:0">
      <div class="hero-header-bar">
        <span class="micro-label">${scopeLabel}</span>
        <button id="btn-open-catalog" type="button" class="btn-catalog-pill">
          ${icon('database')}
          <span>Kho &amp; Giá${catalogOverrideCount > 0 ? ` (${catalogOverrideCount})` : ''}</span>
        </button>
      </div>
      <div class="hero-top-row">
        <div class="hero-metrics-col">
          <p class="display-num">${fmtVnd(remainBudget)}</p>
          <div class="hero-sub-stats">
            <div class="hero-stat">
              <span class="hero-stat-lbl">Đã bỏ giỏ</span>
              <span class="hero-stat-val tabular-nums" style="color:var(--app-accent-ink)">${fmtVnd(spentBudget)}</span>
            </div>
            <div class="hero-stat">
              <span class="hero-stat-lbl">Tổng dự tính</span>
              <span class="hero-stat-val tabular-nums">${fmtVnd(totalBudget)}</span>
            </div>
          </div>
        </div>
        <div class="ring-wrap" aria-label="Tiến độ ${doneItems} trên ${totalItems} món">
          <svg class="ring-svg" viewBox="0 0 60 60" aria-hidden="true">
            <circle class="ring-track" cx="30" cy="30" r="25"></circle>
            <circle class="ring-fill" cx="30" cy="30" r="25" stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}"></circle>
          </svg>
          <div class="ring-center tabular-nums">
            <span>${doneItems}/${totalItems}</span>
            <span style="font-size:9px;font-weight:600;color:var(--app-muted);margin-top:2px">món</span>
          </div>
        </div>
      </div>

      <div class="hero-divider"></div>

      <div class="hero-controls">
        <div class="segmented segmented--3" role="group" aria-label="Chế độ đi chợ">
          <button data-shop-mode="week" type="button" class="seg-btn ${state.shopMode === 'week' ? 'is-active' : ''}">Cả tuần</button>
          <button data-shop-mode="trip1" type="button" class="seg-btn ${isTwoTrips ? 'is-active' : ''}">2 đợt</button>
          <button data-shop-mode="day" type="button" class="seg-btn ${state.shopMode === 'day' ? 'is-active' : ''}">Theo ngày</button>
        </div>

        ${isTwoTrips ? `
          <div class="segmented segmented--2">
            <button data-shop-mode="trip1" type="button" class="seg-btn ${state.shopMode === 'trip1' ? 'is-active' : ''}">Đợt 1 (T2 – T4)</button>
            <button data-shop-mode="trip2" type="button" class="seg-btn ${state.shopMode === 'trip2' ? 'is-active' : ''}">Đợt 2 (T5 – CN)</button>
          </div>
          <p class="mode-hint">${state.shopMode === 'trip1'
            ? 'Mua trọn pack siêu thị cho Đợt 1. Phần dư sẽ tự trừ sang Đợt 2 sau khi bạn tick đã mua (hoặc nhập số lượng thực tế).'
            : 'Chỉ trừ tồn kho những món đã tick mua ở Đợt 1. Nhấn bút chì để chỉnh số lượng mua thực tế.'}</p>
        ` : ''}

        ${state.shopMode === 'day' ? `
          <div class="day-grid-7" role="group" aria-label="Chọn ngày đi chợ">
            ${DAY_IDS.map((d) => {
              const active = state.shopDay === d;
              return `
                <button data-shop-day="${d}" type="button" class="day-capsule ${active ? 'is-active' : ''}" ${active ? 'aria-current="true"' : ''}>
                  <span class="day-capsule-id">${d}</span>
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}
      </div>
    </section>
  `;

  const storeKeys = ['all', 'kfm', 'supermarket', 'market'];
  const storeChips = storeKeys.map((sk) => {
    const itemsForStore = sk === 'all' ? scopedAll : scopedAll.filter((i) => i.store === sk);
    const sub = itemsForStore.reduce((s, i) => s + i.activePrice, 0);
    const active = state.storeFilter === sk;
    const tone = STORE_META[sk].tone;
    return `
      <button data-store="${sk}" type="button" class="store-chip ${active ? 'is-active' : ''}">
        <span class="store-chip-head">
          <span class="store-chip-top"><span class="store-dot store-dot--${tone}"></span><span>${STORE_META[sk].short}</span></span>
          <span class="store-chip-count tabular-nums">${itemsForStore.length} món</span>
        </span>
        <span class="store-chip-val tabular-nums">${fmtVnd(sub)}</span>
      </button>
    `;
  }).join('');

  const cats = ['Tất cả', 'Đạm & Trứng', 'Tinh bột', 'Rau củ & Trái cây', 'Sữa & Đồ uống'];
  const catChips = cats.map((c) => `<button data-cat="${c}" type="button" class="filter-pill ${state.shopFilter === c ? 'is-active' : ''}">${c}</button>`).join('');

  const swipeTip = !state.dismissedSwipeTip && filtered.length > 0 ? `
    <div class="hint-strip stagger-in" style="--i:2">
      <span>Vuốt ngang bỏ giỏ, bấm bút chì để nhập số lượng mua thực tế.</span>
      <button id="btn-dismiss-swipe-tip" type="button" class="hint-strip-dismiss" aria-label="Đóng gợi ý">${icon('close')}</button>
    </div>
  ` : '';

  const groups = {};
  filtered.forEach((item) => {
    if (!groups[item.cat]) groups[item.cat] = [];
    groups[item.cat].push(item);
  });

  const isNoBuyScope = (state.shopMode === 'day' || state.shopMode === 'trip2') && scopedAll.length === 0;
  let globalIdx = 0;
  const listHtml = Object.keys(groups).length === 0
    ? `<div class="bento-card ${isNoBuyScope ? 'bento-card--accent' : ''}" style="padding:28px 18px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px">
         <span style="width:44px;height:44px;border-radius:999px;background:var(--app-accent-soft);color:var(--app-accent-ink);display:inline-flex;align-items:center;justify-content:center">${icon('check')}</span>
         <p style="font-size:15px;font-weight:700">${isNoBuyScope ? (state.shopMode === 'trip2' ? 'Đợt 2 không cần mua thêm món nào' : `Hôm nay (${state.shopDay}) không cần đi chợ`) : 'Không còn món nào phù hợp'}</p>
         <p style="font-size:13px;color:var(--app-muted)">${isNoBuyScope ? 'Toàn bộ nguyên liệu đều đã có sẵn từ các pack đã mua trước đó.' : 'Thử đổi nơi mua, nhóm hàng hoặc tắt ẩn đã mua.'}</p>
       </div>`
    : Object.entries(groups).map(([cat, items], gIdx) => {
        const catSum = items.reduce((s, it) => s + it.activePrice, 0);
        const headId = `shop-cat-${gIdx}`;
        return `
          <section style="display:flex;flex-direction:column;gap:8px">
            <div class="section-head">
              <h2 id="${headId}" class="section-title" tabindex="-1">${escapeHtml(cat)}</h2>
              <span class="section-meta tabular-nums">${items.length} món, ${fmtVnd(catSum)}</span>
            </div>
            <ul class="shop-list" role="list" aria-labelledby="${headId}">
              ${items.map((item) => {
                const checked = !!state.checkedShop[item.checkKey];
                const st = STORE_META[item.store];
                const eager = globalIdx++ < 6;
                return `
                  <li class="shop-row ${checked ? 'is-checked' : ''}" data-check-key="${item.checkKey}" data-item-id="${item.id}" data-item-name="${escapeHtml(item.name)}">
                    <div class="shop-track">
                      <div class="shop-card">
                        <button type="button" class="shop-check-btn" data-toggle-key="${item.checkKey}" aria-pressed="${checked}" aria-label="${checked ? 'Bỏ chọn' : 'Đánh dấu đã mua'} ${escapeHtml(item.name)}">
                          <span class="check-circle">${checked ? icon('check') : ''}</span>
                        </button>
                        <img src="${item.img}" alt="${escapeHtml(item.name)}" width="50" height="50" class="shop-thumb" loading="${eager ? 'eager' : 'lazy'}" data-open-item="${item.id}" style="cursor:pointer" />
                        <button type="button" class="shop-body-btn" data-open-item="${item.id}">
                          <span class="shop-text-col">
                            <span class="shop-name">${escapeHtml(item.name)}</span>
                            <span class="shop-sub">
                              <span>${escapeHtml(item.activeQty)}</span>
                              <span class="badge badge--${st.tone}" style="padding:2px 6px;font-size:10px">${st.short}</span>
                            </span>
                            ${item.shortNote ? `<span class="shop-sub-note">${escapeHtml(item.shortNote)}</span>` : ''}
                          </span>
                          <span class="shop-right-col">
                            <span class="shop-price tabular-nums">${fmtVnd(item.activePrice)}</span>
                          </span>
                        </button>
                        <button type="button" class="shop-edit-btn ${item.hasOverride ? 'is-edited' : ''}" data-edit-qty="${item.id}" aria-label="Sửa số lượng đã mua ${escapeHtml(item.name)}">
                          ${icon('edit')}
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

  const showInStockSection = (state.shopMode === 'day' || state.shopMode === 'trip2') && filteredInStock.length > 0;
  const inStockTitle = state.shopMode === 'trip2'
    ? `Đã có sẵn từ Đợt 1 (${filteredInStock.length} món)`
    : `Đã có sẵn trong tủ (${filteredInStock.length} món)`;

  const inStockHtml = showInStockSection ? `
    <section style="display:flex;flex-direction:column;gap:8px">
      <button id="btn-toggle-instock" type="button" class="instock-toggle" aria-expanded="${state.showInStock}">
        <span style="display:flex;align-items:center;gap:8px">${icon('fridge')} <span>${inStockTitle}</span></span>
        ${icon(state.showInStock ? 'chevron-up' : 'chevron-down')}
      </button>
      ${state.showInStock ? `
        <div style="display:flex;flex-direction:column;gap:8px">
          ${filteredInStock.map((item) => `
            <button type="button" class="instock-card" data-open-instock="${item.id}" style="width:100%;text-align:left">
              <img src="${item.img}" alt="${escapeHtml(item.name)}" width="44" height="44" loading="lazy" style="width:44px;height:44px;border-radius:12px;object-fit:cover;border:1px solid var(--app-accent-ring);flex:none" />
              <div style="flex:1;min-inline-size:0;display:flex;flex-direction:column;gap:2px">
                <p style="font-size:14px;font-weight:600;color:var(--app-text)">${escapeHtml(item.name)}</p>
                <p style="font-size:12px;color:var(--app-muted)">${escapeHtml(item.activeQty)}, ${escapeHtml(item.shortNote)}</p>
              </div>
              <span class="badge badge--emerald tabular-nums">0đ</span>
            </button>
          `).join('')}
        </div>
      ` : ''}
    </section>
  ` : '';

  const pantryHtml = `
    <section class="bento-card bento-card--warm">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
        <div style="display:flex;align-items:center;gap:8px">
          <span style="color:var(--app-accent-ink)">${icon('package')}</span>
          <h2 style="font-size:14px;font-weight:700;color:var(--app-text)">Tủ đồ khô &amp; Gia vị Việt</h2>
        </div>
        <button id="btn-open-catalog-pantry" type="button" class="filter-pill" style="height:28px;min-block-size:28px;font-size:11px;padding:0 9px">Xem / Sửa giá</button>
      </div>
      <div>
        ${PANTRY_ITEMS.map((p) => {
          const eff = p.foodId && FOOD_MAP[p.foodId] ? getEffectiveFood(FOOD_MAP[p.foodId]) : null;
          const detailText = eff && eff.isOverridden
            ? `${eff.packLabel} — ${fmtVnd(eff.packPrice)} · ${p.detail}`
            : p.detail;
          return `
            <div class="pantry-row">
              ${p.img
                ? `<img src="${p.img}" alt="${escapeHtml(p.name)}" width="42" height="42" loading="lazy" class="pantry-thumb" />`
                : `<span class="pantry-thumb">${icon('sparkles')}</span>`}
              <div style="min-inline-size:0">
                <p style="font-size:13px;font-weight:600;color:var(--app-text)">${escapeHtml(p.name)}</p>
                <p style="font-size:12px;color:var(--app-muted);margin-top:1px">${escapeHtml(detailText)}</p>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </section>
  `;

  return `
    ${heroCard}
    <div class="store-grid stagger-in" style="--i:1" role="group" aria-label="Lọc nơi mua">${storeChips}</div>
    <div class="search-row stagger-in" style="--i:1">
      <div class="search-wrap">
        <span class="search-icon">${icon('search')}</span>
        <input id="shop-search" class="search-input" type="search" value="${escapeHtml(state.searchQuery)}" placeholder="Tìm nguyên liệu..." aria-label="Tìm nguyên liệu" />
      </div>
      <button id="btn-hide-checked" type="button" class="btn-hide-toggle ${state.hideChecked ? 'is-active' : ''}" aria-pressed="${state.hideChecked}">
        ${icon(state.hideChecked ? 'eye-off' : 'eye')}
        <span>${state.hideChecked ? 'Đang ẩn' : 'Ẩn đã mua'}</span>
      </button>
    </div>
    <div class="filter-pills-wrap stagger-in" style="--i:2" role="group" aria-label="Lọc nhóm thực phẩm">${catChips}</div>
    ${swipeTip}
    <div style="display:flex;flex-direction:column;gap:14px">${listHtml}</div>
    ${inStockHtml}
    ${pantryHtml}
  `;
}

function toggleShopCheck(checkKey, itemName = '') {
  const next = !state.checkedShop[checkKey];
  state.checkedShop[checkKey] = next;
  saveState();
  haptic(12);
  announceLive(`${itemName || 'Món'}: ${next ? 'đã bỏ giỏ' : 'đã bỏ chọn'}`);
  return next;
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
      if (!armed || locked) return;

      const direction = (entry.boundingClientRect.x - entry.rootBounds.x) > 0 ? 'left' : 'right';
      row.dataset.swipeDirection = direction;
      row.classList.toggle('is-activating', ratio < activateThreshold);

      if (ratio < commitThreshold) {
        locked = true;
        track.dataset.animating = '1';
        commitRowSwipe(row, track, card, direction, entry);
      }
    }, {
      root: track,
      threshold: [commitThreshold, activateThreshold, 0.92]
    });

    const handle = { innerObs, card, track };
    rowHandles.set(row, handle);
    return handle;
  }

  async function commitRowSwipe(row, track, card, direction, entry) {
    const key = row.dataset.checkKey;
    const name = row.dataset.itemName || '';
    const willBeChecked = !state.checkedShop[key];

    if (state.hideChecked && willBeChecked) {
      toggleShopCheck(key, name);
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

    const nowChecked = toggleShopCheck(key, name);
    showToast(`${nowChecked ? 'Đã bỏ giỏ' : 'Đã hoàn tác'}: ${name}`);

    if (state.shopMode === 'day' || state.shopMode === 'trip1' || state.shopMode === 'trip2') {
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
    rows.forEach((r) => rowHandles.get(r)?.innerObs.disconnect());
  });
}

/* ==========================================================================
   Tab 2: Thực đơn 7 ngày — Magazine Bento + Horizontal Swipe Pager
   ========================================================================== */
function buildMenuSummaryInner(day) {
  const tot = getDayTotals(day);
  const pctP = Math.min(100, Math.round((tot.p / TARGETS.p) * 100));
  const pctC = Math.min(100, Math.round((tot.c / TARGETS.c) * 100));
  const pctF = Math.min(100, Math.round((tot.f / TARGETS.f) * 100));

  const weekRows = MEAL_PLAN.map((d) => {
    const t = getDayTotals(d);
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

  const avg = MEAL_PLAN.reduce((acc, d) => {
    const t = getDayTotals(d);
    return { kcal: acc.kcal + t.kcal / 7, p: acc.p + t.p / 7, c: acc.c + t.c / 7, f: acc.f + t.f / 7 };
  }, { kcal: 0, p: 0, c: 0, f: 0 });

  return `
    <div class="macro-hero-top">
      <div>
        <span class="micro-label">${day.label}</span>
        <div style="display:flex;align-items:baseline;gap:6px;margin-top:3px">
          <span class="display-num">${Math.round(tot.kcal)}</span>
          <span style="font-size:13px;font-weight:600;color:var(--app-muted)">kcal / ngày</span>
        </div>
      </div>
      <button id="btn-toggle-week" type="button" class="filter-pill" style="height:34px;min-block-size:34px;font-size:12px;padding:0 12px;background:var(--app-surface-subtle);border-color:transparent">
        ${state.showWeekTable ? 'Ẩn bảng tuần' : 'Bảng 7 ngày'}
      </button>
    </div>

    <div class="bento-grid-3">
      <div class="macro-mini">
        <div class="macro-mini-top">
          <span class="macro-mini-lbl">Đạm</span>
          <span class="macro-mini-val tabular-nums">${fmtNum(tot.p)}g</span>
        </div>
        <div class="macro-mini-track"><div class="macro-mini-fill" style="width:${pctP}%;background:var(--tone-amber)"></div></div>
        <span class="macro-mini-target tabular-nums">Mục tiêu ${fmtNum(TARGETS.p)}g</span>
      </div>
      <div class="macro-mini">
        <div class="macro-mini-top">
          <span class="macro-mini-lbl">Carb</span>
          <span class="macro-mini-val tabular-nums">${fmtNum(tot.c)}g</span>
        </div>
        <div class="macro-mini-track"><div class="macro-mini-fill" style="width:${pctC}%;background:var(--tone-sky)"></div></div>
        <span class="macro-mini-target tabular-nums">Mục tiêu ${fmtNum(TARGETS.c)}g</span>
      </div>
      <div class="macro-mini">
        <div class="macro-mini-top">
          <span class="macro-mini-lbl">Fat</span>
          <span class="macro-mini-val tabular-nums">${fmtNum(tot.f)}g</span>
        </div>
        <div class="macro-mini-track"><div class="macro-mini-fill" style="width:${pctF}%;background:var(--tone-rose)"></div></div>
        <span class="macro-mini-target tabular-nums">Mục tiêu ${fmtNum(TARGETS.f)}g</span>
      </div>
    </div>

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
  const activeDayObj = MEAL_PLAN.find((d) => d.id === state.activeDay) || MEAL_PLAN[0];

  const dayPills = MEAL_PLAN.map((d) => {
    const active = d.id === activeDayObj.id;
    return `
      <button data-day-pill="${d.id}" type="button" class="day-capsule ${active ? 'is-active' : ''}" ${active ? 'aria-current="true"' : ''}>
        <span class="day-capsule-id">${d.short}</span>
        <span class="day-capsule-sub tabular-nums">${Math.round(getDayTotals(d).kcal)}</span>
      </button>
    `;
  }).join('');

  const pagesHtml = MEAL_PLAN.map((d) => {
    const isInitialDay = d.id === activeDayObj.id;
    const cards = d.meals.map((m, idx) => {
      const mt = getMealTotals(m);
      const imgSrc = MEAL_IMAGES[m.imgKey] || MEAL_IMAGES.chicken;
      const isLcp = isInitialDay && idx === 0;
      return `
        <button type="button" data-meal-day="${d.id}" data-meal-idx="${idx}" class="meal-card">
          <div class="meal-hero">
            <img src="${imgSrc}" alt="${escapeHtml(m.title)}" width="640" height="400" loading="${isLcp ? 'eager' : 'lazy'}" fetchpriority="${isLcp ? 'high' : 'low'}" />
            <div class="meal-hero-shade"></div>
            <div class="meal-hero-top">
              <div style="display:flex;align-items:center;gap:6px">
                <span class="glass-pill">${m.type}</span>
                <span class="glass-pill">${escapeHtml(m.method)}</span>
              </div>
              <span class="glass-pill glass-pill--light tabular-nums">${Math.round(mt.kcal)} kcal</span>
            </div>
            <div class="meal-hero-bottom">
              <h3 class="meal-hero-title">${escapeHtml(m.title)}</h3>
            </div>
          </div>
          <div class="meal-body">
            <ul class="bullet-list">
              ${m.items.map((it) => `<li class="bullet-item"><span class="bullet-dot"></span><span>${escapeHtml(it.name)}</span></li>`).join('')}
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

    return `<section class="snap-page" data-pane-id="${d.id}" aria-label="Thực đơn ${d.label}">${cards}</section>`;
  }).join('');

  return `
    <div id="menu-day-rail" class="day-grid-7 stagger-in" style="--i:0" role="navigation" aria-label="Chọn ngày thực đơn">${dayPills}</div>
    <section id="menu-day-summary" class="bento-card stagger-in" style="--i:1">
      ${buildMenuSummaryInner(activeDayObj)}
    </section>
    <p style="font-size:12px;color:var(--app-muted);padding:0 4px">Vuốt ngang để chuyển ngày.</p>
    <div id="menu-pager" class="snap-pager">${pagesHtml}</div>
  `;
}

/* ==========================================================================
   Tab 3: Sơ chế 60' — Dark Kitchen Timer Studio + Editorial Steps
   ========================================================================== */
let timerState = { seconds: 1200, total: 1200, label: "Hấp khoai lang & khoai tây (20')", running: false, intervalId: null };

function formatTimer(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function renderPrepTab() {
  const total = PREP_STEPS.length;
  const doneCount = PREP_STEPS.filter((s) => state.checkedPrep[s.id]).length;
  const pct = Math.round((doneCount / total) * 100);

  const presets = [
    { secs: 1200, short: "Hấp khoai 20'", label: "Hấp khoai lang & khoai tây (20')" },
    { secs: 600,  short: "Saba áp chảo 10'", label: "Áp chảo cá saba sốt cà (10')" },
    { secs: 600,  short: "Bún canh 10'", label: "Nấu bún canh sáng nhanh (10')" },
    { secs: 480,  short: "Rim / Xào 8'", label: "Rim sườn / xào dầu hào (8')" }
  ];

  const stepsHtml = PREP_STEPS.map((step, idx) => {
    const done = !!state.checkedPrep[step.id];
    const stepNum = String(idx + 1).padStart(2, '0');
    return `
      <button data-prep-id="${step.id}" type="button" aria-pressed="${done}" class="bento-card prep-step-card stagger-in ${done ? 'is-done' : ''}" style="--i:${idx + 1}">
        <span class="check-circle" style="margin-top:2px;flex:none">${done ? icon('check') : ''}</span>
        <div style="flex:1;min-inline-size:0;display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <span class="badge badge--emerald">${escapeHtml(step.time)}</span>
            <span class="prep-step-num">${stepNum}</span>
          </div>
          <h3 style="font-size:15px;font-weight:700;line-height:1.3;${done ? 'text-decoration:line-through;color:var(--app-muted)' : ''}">${escapeHtml(step.title)}</h3>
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
    <section class="bento-card bento-card--dark stagger-in" style="--i:0;display:flex;flex-direction:column;gap:14px">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div>
          <span class="micro-label" style="color:#6ee7b7">Đồng hồ bếp</span>
          <p id="timer-display" class="timer-display" style="margin-top:6px;color:#f8fafc">${formatTimer(timerState.seconds)}</p>
          <p id="timer-label" style="font-size:12px;color:var(--app-dark-card-muted);margin-top:6px">${escapeHtml(timerState.label)}</p>
        </div>
        <span class="badge tabular-nums" style="background:rgba(255,255,255,0.1);color:#f8fafc;padding:5px 10px">${doneCount}/${total} bước (${pct}%)</span>
      </div>

      <div class="timer-presets">
        ${presets.map((p) => {
          const active = timerState.label === p.label;
          return `<button data-preset="${p.secs}" data-preset-label="${p.label}" type="button" class="btn-preset ${active ? 'is-active' : ''}">${p.short}</button>`;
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
    </section>

    <div style="display:flex;flex-direction:column;gap:10px">${stepsHtml}</div>
  `;
}

/* ==========================================================================
   Tab 4: Tạp chí dinh dưỡng — Editorial Magazine Feed
   ========================================================================== */
function renderGuideTab() {
  const leadCard = `
    <section class="mag-lead-card stagger-in" style="--i:0">
      <span class="mag-lead-kicker">Chuyên đề dinh dưỡng</span>
      <h2 class="mag-lead-title">Bữa cơm Việt cân bằng &amp; nhẹ bụng</h2>
      <p class="mag-lead-copy">Thực đơn 7 ngày được tính trực tiếp từ kho 36 thực phẩm đo chuẩn — kết hợp đạm nạc luân phiên, cá biển giàu Omega-3, canh rau nóng và các món cuốn kiểu Việt giúp dễ ăn lâu dài mà vẫn bám sát mục tiêu hình thể.</p>
    </section>
  `;

  const articlesHtml = NUTRITION_ARTICLES.map((art, idx) => `
    <article class="mag-article stagger-in" style="--i:${idx + 1}">
      <div class="mag-article-media">
        <img src="${art.img}" alt="${escapeHtml(art.title)}" width="640" height="400" loading="${idx < 1 ? 'eager' : 'lazy'}" />
        <div class="mag-article-shade"></div>
        <span class="glass-pill mag-article-tag">${escapeHtml(art.category)}</span>
      </div>
      <div class="mag-article-body">
        <h3 class="mag-article-title">${escapeHtml(art.title)}</h3>
        <p class="mag-article-copy">${escapeHtml(art.lead)}</p>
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
    </article>
  `).join('');

  const plateCard = `
    <section class="bento-card stagger-in" style="--i:7;display:flex;flex-direction:column;gap:12px">
      <div>
        <span class="micro-label">Gợi ý hằng ngày</span>
        <h2 style="font-size:16px;font-weight:700;margin-top:3px">Tỷ lệ đĩa ăn cân bằng mỗi ngày</h2>
      </div>
      <div class="mag-plate-grid">
        <div class="mag-plate-item">
          <span class="mag-plate-num" style="color:var(--app-accent-ink)">1/2</span>
          <span class="mag-plate-label">Rau củ &amp; trái cây</span>
          <span class="mag-plate-desc">Canh rau nóng, rau cuốn sống, cà chua và ổi tươi</span>
        </div>
        <div class="mag-plate-item">
          <span class="mag-plate-num" style="color:var(--tone-amber-ink)">1/4</span>
          <span class="mag-plate-label">Đạm nạc luân phiên</span>
          <span class="mag-plate-desc">Cá biển, gà, thăn lợn, sườn cốt lết, bò, tôm &amp; trứng</span>
        </div>
        <div class="mag-plate-item">
          <span class="mag-plate-num" style="color:var(--tone-sky-ink)">1/4</span>
          <span class="mag-plate-label">Tinh bột hợp vị Việt</span>
          <span class="mag-plate-desc">Cơm ST25, bún tươi, bánh tráng cuốn, khoai lang &amp; khoai tây</span>
        </div>
        <div class="mag-plate-item">
          <span class="mag-plate-num" style="color:var(--tone-purple-ink)">2–2,5L</span>
          <span class="mag-plate-label">Nước lọc mỗi ngày</span>
          <span class="mag-plate-desc">Uống rải đều trong ngày để hỗ trợ chuyển hóa</span>
        </div>
      </div>
    </section>
  `;

  return `
    ${leadCard}
    ${articlesHtml}
    ${plateCard}
  `;
}

/* ==========================================================================
   Horizontal Snap Pager Wiring (scrollsnapchange + IntersectionObserver fallback)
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

  if ('onscrollsnapchange' in HTMLElement.prototype) {
    const handler = (e) => {
      const snapped = e.snapTargetInline;
      if (snapped?.dataset?.paneId) onSnap(snapped.dataset.paneId);
    };
    pager.addEventListener('scrollsnapchange', handler);
    activePagerCleanup = () => pager.removeEventListener('scrollsnapchange', handler);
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
    activePagerCleanup = () => io.disconnect();
  }
}

/* ==========================================================================
   Master Render & Dynamic Event Delegation
   ========================================================================== */
function render() {
  cleanupShopObservers();
  if (activePagerCleanup) {
    activePagerCleanup();
    activePagerCleanup = null;
  }

  renderHeader();
  const main = document.getElementById('main-content');
  if (state.activeTab === 'shop') main.innerHTML = renderShopTab();
  else if (state.activeTab === 'menu') main.innerHTML = renderMenuTab();
  else if (state.activeTab === 'prep') main.innerHTML = renderPrepTab();
  else main.innerHTML = renderGuideTab();

  bindDynamicEvents();
}

function bindMenuSummaryToggle() {
  const weekBtn = document.getElementById('btn-toggle-week');
  if (weekBtn) {
    weekBtn.onclick = () => {
      state.showWeekTable = !state.showWeekTable;
      saveState();
      const day = MEAL_PLAN.find((d) => d.id === state.activeDay) || MEAL_PLAN[0];
      document.getElementById('menu-day-summary').innerHTML = buildMenuSummaryInner(day, getActiveProfile());
      bindMenuSummaryToggle();
    };
  }
}

function bindDynamicEvents() {
  if (state.activeTab === 'shop') {
    setupSwipeableShopLists();

    document.getElementById('btn-open-catalog')?.addEventListener('click', openCatalogSheet);
    document.getElementById('btn-open-catalog-pantry')?.addEventListener('click', openCatalogSheet);

    document.querySelectorAll('[data-shop-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.shopMode = btn.dataset.shopMode;
        saveState();
        render();
      });
    });

    document.querySelectorAll('[data-shop-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.shopDay = btn.dataset.shopDay;
        saveState();
        render();
      });
    });

    document.querySelectorAll('[data-store]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.storeFilter = btn.dataset.store;
        saveState();
        render();
      });
    });

    document.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.shopFilter = btn.dataset.cat;
        saveState();
        render();
      });
    });

    const searchEl = document.getElementById('shop-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const nextEl = document.getElementById('shop-search');
        if (nextEl) {
          nextEl.focus();
          try { nextEl.setSelectionRange(pos, pos); } catch (err) {}
        }
      });
    }

    const hideBtn = document.getElementById('btn-hide-checked');
    if (hideBtn) {
      hideBtn.addEventListener('click', () => {
        state.hideChecked = !state.hideChecked;
        saveState();
        render();
      });
    }

    const tipBtn = document.getElementById('btn-dismiss-swipe-tip');
    if (tipBtn) {
      tipBtn.addEventListener('click', () => {
        state.dismissedSwipeTip = true;
        saveState();
        render();
      });
    }

    const inStockBtn = document.getElementById('btn-toggle-instock');
    if (inStockBtn) {
      inStockBtn.addEventListener('click', () => {
        state.showInStock = !state.showInStock;
        saveState();
        render();
      });
    }

    document.querySelectorAll('[data-toggle-key]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const row = btn.closest('.shop-row');
        const key = btn.dataset.toggleKey;
        const name = row?.dataset.itemName || '';
        toggleShopCheck(key, name);
        render();
      });
    });

    document.querySelectorAll('[data-edit-qty]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const itemId = btn.dataset.editQty;
        const scopedItem = getScopedShoppingData().toBuy.find((i) => i.id === itemId);
        if (scopedItem) openEditQtySheet(scopedItem);
      });
    });

    document.querySelectorAll('[data-open-item]').forEach((el) => {
      el.addEventListener('click', () => {
        const itemId = el.dataset.openItem;
        const scopedItem = getScopedShoppingData().toBuy.find((i) => i.id === itemId);
        if (scopedItem) openItemSheet(scopedItem, false);
      });
    });

    document.querySelectorAll('[data-open-instock]').forEach((el) => {
      el.addEventListener('click', () => {
        const itemId = el.dataset.openInstock;
        const inItem = getScopedShoppingData().inStock.find((i) => i.id === itemId);
        if (inItem) openItemSheet(inItem, true);
      });
    });
  } else if (state.activeTab === 'menu') {
    bindMenuSummaryToggle();

    const syncActiveDayUI = (dayId) => {
      if (state.activeDay === dayId) return;
      state.activeDay = dayId;
      saveState();
      haptic(6);
      renderHeader();
      const day = MEAL_PLAN.find((d) => d.id === dayId) || MEAL_PLAN[0];
      const summary = document.getElementById('menu-day-summary');
      if (summary) {
        summary.innerHTML = buildMenuSummaryInner(day, getActiveProfile());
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
      btn.addEventListener('click', () => {
        const id = btn.dataset.prepId;
        state.checkedPrep[id] = !state.checkedPrep[id];
        saveState();
        haptic(10);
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

    const toggleBtn = document.getElementById('btn-timer-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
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
    }

    const resetTimerBtn = document.getElementById('btn-timer-reset');
    if (resetTimerBtn) {
      resetTimerBtn.addEventListener('click', () => {
        clearInterval(timerState.intervalId);
        timerState.running = false;
        timerState.intervalId = null;
        timerState.seconds = timerState.total;
        render();
      });
    }
  }
}

/* ==========================================================================
   Same-Document View Transitions & Global Wiring
   ========================================================================== */
function switchTab(nextTab, viaKeyboard = false) {
  const scroller = document.getElementById('scroll-viewport');
  if (state.activeTab === nextTab) {
    scroller?.scrollTo({ top: 0, behavior: reduceMotion() ? 'instant' : 'smooth' });
    return;
  }
  state.activeTab = nextTab;
  saveState();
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

document.getElementById('btn-theme-toggle').addEventListener('click', () => {
  state.darkMode = !isDarkActive();
  saveState();
  haptic(8);
  applyTheme();
  showToast(state.darkMode ? 'Đã bật giao diện tối' : 'Đã bật giao diện sáng');
});

const mealDialog = document.getElementById('meal-dialog');
const itemDialog = document.getElementById('item-dialog');
const editQtyDialog = document.getElementById('edit-qty-dialog');
const catalogDialog = document.getElementById('catalog-dialog');
const resetDialog = document.getElementById('reset-dialog');

[mealDialog, itemDialog, editQtyDialog, catalogDialog, resetDialog].forEach(wireBottomSheet);

document.getElementById('btn-meal-dialog-close').addEventListener('click', () => closeTopLayer(mealDialog));
document.getElementById('btn-item-dialog-close').addEventListener('click', () => closeTopLayer(itemDialog));
document.getElementById('btn-edit-qty-close').addEventListener('click', () => closeTopLayer(editQtyDialog));
document.getElementById('btn-catalog-dialog-close').addEventListener('click', () => closeTopLayer(catalogDialog));

document.getElementById('btn-edit-qty-save').addEventListener('click', async () => {
  if (!currentEditTarget) return;
  const qtyRaw = Number(document.getElementById('edit-qty-input')?.value);
  const qty = Number.isFinite(qtyRaw) && qtyRaw >= 0 ? +qtyRaw.toFixed(2) : 0;
  const priceStr = (document.getElementById('edit-price-input')?.value || '').trim();
  const customPrice = priceStr === '' ? null : Math.max(0, Math.round(Number(priceStr) || 0));

  state.purchasedOverrides[currentEditTarget.checkKey] = { qty, price: customPrice };
  state.checkedShop[currentEditTarget.checkKey] = qty > 0;
  saveState();
  haptic(14);
  const savedName = currentEditTarget.name;
  const savedUnit = currentEditTarget.packUnit;
  await closeTopLayer(editQtyDialog);
  render();
  showToast(qty > 0 ? `Đã lưu ${fmtQty(qty, savedUnit)}: ${savedName}` : `Đã cập nhật chưa mua (0): ${savedName}`);
});

document.getElementById('btn-edit-qty-reset').addEventListener('click', async () => {
  if (!currentEditTarget) return;
  delete state.purchasedOverrides[currentEditTarget.checkKey];
  saveState();
  haptic(10);
  await closeTopLayer(editQtyDialog);
  render();
  showToast('Đã đưa số lượng về mức quy định');
});

document.getElementById('btn-reset-open').addEventListener('click', () => {
  haptic(10);
  resetDialog.showModal();
});
document.getElementById('btn-reset-cancel').addEventListener('click', () => closeTopLayer(resetDialog));
document.getElementById('btn-reset-confirm').addEventListener('click', async () => {
  state.checkedShop = {};
  state.purchasedOverrides = {};
  state.checkedPrep = {};
  state.checkedLifestyle = {};
  state.hideChecked = false;
  state.searchQuery = '';
  saveState();
  haptic(16);
  await closeTopLayer(resetDialog);
  render();
  showToast('Đã đặt lại danh sách cho tuần mới');
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

render();
