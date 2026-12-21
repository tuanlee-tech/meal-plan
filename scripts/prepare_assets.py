#!/usr/bin/env python3
"""Prepare optimized mobile assets.

- Food product photos  -> assets/images/items/<name>.webp (square 200px, cover-cropped)
- Meal dish photos     -> assets/images/<name>.webp      (640x400, 16:10)
- App icon source      -> assets/icons/*.png             (iOS + Android + favicon)

Usage:
  python scripts/prepare_assets.py [--foods "D:\\PC-DATA\\Downloads\\foods"] [--meals "D:\\PC-DATA\\Downloads\\meals"] [--icon path/to/icon.jpg]
Requires Pillow (python -m pip install --user Pillow).
"""
import argparse
import os
import re
import sys

from PIL import Image, ImageOps

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG_DIR = os.path.join(ROOT, "assets", "images")
ITEMS_DIR = os.path.join(IMG_DIR, "items")
ICON_DIR = os.path.join(ROOT, "assets", "icons")
EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def cover(img, w, h, zoom=1.0):
    img = ImageOps.exif_transpose(img).convert("RGB")
    if zoom > 1.0:
        iw, ih = img.size
        target_ratio = w / h
        if iw / ih > target_ratio:
            bw, bh = ih * target_ratio, ih
        else:
            bw, bh = iw, iw / target_ratio
        cw, ch = bw / zoom, bh / zoom
        left = (iw - cw) / 2.0
        top = (ih - ch) / 2.0
        img = img.crop((round(left), round(top), round(left + cw), round(top + ch)))
        return img.resize((w, h), Image.LANCZOS)
    return ImageOps.fit(img, (w, h), method=Image.LANCZOS, centering=(0.5, 0.5))


def save_webp(img, path, quality):
    img.save(path, "WEBP", quality=quality, method=6)
    return os.path.getsize(path)


def prepare_foods(src_dir):
    if not src_dir or not os.path.isdir(src_dir):
        print(f"[skip] Không tìm thấy thư mục ảnh thực phẩm: {src_dir}")
        return
    os.makedirs(ITEMS_DIR, exist_ok=True)
    total = 0
    for fn in sorted(os.listdir(src_dir)):
        stem, ext = os.path.splitext(fn)
        if ext.lower() not in EXTS:
            continue
        with Image.open(os.path.join(src_dir, fn)) as im:
            out = cover(im, 200, 200)
        size = save_webp(out, os.path.join(ITEMS_DIR, f"{stem}.webp"), 72)
        total += size
        print(f"  item  {stem:32s} {size / 1024:5.1f} KB")
    print(f"  => Tổng ảnh thực phẩm: {total / 1024:.1f} KB")


def normalize_meal_stem(stem):
    """Strip accidental '.webp_<8hex>' suffixes produced by batch generators."""
    return re.sub(r"(?:\.webp)?(?:_[0-9a-f]{6,12})?$", "", stem, flags=re.IGNORECASE)


def prepare_meals(src_dir=None):
    total = 0
    seen = set()
    if src_dir and os.path.isdir(src_dir):
        for fn in sorted(os.listdir(src_dir)):
            stem, ext = os.path.splitext(fn)
            if ext.lower() not in EXTS:
                continue
            out_stem = normalize_meal_stem(stem)
            if out_stem in seen:
                raise ValueError(f"Trùng tên file sau chuẩn hóa: {fn} -> {out_stem}.webp")
            seen.add(out_stem)
            with Image.open(os.path.join(src_dir, fn)) as im:
                out = cover(im, 640, 400, zoom=1.20)
            size = save_webp(out, os.path.join(IMG_DIR, f"{out_stem}.webp"), 68)
            total += size
            print(f"  meal  {out_stem:38s} {size / 1024:5.1f} KB")
    for fn in sorted(os.listdir(IMG_DIR)):
        stem, ext = os.path.splitext(fn)
        if ext.lower() not in {".jpg", ".jpeg", ".png"}:
            continue
        with Image.open(os.path.join(IMG_DIR, fn)) as im:
            out = cover(im, 640, 400)
        size = save_webp(out, os.path.join(IMG_DIR, f"{stem}.webp"), 68)
        total += size
        print(f"  meal  {stem:38s} {size / 1024:5.1f} KB")
    print(f"  => Tổng ảnh món ăn: {total / 1024:.1f} KB")


def prepare_icons(icon_src):
    if not icon_src or not os.path.isfile(icon_src):
        print(f"[skip] Không tìm thấy icon nguồn: {icon_src}")
        return
    os.makedirs(ICON_DIR, exist_ok=True)
    with Image.open(icon_src) as im:
        base = ImageOps.exif_transpose(im).convert("RGB")
        side = min(base.size)
        base = ImageOps.fit(base, (side, side), method=Image.LANCZOS)
        base = base.resize((1024, 1024), Image.LANCZOS)
    base.save(os.path.join(ICON_DIR, "icon-source-1024.png"), optimize=True)
    targets = {
        "apple-touch-icon-180.png": 180,   # iOS home screen (opaque, iOS rounds corners)
        "icon-192.png": 192,               # Android / manifest "any"
        "icon-512.png": 512,               # Android splash / manifest "any"
        "icon-maskable-512.png": 512,      # Android adaptive (full-bleed bg, motif in safe zone)
        "favicon-32.png": 32,
    }
    for name, px in targets.items():
        out = base.resize((px, px), Image.LANCZOS)
        path = os.path.join(ICON_DIR, name)
        out.save(path, optimize=True)
        print(f"  icon  {name:28s} {px:4d}px  {os.path.getsize(path) / 1024:5.1f} KB")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--foods", default=r"D:\PC-DATA\Downloads\foods")
    ap.add_argument("--meals", default=r"D:\PC-DATA\Downloads\meals")
    ap.add_argument("--icon", default=os.path.join(ICON_DIR, "icon-source.jpg"))
    args = ap.parse_args()
    print("== Ảnh thực phẩm (giỏ đi chợ) ==")
    prepare_foods(args.foods)
    print("== Ảnh món ăn (thực đơn) ==")
    prepare_meals(args.meals)
    print("== Icon ứng dụng (iOS + Android) ==")
    prepare_icons(args.icon)


if __name__ == "__main__":
    main()
