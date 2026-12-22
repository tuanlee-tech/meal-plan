#!/usr/bin/env python3
"""Bundle src/{index.html,styles.css,data.js,domain.js,app.js} + assets/{images,icons} -> dist/meal_plan_mobile.html."""
import base64
import json
import os
import re
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, "src")
OUT_PATH = os.path.join(ROOT, "dist", "meal_plan_mobile.html")

MIME_MAP = {
    ".webp": "image/webp",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
}


def to_data_uri(rel_path):
    abs_path = os.path.normpath(os.path.join(SRC_DIR, rel_path))
    if not os.path.isfile(abs_path):
        raise FileNotFoundError(f"Missing asset during build: {rel_path} -> {abs_path}")
    ext = os.path.splitext(abs_path)[1].lower()
    mime = MIME_MAP.get(ext, "application/octet-stream")
    b64 = base64.b64encode(open(abs_path, "rb").read()).decode("ascii")
    return f"data:{mime};base64,{b64}"


ASSET_RE = re.compile(r"""(["'])(\.\./assets/(?:images|icons)/[^"']+\.(?:webp|jpg|jpeg|png))(["'])""")


def inline_assets(text):
    cache = {}

    def repl(m):
        q1, rel, q2 = m.group(1), m.group(2), m.group(3)
        if rel not in cache:
            cache[rel] = to_data_uri(rel)
        return f"{q1}{cache[rel]}{q2}"

    return ASSET_RE.sub(repl, text)


def build_inline_manifest():
    manifest_path = os.path.join(SRC_DIR, "manifest.webmanifest")
    manifest = json.load(open(manifest_path, encoding="utf-8"))
    icon_192 = to_data_uri("../assets/icons/icon-192.png")
    manifest["icons"] = [
        {"src": icon_192, "sizes": "192x192", "type": "image/png", "purpose": "any maskable"}
    ]
    manifest.pop("shortcuts", None)
    raw = json.dumps(manifest, ensure_ascii=False).encode("utf-8")
    return "data:application/manifest+json;base64," + base64.b64encode(raw).decode("ascii")


def main():
    html = open(os.path.join(SRC_DIR, "index.html"), encoding="utf-8").read()
    css = open(os.path.join(SRC_DIR, "styles.css"), encoding="utf-8").read()
    data_js = open(os.path.join(SRC_DIR, "data.js"), encoding="utf-8").read()
    domain_js = open(os.path.join(SRC_DIR, "domain.js"), encoding="utf-8").read()
    app_js = open(os.path.join(SRC_DIR, "app.js"), encoding="utf-8").read()

    # Inline stylesheet
    html = html.replace('<link rel="stylesheet" href="./styles.css" />', f"<style>\n{css}\n</style>")

    # Inline manifest as data URI so single-file HTML keeps PWA metadata
    html = html.replace("./manifest.webmanifest", build_inline_manifest())

    # Inline deferred scripts in exact order before </body>
    script_marker = '  <script defer src="./data.js"></script>\n  <script defer src="./domain.js"></script>\n  <script defer src="./app.js"></script>'
    if script_marker not in html:
        raise RuntimeError("Could not locate deferred script tags in src/index.html")
    combined_js = f"{data_js}\n{domain_js}\n{app_js}"
    html = html.replace(script_marker, f"  <script>\n{combined_js}\n  </script>")

    # Inline all WebP/PNG/JPG assets referenced across HTML + JS
    built = inline_assets(html)

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    open(OUT_PATH, "w", encoding="utf-8").write(built)
    print(f"Built {OUT_PATH} ({os.path.getsize(OUT_PATH) / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
