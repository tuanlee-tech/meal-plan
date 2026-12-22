#!/usr/bin/env node
/**
 * Generate assets/og-share.jpg (1200x630 JPEG, <300 KB) for Open Graph / Twitter Card previews.
 * Uses locally installed Playwright Chromium via CDP with zero external npm dependencies.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_PATH = path.join(ROOT, 'assets', 'og-share.jpg');

function findChrome() {
  const base = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (!fs.existsSync(base)) return null;
  for (const dir of fs.readdirSync(base)) {
    if (!dir.startsWith('chromium-')) continue;
    const candidate = path.join(base, dir, 'chrome-linux64', 'chrome');
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function toDataUri(relPath, mime) {
  const full = path.join(ROOT, relPath);
  const b64 = fs.readFileSync(full).toString('base64');
  return `data:${mime};base64,${b64}`;
}

function buildHtml() {
  const icon = toDataUri('assets/icons/icon-512.png', 'image/png');
  const m1 = toDataUri('assets/images/meal_15_com_ga_cai_thia.webp', 'image/webp');
  const m2 = toDataUri('assets/images/meal_28_goi_cuon_ca_nuong.webp', 'image/webp');
  const m3 = toDataUri('assets/images/meal_35_banh_da_bo_kim_chi.webp', 'image/webp');
  const m4 = toDataUri('assets/images/meal_43_udon_tom_rau_cu.webp', 'image/webp');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&family=Space+Grotesk:wght@600;700&display=swap" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1200px;
      height: 630px;
      overflow: hidden;
      background: #0b0e12;
      color: #f8fafc;
      font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, 'Noto Sans', 'DejaVu Sans', sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .canvas {
      position: relative;
      width: 1200px;
      height: 630px;
      padding: 48px;
      display: grid;
      grid-template-columns: 540px 1fr;
      gap: 44px;
      align-items: center;
      background:
        radial-gradient(680px 460px at 14% 18%, rgba(18, 183, 106, 0.22), transparent 68%),
        radial-gradient(520px 380px at 88% 82%, rgba(18, 183, 106, 0.14), transparent 70%),
        linear-gradient(145deg, #0c1015 0%, #090b0f 100%);
    }
    .frame {
      position: absolute;
      inset: 16px;
      border-radius: 28px;
      border: 1px solid rgba(255, 255, 255, 0.07);
      pointer-events: none;
    }
    .left {
      position: relative;
      z-index: 2;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      height: 100%;
      padding: 12px 0;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .brand-icon {
      width: 56px;
      height: 56px;
      border-radius: 16px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
    }
    .brand-meta {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .brand-name {
      font-size: 15px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #f8fafc;
    }
    .brand-domain {
      display: inline-flex;
      align-items: center;
      align-self: flex-start;
      padding: 3px 10px;
      border-radius: 999px;
      background: rgba(52, 211, 153, 0.12);
      border: 1px solid rgba(52, 211, 153, 0.28);
      font-family: 'Space Grotesk', 'Be Vietnam Pro', sans-serif;
      font-size: 13px;
      font-weight: 600;
      color: #6ee7b7;
    }
    .copy {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    h1 {
      font-size: 52px;
      font-weight: 800;
      line-height: 1.12;
      letter-spacing: -0.03em;
    }
    h1 .line-main { display: block; color: #f8fafc; }
    h1 .line-accent { display: block; color: #34d399; }
    .desc {
      font-size: 20px;
      font-weight: 400;
      line-height: 1.48;
      color: #cbd5e1;
      max-width: 500px;
    }
    .pills {
      display: flex;
      flex-wrap: nowrap;
      gap: 10px;
    }
    .pill {
      padding: 10px 16px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.12);
      font-size: 15px;
      font-weight: 600;
      color: #e2e8f0;
      white-space: nowrap;
    }
    .pill--accent {
      background: rgba(18, 183, 106, 0.16);
      border-color: rgba(52, 211, 153, 0.34);
      color: #6ee7b7;
    }
    .right {
      position: relative;
      z-index: 2;
      display: grid;
      grid-template-columns: 1fr 1fr;
      grid-template-rows: 1fr 1fr;
      gap: 16px;
      height: 100%;
    }
    .tile {
      position: relative;
      border-radius: 22px;
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: #141922;
      box-shadow: 0 18px 36px rgba(0, 0, 0, 0.42);
    }
    .tile img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .tile-scrim {
      position: absolute;
      inset: 0;
      background: linear-gradient(
        to bottom,
        rgba(9, 11, 15, 0) 45%,
        rgba(9, 11, 15, 0.78) 100%
      );
    }
    .tile-label {
      position: absolute;
      left: 14px;
      bottom: 14px;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(11, 14, 18, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.16);
      backdrop-filter: blur(8px);
      font-size: 14px;
      font-weight: 700;
      color: #f8fafc;
      letter-spacing: -0.01em;
    }
  </style>
</head>
<body>
  <div class="canvas">
    <div class="frame"></div>
    <section class="left">
      <div class="brand">
        <img class="brand-icon" src="${icon}" alt="Dinh dưỡng 7 Ngày" />
        <div class="brand-meta">
          <span class="brand-name">Dinh dưỡng 7 Ngày</span>
          <span class="brand-domain">meal-plan-3up.pages.dev</span>
        </div>
      </div>

      <div class="copy">
        <h1>
          <span class="line-main">Đi chợ gọn nhẹ.</span>
          <span class="line-accent">Thực đơn 7 ngày.</span>
        </h1>
        <p class="desc">4 bộ thực đơn thuần Việt cân bằng dinh dưỡng, đi chợ theo đợt và hướng dẫn sơ chế nhanh.</p>
      </div>

      <div class="pills">
        <span class="pill pill--accent">4 Bộ thực đơn</span>
        <span class="pill">7 Ngày · 3 bữa</span>
        <span class="pill">Đi chợ · Sơ chế</span>
      </div>
    </section>

    <section class="right">
      <div class="tile">
        <img src="${m1}" alt="Chuẩn Vị" />
        <div class="tile-scrim"></div>
        <span class="tile-label">Chuẩn Vị</span>
      </div>
      <div class="tile">
        <img src="${m2}" alt="Thanh Mát" />
        <div class="tile-scrim"></div>
        <span class="tile-label">Thanh Mát</span>
      </div>
      <div class="tile">
        <img src="${m3}" alt="Đậm Đà" />
        <div class="tile-scrim"></div>
        <span class="tile-label">Đậm Đà</span>
      </div>
      <div class="tile">
        <img src="${m4}" alt="Bếp Nhanh" />
        <div class="tile-scrim"></div>
        <span class="tile-label">Bếp Nhanh</span>
      </div>
    </section>
  </div>
</body>
</html>`;
}

async function main() {
  const chrome = findChrome();
  if (!chrome) throw new Error('Playwright Chromium not found in ~/.cache/ms-playwright');

  const tmpHtml = path.join(os.tmpdir(), `og-share-${Date.now()}.html`);
  fs.writeFileSync(tmpHtml, buildHtml(), 'utf8');

  const proc = spawn(chrome, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=0',
    'about:blank'
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const onData = (c) => {
      buf += c.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) resolve(m[1]);
    };
    proc.stderr.on('data', onData);
    proc.stdout.on('data', onData);
    proc.on('exit', (code) => reject(new Error(`Chrome exited early: ${code}\n${buf}`)));
  });

  const debugPort = new URL(wsUrl).port;
  const targets = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then(r => r.json());
  const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let seq = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });

  try {
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1200,
      height: 630,
      deviceScaleFactor: 1,
      mobile: false
    });
    await send('Page.navigate', { url: `file://${tmpHtml}` });

    // Wait briefly for web fonts (or fallback cleanly offline) and image decode
    await send('Runtime.evaluate', {
      awaitPromise: true,
      expression: `(async () => {
        await Promise.race([
          document.fonts ? document.fonts.ready : Promise.resolve(),
          new Promise(r => setTimeout(r, 2500))
        ]);
        await Promise.all(Array.from(document.images).map(img =>
          img.complete ? Promise.resolve() : new Promise(r => { img.onload = img.onerror = r; })
        ));
      })()`
    });

    const shot = await send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 90,
      clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 }
    });

    fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
    fs.writeFileSync(OUT_PATH, Buffer.from(shot.data, 'base64'));
    const kb = fs.statSync(OUT_PATH).size / 1024;
    console.log(`Generated ${OUT_PATH} (1200x630, ${kb.toFixed(1)} KB)`);
  } finally {
    ws.close();
    proc.kill();
    try { fs.unlinkSync(tmpHtml); } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
