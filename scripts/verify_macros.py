#!/usr/bin/env python3
"""Verify v7 Vietnamese 7-day meal plan macros, 36-item FOOD_DATABASE, real-pack 2-trip & daily inventory, and PWA assets."""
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
  '\nmodule.exports = { TARGETS, FOOD_DATABASE, MEAL_IMAGES, ITEM_IMAGES, PANTRY_ITEMS, SHOPPING_ITEMS, MEAL_PLAN, PREP_STEPS, PROFILES, LIFESTYLE_HABITS, NUTRITION_ARTICLES };';
const mod = { exports: {} };
new Function('module', 'exports', code)(mod, mod.exports);
console.log(JSON.stringify(mod.exports));
"""
    proc = subprocess.run([node, "-e", script, DATA_JS_PATH], capture_output=True, text=True, encoding="utf-8")
    if proc.returncode != 0:
        print(f"[ERROR] Parse dữ liệu src/data.js thất bại:\n{proc.stderr}")
        sys.exit(1)
    return json.loads(proc.stdout)


def simulate_periods(shop_items, periods):
    """Simulate planned real-pack FIFO inventory across arbitrary period buckets (2 trips or 7 days)."""
    bucket_costs = {p["id"]: 0 for p in periods}
    bucket_items = {p["id"]: 0 for p in periods}
    instock_items = {p["id"]: 0 for p in periods}
    errors = []

    for it in shop_items:
        usage = it.get("dayUsage", {})
        stock = 0
        total_cost = 0
        for p in periods:
            need = sum(usage.get(d, 0) for d in p["days"])
            if not need:
                continue
            from_stock = min(stock, need)
            shortfall = need - from_stock
            if shortfall > 0:
                packs = (shortfall + it["packSize"] - 1) // it["packSize"]
                stock = stock - from_stock + packs * it["packSize"] - shortfall
                cost = packs * it["packPrice"]
                total_cost += cost
                bucket_costs[p["id"]] += cost
                bucket_items[p["id"]] += 1
            else:
                stock -= from_stock
                instock_items[p["id"]] += 1
        if total_cost != it["week"]["price"]:
            errors.append(f"Tổng tiền pack lệch tuần ở {it['id']} ({it['name']}): {total_cost} != {it['week']['price']}")
        if stock != 0:
            errors.append(f"Tồn kho cuối tuần chưa về 0 ở {it['id']} ({it['name']}): dư {stock}{it['packUnit']}")

    return bucket_costs, bucket_items, instock_items, errors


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
    food_db = data["FOOD_DATABASE"]
    meal_plan = data["MEAL_PLAN"]
    shop_items = data["SHOPPING_ITEMS"]
    meal_images = data["MEAL_IMAGES"]
    item_images = data["ITEM_IMAGES"]
    pantry_items = data["PANTRY_ITEMS"]

    if len(food_db) < 36:
        errors.append(f"FOOD_DATABASE cần >= 36 thực phẩm đã đo, hiện có {len(food_db)}")
    food_ids = {f["id"] for f in food_db}
    for it in shop_items:
        if it.get("foodId") not in food_ids:
            errors.append(f"SHOPPING_ITEMS '{it['id']}' thiếu hoặc sai foodId '{it.get('foodId')}'")

    # 3. Macro 7-day audit
    print("\n=== KIỂM TOÁN MACRO 7 NGÀY (TỪ KHO 36 THỰC PHẨM ĐÃ ĐO) ===")
    sum_k = sum_p = sum_c = sum_f = 0.0
    total_rows = 0
    forbidden = ["yến mạch", "sữa đậu nành", "fami"]
    chicken_max = constraints["portion_and_cooking_rules"]["chicken_breast_max_per_meal_g"]
    tofu_total_g = 0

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
                if it.get("foodId") == "uc_ga" and it.get("qty", 0) > chicken_max:
                    errors.append(f"Ức gà vượt ngưỡng {chicken_max}g tại {day['id']} {meal['type']}: {it['qty']}g")
                if it.get("foodId") == "dau_hu":
                    tofu_total_g += it.get("qty", 0)
        sum_k += dk
        sum_p += dp
        sum_c += dc
        sum_f += df
        print(f"  {day['id']}: {dk:6.1f} kcal | P={dp:5.1f}g | C={dc:5.1f}g | F={df:4.1f}g")

    n = len(meal_plan)
    avg_k, avg_p, avg_c, avg_f = sum_k / n, sum_p / n, sum_c / n, sum_f / n
    print(f"  TB : {avg_k:6.1f} kcal | P={avg_p:5.1f}g | C={avg_c:5.1f}g | F={avg_f:4.1f}g ({total_rows} dòng thực phẩm)")

    if abs(avg_k - targets["kcal"]) > 40:
        errors.append(f"TB Kcal lệch >40: {avg_k:.1f} vs {targets['kcal']}")
    if not (140 <= avg_p <= 155):
        errors.append(f"TB Protein ngoài khoảng 140–155g: {avg_p:.1f}g")
    if not (55 <= avg_f <= 65):
        errors.append(f"TB Fat ngoài khoảng 55–65g: {avg_f:.1f}g")
    if tofu_total_g > 280:
        errors.append(f"Tổng đậu hũ tuần vượt 1 hộp (280g): {tofu_total_g}g")

    # 4. Reconcile SHOPPING_ITEMS prices vs prices_vn.json
    app_store_totals = {}
    for it in shop_items:
        app_store_totals[it["store"]] = app_store_totals.get(it["store"], 0) + it["week"]["price"]
        if not it.get("img"):
            errors.append(f"Thiếu trường img cho mặt hàng {it['id']} ({it['name']})")

    app_total = sum(app_store_totals.values())
    if app_total != json_total:
        errors.append(f"Tổng tiền app lệch prices_vn.json: app={app_total} vs json={json_total}")
    for st_key in set(app_store_totals) | set(json_store_totals):
        if app_store_totals.get(st_key, 0) != json_store_totals.get(st_key, 0):
            errors.append(f"Tổng tiền cửa hàng '{st_key}' lệch: app={app_store_totals.get(st_key,0)} vs json={json_store_totals.get(st_key,0)}")

    # 5. Reconcile SHOPPING_ITEMS.days vs MEAL_PLAN by foodId
    day_order = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]
    for it in shop_items:
        fid = it.get("foodId")
        actual_days = [
            day["id"] for day in meal_plan
            if any(food.get("foodId") == fid for meal in day["meals"] for food in meal["items"])
        ]
        if actual_days != it["days"]:
            errors.append(f"Lệch ngày dùng {it['id']} ({it['name']}): SHOP={it['days']} vs PLAN={actual_days}")
        usage = it.get("dayUsage", {})
        if sorted(usage.keys(), key=day_order.index) != it["days"]:
            errors.append(f"dayUsage keys lệch days ở {it['id']}: {list(usage.keys())} vs {it['days']}")

    # 6. Simulate real-pack 2-trip container math AND 7-day container math
    trip_periods = [
        {"id": "trip1", "days": ["T2", "T3", "T4"]},
        {"id": "trip2", "days": ["T5", "T6", "T7", "CN"]},
    ]
    trip_costs, trip_counts, trip_instock, trip_errs = simulate_periods(shop_items, trip_periods)
    errors.extend([f"[2 đợt] {e}" for e in trip_errs])

    day_periods = [{"id": d, "days": [d]} for d in day_order]
    day_costs, _, _, day_errs = simulate_periods(shop_items, day_periods)
    errors.extend([f"[Theo ngày] {e}" for e in day_errs])

    print(f"\n=== ĐỐI CHIẾU GIỎ HÀNG & TỒN KHO PACK (src/data.js) ===")
    print(f"  Tuần: {app_total:,}đ ({len(shop_items)} món)")
    print(f"  2 đợt (pack nguyên): Đợt 1 = {trip_costs['trip1']:,}đ ({trip_counts['trip1']} món) | Đợt 2 = {trip_costs['trip2']:,}đ ({trip_counts['trip2']} món mua thêm, {trip_instock['trip2']} món sẵn từ Đợt 1)")
    print("  Theo ngày (pack): " + " | ".join(f"{d}: {day_costs[d]:,}đ" for d in day_order))

    if sum(trip_costs.values()) != app_total:
        errors.append(f"Tổng tiền 2 đợt lệch tuần: {sum(trip_costs.values())} != {app_total}")
    if sum(day_costs.values()) != app_total:
        errors.append(f"Tổng tiền theo ngày lệch tuần: {sum(day_costs.values())} != {app_total}")

    # 7. Verify NUTRITION_ARTICLES and public copy hygiene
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

    # 8. Verify JS syntax via Node --check
    node = shutil.which("node")
    if node:
        for js_fp in [DATA_JS_PATH, os.path.join(SRC_DIR, "app.js"), os.path.join(SRC_DIR, "sw.js")]:
            chk = subprocess.run([node, "--check", js_fp], capture_output=True, text=True)
            if chk.returncode != 0:
                errors.append(f"Lỗi cú pháp JS tại {os.path.relpath(js_fp, ROOT)}: {chk.stderr.strip()}")

    # 9. Verify meal images, shopping item images, pantry images, PWA icons & files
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
        f"\n[OK] Tất cả kiểm tra ĐẠT: 0 lỗi | {len(food_db)} thực phẩm trong Kho | "
        f"{len(shop_items)} món đi chợ | Đậu hũ {tofu_total_g}g/tuần | 0ml sữa đậu nành | "
        f"{len(articles)} bài tạp chí | 5 PWA icons."
    )


if __name__ == "__main__":
    main()
