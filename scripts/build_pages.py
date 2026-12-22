#!/usr/bin/env python3
"""Build a self-contained root-ready static PWA bundle in public/ for Cloudflare Pages.

Uses only the Python 3 standard library so it runs in CI/Cloudflare Pages with zero pip installs.
"""
import hashlib
import json
import os
import re
import shutil
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, "src")
ASSETS_DIR = os.path.join(ROOT, "assets")
OUT_DIR = os.path.join(ROOT, "public")

ICON_FILES = [
    "apple-touch-icon-180.png",
    "favicon-32.png",
    "icon-192.png",
    "icon-512.png",
    "icon-maskable-512.png",
]

HASH_FILES = (
    "index.html",
    "styles.css",
    "data.js",
    "domain.js",
    "app.js",
    "manifest.webmanifest",
    "sw.js",
)

HEADERS_CONTENT = """/
  Cache-Control: no-cache, must-revalidate
/index.html
  Cache-Control: no-cache, must-revalidate
/sw.js
  Cache-Control: no-cache, no-store, must-revalidate
/version.json
  Cache-Control: no-cache, no-store, must-revalidate
/manifest.webmanifest
  Cache-Control: no-cache, must-revalidate
/styles.css
  Cache-Control: no-cache, must-revalidate
/app.js
  Cache-Control: no-cache, must-revalidate
/domain.js
  Cache-Control: no-cache, must-revalidate
/data.js
  Cache-Control: no-cache, must-revalidate
/api/*
  Cache-Control: no-store
/assets/og-share.jpg
  Cache-Control: public, max-age=3600
/assets/*
  Cache-Control: public, max-age=604800
"""


def compute_build_id():
    h = hashlib.sha256()
    for name in sorted(HASH_FILES):
        h.update(name.encode("utf-8"))
        h.update(b"\0")
        with open(os.path.join(SRC_DIR, name), "rb") as f:
            h.update(f.read())
        h.update(b"\0")
    return h.hexdigest()[:10]

ASSET_REF_RE = re.compile(r"\./assets/[A-Za-z0-9_./-]+")


def write_text(path, content):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(content)


