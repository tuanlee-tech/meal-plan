#!/usr/bin/env python3
"""Verify 7-day meal plan macros, grocery budget, Zero-Waste pack deductions, and PWA/image assets."""
import json
import os
import re
import shutil
import subprocess
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, "src")
DATA_JS_PATH = os.path.join(SRC_DIR, "data.js")
HTML_PATH = os.path.join(SRC_DIR, "index.html")
CONSTRAINTS_PATH = os.path.join(ROOT, "data", "constraints.json")
PRICES_PATH = os.path.join(ROOT, "data", "prices_vn.json")


def extract_data_via_node():
    node = shutil.which("node")
    if not node:
        return None
    script = r"""
const fs = require('fs');
const srcPath = process.argv[1];
const code = fs.readFileSync(srcPath, 'utf8') +
  '\nmodule.exports = { TARGETS, MEAL_IMAGES, ITEM_IMAGES, PANTRY_ITEMS, SHOPPING_ITEMS, MEAL_PLAN, PREP_STEPS, PROFILES, LIFESTYLE_HABITS, NUTRITION_ARTICLES };';
const mod = { exports: {} };
new Function('module', 'exports', code)(mod, mod.exports);
console.log(JSON.stringify(mod.exports));
"""
    proc = subprocess.run([node, "-e", script, DATA_JS_PATH], capture_output=True, text=True, encoding="utf-8")
    if proc.returncode != 0:
        print(f"[ERROR] Parse dữ liệu src/data.js thất bại:\n{proc.stderr}")
        sys.exit(1)
    return json.loads(proc.stdout)


