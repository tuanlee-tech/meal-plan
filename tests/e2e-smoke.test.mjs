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