def read_text(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def main():
    if os.path.isdir(OUT_DIR):
        shutil.rmtree(OUT_DIR)
    os.makedirs(OUT_DIR, exist_ok=True)

    build_id = compute_build_id()

    # 1. Copy CSS, domain layer & app logic unchanged
    for name in ("styles.css", "domain.js", "app.js"):
        shutil.copy2(os.path.join(SRC_DIR, name), os.path.join(OUT_DIR, name))

    # 2. Copy HTML, data.js, and sw.js with ../assets/ rewritten and build_id stamped
    data_raw = read_text(os.path.join(SRC_DIR, "data.js")).replace("../assets/", "./assets/")
    write_text(os.path.join(OUT_DIR, "data.js"), data_raw)

    html_raw = read_text(os.path.join(SRC_DIR, "index.html")).replace("../assets/", "./assets/")
    html_raw = html_raw.replace(
        '<meta name="app-build" content="dev" />',
        f'<meta name="app-build" content="{build_id}" />',
    )
    html_raw = html_raw.replace('href="./styles.css"', f'href="./styles.css?v={build_id}"')
    html_raw = html_raw.replace('src="./data.js"', f'src="./data.js?v={build_id}"')
    html_raw = html_raw.replace('src="./domain.js"', f'src="./domain.js?v={build_id}"')
    html_raw = html_raw.replace('src="./app.js"', f'src="./app.js?v={build_id}"')
    write_text(os.path.join(OUT_DIR, "index.html"), html_raw)

    sw_raw = read_text(os.path.join(SRC_DIR, "sw.js")).replace("../assets/", "./assets/")
    sw_raw = sw_raw.replace(
        "const CACHE_VERSION = 'meal-pwa-dev';",
        f"const CACHE_VERSION = 'meal-pwa-{build_id}';",
    )
    sw_raw = sw_raw.replace("'./styles.css'", f"'./styles.css?v={build_id}'")
    sw_raw = sw_raw.replace("'./data.js'", f"'./data.js?v={build_id}'")
    sw_raw = sw_raw.replace("'./domain.js'", f"'./domain.js?v={build_id}'")
    sw_raw = sw_raw.replace("'./app.js'", f"'./app.js?v={build_id}'")
    write_text(os.path.join(OUT_DIR, "sw.js"), sw_raw)

    write_text(
        os.path.join(OUT_DIR, "version.json"),
        json.dumps({"version": build_id}, ensure_ascii=False) + "\n",
    )

    # 3. Transform manifest.webmanifest to root scope and ./assets/
    manifest = json.loads(read_text(os.path.join(SRC_DIR, "manifest.webmanifest")))
    manifest["id"] = "./"
    manifest["start_url"] = "./"
    manifest["scope"] = "./"
    for icon in manifest.get("icons", []):
        if isinstance(icon.get("src"), str):
            icon["src"] = icon["src"].replace("../assets/", "./assets/")
    for shortcut in manifest.get("shortcuts", []):
        if isinstance(shortcut.get("url"), str):
            shortcut["url"] = shortcut["url"].replace("./index.html#", "./#")
        for icon in shortcut.get("icons", []):
            if isinstance(icon.get("src"), str):
                icon["src"] = icon["src"].replace("../assets/", "./assets/")
    write_text(
        os.path.join(OUT_DIR, "manifest.webmanifest"),
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
    )

    # 4. Copy production assets only (icons PNG + OG share JPG + meal WebP + item WebP)
    out_icons = os.path.join(OUT_DIR, "assets", "icons")
    os.makedirs(out_icons, exist_ok=True)
    for fn in ICON_FILES:
        shutil.copy2(os.path.join(ASSETS_DIR, "icons", fn), os.path.join(out_icons, fn))

    og_src = os.path.join(ASSETS_DIR, "og-share.jpg")
    if os.path.isfile(og_src):
        shutil.copy2(og_src, os.path.join(OUT_DIR, "assets", "og-share.jpg"))

    out_images = os.path.join(OUT_DIR, "assets", "images")
    os.makedirs(out_images, exist_ok=True)
    src_images = os.path.join(ASSETS_DIR, "images")
    for fn in sorted(os.listdir(src_images)):
        if fn.lower().endswith(".webp"):
            shutil.copy2(os.path.join(src_images, fn), os.path.join(out_images, fn))

    out_items = os.path.join(out_images, "items")
    os.makedirs(out_items, exist_ok=True)
    src_items = os.path.join(src_images, "items")
    for fn in sorted(os.listdir(src_items)):
        if fn.lower().endswith(".webp"):
            shutil.copy2(os.path.join(src_items, fn), os.path.join(out_items, fn))

    # 5. Cloudflare Pages caching headers
    write_text(os.path.join(OUT_DIR, "_headers"), HEADERS_CONTENT)

    # 6. Self-verify all ./assets/... references exist inside public/
    missing = set()
    for name in ("index.html", "data.js", "manifest.webmanifest", "sw.js"):
        txt = read_text(os.path.join(OUT_DIR, name))
        for ref in ASSET_REF_RE.findall(txt):
            target = os.path.normpath(os.path.join(OUT_DIR, ref))
            if not os.path.isfile(target):
                missing.add(f"{name} -> {ref}")

    if missing:
        print("[FAIL] Thiếu asset trong public/:")
        for m in sorted(missing):
            print(f"  - {m}")
        sys.exit(1)

    total_files = 0
    total_bytes = 0
    for dirpath, _, filenames in os.walk(OUT_DIR):
        for fn in filenames:
            total_files += 1
            total_bytes += os.path.getsize(os.path.join(dirpath, fn))

    print(
        f"Built {OUT_DIR} [build {build_id}] ({total_files} files, {total_bytes / 1024:.1f} KB) — 0 missing assets."
    )


if __name__ == "__main__":
    main()
