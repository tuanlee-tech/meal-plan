import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function findChromeExecutable() {
  const pwCache = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (fs.existsSync(pwCache)) {
    for (const dir of fs.readdirSync(pwCache)) {
      if (!dir.startsWith('chromium-')) continue;
      const candidate = path.join(pwCache, dir, 'chrome-linux64', 'chrome');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  const sysChrome = '/usr/bin/google-chrome';
  if (fs.existsSync(sysChrome)) return sysChrome;
  throw new Error('Could not locate a Chromium/Chrome executable.');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      server.close((err) => (err ? reject(err) : resolve(addr.port)));
    });
    server.on('error', reject);
  });
}

async function waitForServer(url, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/api/template`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for Wrangler server at ${url}`);
}

async function run() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meal-plan-e2e-'));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  let wranglerProc = null;
  let browser = null;

  try {
    console.log('[e2e] Applying D1 migrations locally...');
    execFileSync(
      'wrangler',
      ['d1', 'migrations', 'apply', 'meal-plan-db', '--local', '--persist-to', tmpDir],
      { cwd: ROOT, stdio: 'pipe', env: { ...process.env, CI: 'true' } }
    );

    console.log(`[e2e] Starting wrangler pages dev on ${baseUrl}...`);
    wranglerProc = spawn(
      'wrangler',
      [
        'pages',
        'dev',
        'public',
        '--ip',
        '127.0.0.1',
        '--port',
        String(port),
        '--persist-to',
        tmpDir,
        '--show-interactive-dev-session=false'
      ],
      {
        cwd: ROOT,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, CI: 'true' }
      }
    );

    let serverLogs = '';
    wranglerProc.stdout.on('data', (c) => { serverLogs += c.toString(); });
    wranglerProc.stderr.on('data', (c) => { serverLogs += c.toString(); });

    try {
      await waitForServer(baseUrl, 25000);
    } catch (err) {
      throw new Error(`${err.message}\nServer logs:\n${serverLogs}`);
    }

    const executablePath = findChromeExecutable();
    console.log(`[e2e] Launching browser: ${executablePath}`);
    browser = await chromium.launch({
      executablePath,
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage']
    });

    // 1. Guest read-only browsing + edit guard
    const ctx1 = await browser.newContext({ viewport: { width: 412, height: 915 } });
    const page1 = await ctx1.newPage();
    page1.setDefaultTimeout(10000);

    await page1.goto(baseUrl, { waitUntil: 'networkidle' });
    await page1.waitForSelector('[data-workspace-banner="guest"]');

    // Dismiss onboarding card if shown (does not mutate server data for guest)
    const dismissBtn = page1.locator('#btn-dismiss-onboarding');
    if (await dismissBtn.isVisible()) {
      await dismissBtn.click();
    }

    // Browse all 4 Menu Plans read-only
    for (const menuId of ['bun_cuon', 'com_bo', 'udon_nuong', 'com_nha']) {
      await page1.locator(`[data-select-menu="${menuId}"]`).click();
      await assert.doesNotReject(() => page1.waitForSelector(`[data-select-menu="${menuId}"].is-active`));
    }

    // Browse Prep & Guide tabs read-only
    await page1.locator('[data-nav="prep"]').click();
    await page1.waitForSelector('.timer-studio-card');
    await page1.locator('[data-nav="guide"]').click();
    await page1.waitForSelector('.mag-preview-card');
    await page1.locator('[data-nav="shop"]').click();
    await page1.waitForSelector('.shop-row');

    // Attempt to check off a shopping item as guest -> opens auth dialog, item stays unchecked
    const firstCheckBtn = page1.locator('.shop-check-btn').first();
    await firstCheckBtn.click();
    await page1.waitForSelector('#auth-dialog[open]');
    assert.equal(await firstCheckBtn.getAttribute('aria-pressed'), 'false');
    console.log('[e2e] PASS: guest read-only browsing & edit prompt');

    // 2. Register & automatic Personal Workspace fork
    await page1.locator('[data-auth-mode="register"]').click();
    await page1.fill('#auth-name-input', 'Smoke Tester');
    await page1.fill('#auth-email-input', 'smoke@example.com');
    await page1.fill('#auth-password-input', 'StrongPass123!');
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes('/api/auth/register') && r.status() === 201),
      page1.click('#btn-auth-submit')
    ]);
    await page1.waitForSelector('#auth-dialog:not([open])');
    assert.equal(await page1.locator('[data-workspace-banner="guest"]').count(), 0);

    // Switch Menu Plan to Thanh Mát and check off first shopping item
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes('/api/workspace/state') && r.status() === 200),
      page1.locator('[data-select-menu="bun_cuon"]').click()
    ]);

    const itemCheckKey = await page1.locator('.shop-row').first().getAttribute('data-check-key');
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes('/api/workspace/state') && r.status() === 200),
      page1.locator(`[data-toggle-key="${itemCheckKey}"]`).click()
    ]);
    assert.equal(await page1.locator(`[data-toggle-key="${itemCheckKey}"]`).getAttribute('aria-pressed'), 'true');

    // Check off first prep step
    await page1.locator('[data-nav="prep"]').click();
    const prepId = await page1.locator('[data-prep-id]').first().getAttribute('data-prep-id');
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes('/api/workspace/state') && r.status() === 200),
      page1.locator(`[data-prep-id="${prepId}"]`).click()
    ]);
    assert.equal(await page1.locator(`[data-prep-id="${prepId}"]`).getAttribute('aria-pressed'), 'true');
    console.log('[e2e] PASS: register, fork, and cloud mutations');

    // 3. Reload persistence
    await page1.reload({ waitUntil: 'networkidle' });
    await page1.waitForSelector(`[data-prep-id="${prepId}"][aria-pressed="true"]`);
    await page1.locator('[data-nav="shop"]').click();
    await page1.waitForSelector('[data-select-menu="bun_cuon"].is-active');
    assert.equal(await page1.locator(`[data-toggle-key="${itemCheckKey}"]`).getAttribute('aria-pressed'), 'true');
    console.log('[e2e] PASS: reload persistence');

    // 3b. Food Item CRUD end-to-end (create, reload persist, referenced 409 guard, delete unreferenced)
    await page1.click('#btn-tools-open');
    await page1.waitForSelector('#tools-dialog[open]');
    await page1.click('#btn-tools-catalog');
    await page1.waitForSelector('#catalog-dialog[open]');
    await page1.click('#btn-catalog-add');
    await page1.waitForSelector('#food-editor-dialog[open]');
    await page1.fill('#fe-name', 'Cá hồi Na Uy');
    await page1.selectOption('#fe-cat', 'Đạm & Trứng');
    await page1.selectOption('#fe-macro-role', 'protein');
    await page1.fill('#fe-base-qty', '100');
    await page1.fill('#fe-base-unit', 'g');
    await page1.fill('#fe-kcal', '208');
    await page1.fill('#fe-p', '20');
    await page1.fill('#fe-c', '0');
    await page1.fill('#fe-f', '13');
    await page1.fill('#fe-pack-size', '300');
    await page1.fill('#fe-pack-unit', 'g');
    await page1.fill('#fe-pack-label', '1 khay 300g');
    await page1.fill('#fe-pack-price', '145000');
    await page1.selectOption('#fe-store', 'kfm');

    const [createFoodRes] = await Promise.all([
      page1.waitForResponse((r) => r.url().includes('/api/workspace/foods') && r.request().method() === 'POST' && r.status() === 201),
      page1.click('#btn-food-editor-save')
    ]);
    const createdFoodJson = await createFoodRes.json();
    const createdFoodId = createdFoodJson.food.id;
    await page1.waitForSelector(`[data-catalog-card="${createdFoodId}"]`);

    // Reload and confirm custom Food Item persisted in D1
    await page1.reload({ waitUntil: 'networkidle' });
    await page1.click('#btn-tools-open');
    await page1.waitForSelector('#tools-dialog[open]');
    await page1.click('#btn-tools-catalog');
    await page1.waitForSelector('#catalog-dialog[open]');
    await page1.waitForSelector(`[data-catalog-card="${createdFoodId}"]`);

    // Referenced System Template food delete shows 409 conflict list and does not delete
    await page1.click('[data-catalog-edit="uc_ga"]');
    await page1.waitForSelector('#food-editor-dialog[open]');
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes('/api/workspace/foods/uc_ga') && r.request().method() === 'DELETE' && r.status() === 409),
      page1.click('#btn-food-delete')
    ]);
    await page1.waitForSelector('#food-delete-conflict');
    await page1.click('#btn-food-editor-close');
    await page1.waitForSelector('#food-editor-dialog:not([open])');

    // Delete unreferenced custom Food Item
    await page1.click(`[data-catalog-edit="${createdFoodId}"]`);
    await page1.waitForSelector('#food-editor-dialog[open]');
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes(`/api/workspace/foods/${createdFoodId}`) && r.request().method() === 'DELETE' && r.status() === 200),
      page1.click('#btn-food-delete')
    ]);
    await page1.waitForSelector('#food-editor-dialog:not([open])');
    assert.equal(await page1.locator(`[data-catalog-card="${createdFoodId}"]`).count(), 0);
    await page1.click('#btn-catalog-dialog-close');
    await page1.waitForSelector('#catalog-dialog:not([open])');
    console.log('[e2e] PASS: Food Item CRUD (create, reload persist, 409 guard, delete)');

    // 3c. Stores & Shopping Trip schedules CRUD end-to-end
    await page1.click('#btn-tools-open');
    await page1.waitForSelector('#tools-dialog[open]');
    await page1.click('#btn-tools-stores');
    await page1.waitForSelector('#stores-dialog[open]');
    await page1.click('#btn-stores-add');
    await page1.waitForSelector('#store-editor-dialog[open]');
    await page1.fill('#se-label', 'WinMart+');
    await page1.fill('#se-short', 'WinMart');
    await page1.click('[data-pick-store-tone="purple"]');
    const [createStoreRes] = await Promise.all([
      page1.waitForResponse((r) => r.url().includes('/api/workspace/stores') && r.request().method() === 'POST' && r.status() === 201),
      page1.click('#btn-store-editor-save')
    ]);
    const customStoreId = (await createStoreRes.json()).store.id;
    await page1.waitForSelector(`[data-store-mgr-card="${customStoreId}"]`);

    // Reorder custom store up
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes('/api/workspace/stores/reorder') && r.status() === 200),
      page1.click(`[data-store-move-up="${customStoreId}"]`)
    ]);

    // Referenced store delete shows 409 conflict panel and preserves store
    await page1.click('[data-store-edit="kfm"]');
    await page1.waitForSelector('#store-editor-dialog[open]');
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes('/api/workspace/stores/kfm') && r.request().method() === 'DELETE' && r.status() === 409),
      page1.click('#btn-store-delete')
    ]);
    await page1.waitForSelector('#store-delete-conflict');
    await page1.click('#btn-store-editor-close');
    await page1.waitForSelector('#store-editor-dialog:not([open])');

    // Close stores dialog and verify pill appears on Shopping List
    await page1.click('#btn-stores-close');
    await page1.waitForSelector('#stores-dialog:not([open])');
    await page1.waitForSelector(`[data-store="${customStoreId}"]`);

    // Reload and confirm custom store persisted in D1
    await page1.reload({ waitUntil: 'networkidle' });
    await page1.waitForSelector(`[data-store="${customStoreId}"]`);

    // Delete unreferenced custom store
    await page1.click('#btn-tools-open');
    await page1.waitForSelector('#tools-dialog[open]');
    await page1.click('#btn-tools-stores');
    await page1.waitForSelector('#stores-dialog[open]');
    await page1.click(`[data-store-edit="${customStoreId}"]`);
    await page1.waitForSelector('#store-editor-dialog[open]');
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes(`/api/workspace/stores/${customStoreId}`) && r.request().method() === 'DELETE' && r.status() === 200),
      page1.click('#btn-store-delete')
    ]);
    await page1.waitForSelector('#store-editor-dialog:not([open])');
    assert.equal(await page1.locator(`[data-store-mgr-card="${customStoreId}"]`).count(), 0);
    await page1.click('#btn-stores-close');
    await page1.waitForSelector('#stores-dialog:not([open])');

    // Shopping Trip schedule: switch to 3-trip split, rename Trip 1, save, reload
    await page1.click('#btn-tools-open');
    await page1.waitForSelector('#tools-dialog[open]');
    await page1.click('#btn-tools-trips');
    await page1.waitForSelector('#trips-dialog[open]');
    await page1.click('[data-trip-preset="3"]');
    await page1.fill('[data-trip-label-idx="0"]', 'Đầu tuần');
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes('/api/workspace/shopping-trips') && r.request().method() === 'PUT' && r.status() === 200),
      page1.click('#btn-trips-save')
    ]);
    await page1.waitForSelector('#trips-dialog:not([open])');
    await page1.waitForSelector('[data-shop-mode="trip3"]');
    const trip1Text = await page1.locator('[data-shop-mode="trip1"]').textContent();
    assert.ok(trip1Text.includes('Đầu tuần'));

    // Reload and confirm 3-trip schedule persisted in D1
    await page1.reload({ waitUntil: 'networkidle' });
    await page1.waitForSelector('[data-shop-mode="trip3"]');
    await page1.click('[data-shop-mode="trip2"]');
    await page1.click('[data-shop-mode="trip3"]');
    await page1.click('[data-shop-mode="trip1"]');
    console.log('[e2e] PASS: Stores & Shopping Trip schedules CRUD (create, reorder, 409 guard, delete, 3-trip persist)');

    // 3d. Menu Plan, Meal, Meal Entry CRUD & ADR-0002 explicit MacroEngine scaling + undo
    await page1.click('[data-nav="menu"]');
    await page1.waitForSelector('[data-open-menu-picker]');
    await page1.click('[data-open-menu-picker]');
    await page1.waitForSelector('#menu-picker-dialog[open]');
    await page1.click('#btn-menu-plan-add');
    await page1.waitForSelector('#menu-plan-editor-dialog[open]');
    await page1.fill('#mpe-name', 'Chay E2E');
    const [createPlanRes] = await Promise.all([
      page1.waitForResponse((r) => r.url().includes('/api/workspace/menu-plans') && r.request().method() === 'POST' && r.status() === 201),
      page1.click('#btn-menu-plan-editor-save')
    ]);
    const customPlanId = (await createPlanRes.json()).menuPlan.id;
    await page1.waitForSelector('#menu-plan-editor-dialog:not([open])');
    await page1.click('#btn-menu-picker-close');
    await page1.waitForSelector('#menu-picker-dialog:not([open])');

    // Add a Meal to the active day on the blank Menu Plan
    const addMealBtn = page1.locator('[data-add-meal-day]').first();
    await addMealBtn.click();
    await page1.waitForSelector('#meal-editor-dialog[open]');
    await page1.fill('#ml-type', 'Trưa');
    await page1.fill('#ml-title', 'Cơm đậu hũ E2E');
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes(`/api/workspace/menu-plans/${customPlanId}/meals`) && r.request().method() === 'POST' && r.status() === 201),
      page1.click('#btn-meal-editor-save')
    ]);
    await page1.waitForSelector('#meal-editor-dialog:not([open])');
    await page1.waitForSelector('.meal-card');

    // Open Meal sheet and add a Food Item entry
    await page1.locator('.meal-card').first().click();
    await page1.waitForSelector('#meal-dialog[open]');
    await page1.fill('#me-add-qty', '200');
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes('/entries') && r.request().method() === 'POST' && r.status() === 201),
      page1.click('#btn-me-add-submit')
    ]);
    await page1.waitForSelector('[data-meal-entry-row]');
    await page1.click('#btn-meal-dialog-close');
    await page1.waitForSelector('#meal-dialog:not([open])');

    // Reload and verify custom Menu Plan, Meal, and Entry persisted
    await page1.reload({ waitUntil: 'networkidle' });
    await page1.waitForSelector('.meal-card');

    // Delete custom Menu Plan to return to baseline plans
    await page1.click('[data-open-menu-picker]');
    await page1.waitForSelector('#menu-picker-dialog[open]');
    await page1.click(`[data-menu-edit="${customPlanId}"]`);
    await page1.waitForSelector('#menu-plan-editor-dialog[open]');
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes(`/api/workspace/menu-plans/${customPlanId}`) && r.request().method() === 'DELETE' && r.status() === 200),
      page1.click('#btn-menu-plan-delete')
    ]);
    await page1.waitForSelector('#menu-plan-editor-dialog:not([open])');
    await page1.click('#btn-menu-picker-close');
    await page1.waitForSelector('#menu-picker-dialog:not([open])');

    // Switch to bun_cuon and verify ADR-0002 target-only save does NOT mutate day kcal
    await page1.click('[data-select-menu="bun_cuon"]');
    await page1.waitForSelector('[data-select-menu="bun_cuon"].is-active');
    const kcalBefore = await page1.locator('#menu-day-summary .display-num').textContent();

    await page1.click('#btn-open-macro-target');
    await page1.waitForSelector('#macro-target-dialog[open]');
    await page1.fill('#macro-kcal-input', '2300');
    await page1.fill('#macro-p-input', '180');
    await page1.dispatchEvent('#macro-kcal-input', 'input');
    await page1.waitForSelector('#macro-scale-changes');
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes('/api/workspace/state') && r.status() === 200),
      page1.click('#btn-macro-target-save')
    ]);
    await page1.waitForSelector('#macro-target-dialog:not([open])');
    assert.equal(await page1.locator('#menu-day-summary .display-num').textContent(), kcalBefore, 'target-only save must not mutate concrete meal kcal');

    // Now apply explicit scaling and verify day kcal changes + undo restores exact kcal
    await page1.click('#btn-open-macro-target');
    await page1.waitForSelector('#macro-target-dialog[open]');
    await page1.waitForSelector('#macro-scale-changes');
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes('/api/workspace/menu-plans/bun_cuon/scale') && r.request().method() === 'POST' && r.status() === 200),
      page1.click('#btn-macro-target-scale')
    ]);
    await page1.waitForSelector('#macro-target-dialog:not([open])');
    await page1.waitForSelector('#btn-menu-undo-scale');
    const kcalScaled = await page1.locator('#menu-day-summary .display-num').textContent();
    assert.notEqual(kcalScaled, kcalBefore);

    // Reload and confirm concrete scaled quantities persisted, then undo
    await page1.reload({ waitUntil: 'networkidle' });
    await page1.waitForSelector('#btn-menu-undo-scale');
    assert.equal(await page1.locator('#menu-day-summary .display-num').textContent(), kcalScaled);
    await Promise.all([
      page1.waitForResponse((r) => r.url().includes('/api/workspace/menu-plans/bun_cuon/scale/undo') && r.request().method() === 'POST' && r.status() === 200),
      page1.click('#btn-menu-undo-scale')
    ]);
    await page1.waitForSelector('#btn-menu-undo-scale', { state: 'detached' });
    assert.equal(await page1.locator('#menu-day-summary .display-num').textContent(), kcalBefore);
    console.log('[e2e] PASS: Menu Plan/Meal/Entry CRUD & ADR-0002 explicit scaling + undo');

    // 4. Second fresh browser context loads the exact same Personal Workspace
    const ctx2 = await browser.newContext({ viewport: { width: 412, height: 915 } });
    const page2 = await ctx2.newPage();
    page2.setDefaultTimeout(10000);
    await page2.goto(baseUrl, { waitUntil: 'networkidle' });
    await page2.waitForSelector('[data-workspace-banner="guest"]');
    await page2.click('#btn-banner-signin');
    await page2.waitForSelector('#auth-dialog[open]');
    await page2.fill('#auth-email-input', 'smoke@example.com');
    await page2.fill('#auth-password-input', 'StrongPass123!');
    await Promise.all([
      page2.waitForResponse((r) => r.url().includes('/api/auth/login') && r.status() === 200),
      page2.click('#btn-auth-submit')
    ]);
    await page2.waitForSelector('#auth-dialog:not([open])');
    await page2.waitForSelector('[data-select-menu="bun_cuon"].is-active');
    assert.equal(await page2.locator(`[data-toggle-key="${itemCheckKey}"]`).getAttribute('aria-pressed'), 'true');
    await ctx2.close();
    console.log('[e2e] PASS: second-device sync');

    // 5. Offline PWA cache loading + read-only write guard
    await page1.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
    });
    await new Promise((r) => setTimeout(r, 800));
    await ctx1.setOffline(true);
    await page1.reload({ waitUntil: 'domcontentloaded' });
    await page1.waitForSelector('[data-workspace-banner="offline"]');
    await page1.click('[data-nav="shop"]');
    await page1.waitForSelector('[data-select-menu="bun_cuon"].is-active');
    assert.equal(await page1.locator(`[data-toggle-key="${itemCheckKey}"]`).getAttribute('aria-pressed'), 'true');

    // Attempt mutation while offline -> blocked cleanly, state unchanged, toast visible
    await page1.locator(`[data-toggle-key="${itemCheckKey}"]`).click();
    assert.equal(await page1.locator(`[data-toggle-key="${itemCheckKey}"]`).getAttribute('aria-pressed'), 'true');
    const toastText = await page1.locator('#toast').textContent();
    assert.match(toastText || '', /ngoại tuyến/i);
    console.log('[e2e] PASS: offline PWA cached render & read-only guard');

    await ctx1.close();
    console.log('[e2e] ALL SMOKE CHECKS PASSED.');
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (wranglerProc) {
      wranglerProc.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 400));
      if (!wranglerProc.killed) wranglerProc.kill('SIGKILL');
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('[e2e] FAILED:', err);
  process.exit(1);
});