def main():
    errors = []
    constraints = json.load(open(CONSTRAINTS_PATH, encoding="utf-8"))
    prices = json.load(open(PRICES_PATH, encoding="utf-8"))

    # 1. Verify prices_vn.json internal integrity
    json_store_totals = {}
    for k, st in prices["stores"].items():
        item_sum = sum(i["price_vnd"] for i in st["items"])
        json_store_totals[k] = item_sum
        if item_sum != st["subtotal_vnd"]:
            errors.append(f"prices_vn.json subtotal lệch ở {k}: sum={item_sum} vs subtotal={st['subtotal_vnd']}")
    json_total = sum(json_store_totals.values())
    if json_total != prices["weekly_estimated_total_vnd"]:
        errors.append(f"prices_vn.json total lệch: sum={json_total} vs header={prices['weekly_estimated_total_vnd']}")

    print(f"Chi phí theo data/prices_vn.json: {json_total:,}đ / tuần (~{json_total // 7:,}đ / ngày)")
    for k, st in prices["stores"].items():
        print(f"  - {st['name']}: {st['subtotal_vnd']:,}đ ({len(st['items'])} món)")

    # 2. Extract evaluated JS structures from src/data.js
    data = extract_data_via_node()
    if not data:
        print("[WARN] Không tìm thấy Node.js — chỉ kiểm tra cơ bản prices_vn.json.")
        sys.exit(1 if errors else 0)

    targets = data["TARGETS"]
    meal_plan = data["MEAL_PLAN"]
    shop_items = data["SHOPPING_ITEMS"]
    meal_images = data["MEAL_IMAGES"]
    item_images = data["ITEM_IMAGES"]
    pantry_items = data["PANTRY_ITEMS"]

    # 3. Macro 7-day audit
    print("\n=== KIỂM TOÁN MACRO 7 NGÀY ===")
    sum_k = sum_p = sum_c = sum_f = 0.0
    total_rows = 0
    forbidden = ["yến mạch", "dưa leo"]
    chicken_max = constraints["portion_and_cooking_rules"]["chicken_breast_max_per_meal_g"]

    for day in meal_plan:
        dk = dp = dc = df = 0.0
        for meal in day["meals"]:
            for it in meal["items"]:
                total_rows += 1
                dk += it["kcal"]
                dp += it["p"]
                dc += it["c"]
                df += it["f"]
                name_l = it["name"].lower()
                for kw in forbidden:
                    if kw in name_l:
                        errors.append(f"Món bị loại bỏ '{kw}' xuất hiện tại {day['id']} {meal['type']}: {it['name']}")
                if "ức gà" in name_l:
                    m = re.search(r"(\d+)\s*g", name_l)
                    if m and int(m.group(1)) > chicken_max:
                        errors.append(f"Ức gà vượt ngưỡng {chicken_max}g tại {day['id']} {meal['type']}: {it['name']}")
        sum_k += dk
        sum_p += dp
        sum_c += dc
        sum_f += df
        print(f"  {day['id']}: {dk:6.0f} kcal | P={dp:5.1f}g | C={dc:5.1f}g | F={df:4.1f}g")

    n = len(meal_plan)
    avg_k, avg_p, avg_c, avg_f = sum_k / n, sum_p / n, sum_c / n, sum_f / n
    print(f"  TB : {avg_k:6.1f} kcal | P={avg_p:5.1f}g | C={avg_c:5.1f}g | F={avg_f:4.1f}g ({total_rows} dòng thực phẩm)")

    if abs(avg_k - targets["kcal"]) > 40:
        errors.append(f"TB Kcal lệch >40: {avg_k:.1f} vs {targets['kcal']}")
    if not (140 <= avg_p <= 155):
        errors.append(f"TB Protein ngoài khoảng 140–155g: {avg_p:.1f}g")
    if not (55 <= avg_f <= 65):
        errors.append(f"TB Fat ngoài khoảng 55–65g: {avg_f:.1f}g")

    # 4. Reconcile SHOPPING_ITEMS prices & trip splits vs prices_vn.json
    app_store_totals = {}
    trip1_total = 0
    trip2_total = 0
    for it in shop_items:
        app_store_totals[it["store"]] = app_store_totals.get(it["store"], 0) + it["week"]["price"]
        t1 = it["trip1"]["price"] if it["trip1"] else 0
        t2 = it["trip2"]["price"] if it["trip2"] else 0
        trip1_total += t1
        trip2_total += t2
        if t1 + t2 != it["week"]["price"]:
            errors.append(f"Trip1+Trip2 lệch tuần ở {it['id']} ({it['name']}): {t1}+{t2} != {it['week']['price']}")
        if not it.get("img"):
            errors.append(f"Thiếu trường img cho mặt hàng {it['id']} ({it['name']})")

    app_total = sum(app_store_totals.values())
    print(f"\n=== ĐỐI CHIẾU GIỎ HÀNG src/data.js ===")
    print(f"  Tuần: {app_total:,}đ | Đợt 1: {trip1_total:,}đ | Đợt 2: {trip2_total:,}đ")
    if app_total != json_total:
        errors.append(f"Tổng tiền app lệch prices_vn.json: app={app_total} vs json={json_total}")
    for st_key in set(app_store_totals) | set(json_store_totals):
        if app_store_totals.get(st_key, 0) != json_store_totals.get(st_key, 0):
            errors.append(f"Tổng tiền cửa hàng '{st_key}' lệch: app={app_store_totals.get(st_key,0)} vs json={json_store_totals.get(st_key,0)}")

    # 5. Reconcile SHOPPING_ITEMS.days vs MEAL_PLAN & real-pack inventory deduction
    day_patterns = {
        "p1": r"ức gà", "p2": r"má đùi", "p3": r"thăn chuột", "p9": r"cá saba", "p4": r"cá basa",
        "p5": r"đùi bò", "p6": r"tôm thẻ", "p7": r"trứng gà", "p8": r"đậu hũ",
        "c1": r"sandwich", "c2": r"khoai lang", "c3": r"khoai tây bi",
        "v1": r"bông cải xanh", "v2": r"cải thìa", "v3": r"đậu cove", "v4": r"cà chua", "v5": r"ổi",
        "d1": r"hộp 1l", "d2": r"bịch sữa đậu nành", "d3": r"sữa socola", "d4": r"sữa chua",
    }
    for it in shop_items:
        pat = day_patterns.get(it["id"])
        if not pat:
            continue
        actual_days = [
            day["id"] for day in meal_plan
            if any(re.search(pat, food["name"], re.I) for meal in day["meals"] for food in meal["items"])
        ]
        if actual_days != it["days"]:
            errors.append(f"Lệch ngày dùng {it['id']} ({it['name']}): SHOP={it['days']} vs PLAN={actual_days}")

    day_order = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]
    daily_cashflow = {d: 0 for d in day_order}
    for it in shop_items:
        usage = it.get("dayUsage", {})
        if sorted(usage.keys(), key=day_order.index) != it["days"]:
            errors.append(f"dayUsage keys lệch days ở {it['id']}: {list(usage.keys())} vs {it['days']}")
        stock = 0
        total_cost = 0
        for d in day_order:
            need = usage.get(d, 0)
            if not need:
                continue
            from_stock = min(stock, need)
            shortfall = need - from_stock
            if shortfall > 0:
                packs = (shortfall + it["packSize"] - 1) // it["packSize"]
                stock = stock - from_stock + packs * it["packSize"] - shortfall
                cost = packs * it["packPrice"]
                total_cost += cost
                daily_cashflow[d] += cost
            else:
                stock -= from_stock
        if total_cost != it["week"]["price"]:
            errors.append(f"Tổng tiền pack theo ngày lệch tuần ở {it['id']}: {total_cost} != {it['week']['price']}")
        if stock != 0:
            errors.append(f"Tồn kho cuối tuần chưa về 0 ở {it['id']}: dư {stock}{it['packUnit']}")

    cf_total = sum(daily_cashflow.values())
    print("  Theo ngày (pack): " + " | ".join(f"{d}: {daily_cashflow[d]:,}đ" for d in day_order))
    if cf_total != app_total:
        errors.append(f"Tổng tiền mua pack T2->CN lệch tuần: {cf_total} != {app_total}")

    # 6. Verify NUTRITION_ARTICLES and public copy hygiene
    articles = data.get("NUTRITION_ARTICLES", [])
    if len(articles) < 6:
        errors.append(f"NUTRITION_ARTICLES cần >= 6 bài viết, hiện có {len(articles)}")
    for art in articles:
        if not art.get("img") or not os.path.isfile(os.path.normpath(os.path.join(SRC_DIR, art["img"]))):
            errors.append(f"Thiếu ảnh bài viết '{art.get('id')}': {art.get('img')}")

    leaked_terms = ["hồ sơ gốc", "gốc repo", "theo bill", "đơn giá bill", "đối diện nhà", "khỏi đi aeon"]
    for fp in [HTML_PATH, os.path.join(SRC_DIR, "app.js"), DATA_JS_PATH]:
        content_l = open(fp, encoding="utf-8").read().lower()
        for term in leaked_terms:
            if term in content_l:
                errors.append(f"Còn từ ngữ nội bộ '{term}' trong {os.path.relpath(fp, ROOT)}")

    # 7. Verify meal images, shopping item images, pantry images, PWA icons & files
    for key, rel in {**meal_images, **item_images}.items():
        abs_img = os.path.normpath(os.path.join(SRC_DIR, rel))
        if not os.path.isfile(abs_img):
            errors.append(f"Thiếu ảnh '{key}': {rel}")
    for p in pantry_items:
        if not p.get("img") or not os.path.isfile(os.path.normpath(os.path.join(SRC_DIR, p["img"]))):
            errors.append(f"Thiếu ảnh đồ khô '{p['name']}': {p.get('img')}")

    required_pwa = [
        os.path.join(SRC_DIR, "manifest.webmanifest"),
        os.path.join(SRC_DIR, "sw.js"),
        os.path.join(SRC_DIR, "styles.css"),
        os.path.join(SRC_DIR, "app.js"),
        os.path.join(ROOT, "assets", "icons", "apple-touch-icon-180.png"),
        os.path.join(ROOT, "assets", "icons", "icon-192.png"),
        os.path.join(ROOT, "assets", "icons", "icon-512.png"),
        os.path.join(ROOT, "assets", "icons", "icon-maskable-512.png"),
        os.path.join(ROOT, "assets", "icons", "favicon-32.png"),
    ]
    for fp in required_pwa:
        if not os.path.isfile(fp):
            errors.append(f"Thiếu file PWA/icon: {os.path.relpath(fp, ROOT)}")

    if errors:
        print("\n[FAIL] Phát hiện lỗi:")
        for e in errors:
            print(f"  - {e}")
        sys.exit(1)

    print(
        f"\n[OK] Tất cả kiểm tra ĐẠT: 0 lỗi | {len(meal_images)} ảnh món + {len(item_images)} ảnh đi chợ | "
        f"{len(articles)} bài tạp chí dinh dưỡng | 5 PWA icons | {len(data['PROFILES'])} hồ sơ | {len(data['LIFESTYLE_HABITS'])} thói quen."
    )


if __name__ == "__main__":
    main()
