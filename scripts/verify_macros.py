#!/usr/bin/env python3
"""Verify v8.3 multi-menu PWA: FOOD_DATABASE, 4 themed MENU_PRESETS, recipe purity, zero-waste 2-trip & daily FIFO, assets, and JS syntax."""
import json
import os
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
  '\nmodule.exports = { SYSTEM_TEMPLATE, NUTRITION_GUIDE, TARGETS, FOOD_DATABASE, MEAL_IMAGES, ITEM_IMAGES, PANTRY_ITEMS, MENU_PRESETS, NUTRITION_ARTICLES };';
const mod = { exports: {} };
new Function('module', 'exports', code)(mod, mod.exports);
console.log(JSON.stringify(mod.exports));
"""
    proc = subprocess.run([node, "-e", script, DATA_JS_PATH], capture_output=True, text=True, encoding="utf-8")
    if proc.returncode != 0:
        print(f"[ERROR] Parse dữ liệu src/data.js thất bại:\n{proc.stderr}")
        sys.exit(1)
    return json.loads(proc.stdout)


def simulate_periods(shop_items, periods, preset_id):
    bucket_costs = {p["id"]: 0 for p in periods}
    bucket_items = {p["id"]: 0 for p in periods}
    instock_items = {p["id"]: 0 for p in periods}
    errors = []

    for it in shop_items:
        usage = it.get("dayUsage", {})
        stock = 0
        total_cost = 0
        is_market = it.get("store") == "market"
        for p in periods:
            need = sum(usage.get(d, 0) for d in p["days"])
            if not need:
                continue
            from_stock = min(stock, need)
            shortfall = need - from_stock
            if shortfall > 0:
                if is_market:
                    buy_qty = shortfall
                    cost = round((buy_qty / it["packSize"]) * it["packPrice"])
                else:
                    packs = (shortfall + it["packSize"] - 1) // it["packSize"]
                    buy_qty = packs * it["packSize"]
                    cost = packs * it["packPrice"]
                stock = stock - from_stock + buy_qty - shortfall
                total_cost += cost
                bucket_costs[p["id"]] += cost
                bucket_items[p["id"]] += 1
            else:
                stock -= from_stock
                instock_items[p["id"]] += 1
        if is_market:
            expected_week = round((sum(usage.values()) / it["packSize"]) * it["packPrice"])
            if abs(total_cost - expected_week) > 1:
                errors.append(f"[{preset_id}] Tổng tiền chợ lệch ở {it['id']} ({it['name']}): {total_cost} != {expected_week}")
        elif total_cost != it["week"]["price"]:
            errors.append(f"[{preset_id}] Tổng tiền pack lệch tuần ở {it['id']} ({it['name']}): {total_cost} != {it['week']['price']}")
        if stock != 0:
            errors.append(f"[{preset_id}] Tồn kho cuối tuần chưa về 0 ở {it['id']} ({it['name']}): dư {stock}{it['packUnit']}")

    return bucket_costs, bucket_items, instock_items, errors


def main():
    errors = []
    # Validate JSON config files parse cleanly
    json.load(open(CONSTRAINTS_PATH, encoding="utf-8"))
    json.load(open(PRICES_PATH, encoding="utf-8"))

    data = extract_data_via_node()
    if not data:
        print("[ERROR] Cần Node.js để kiểm toán src/data.js.")
        sys.exit(1)

    food_db = data["FOOD_DATABASE"]
    presets = data["MENU_PRESETS"]
    meal_images = data["MEAL_IMAGES"]
    item_images = data["ITEM_IMAGES"]
    pantry_items = data["PANTRY_ITEMS"]
    articles = data.get("NUTRITION_ARTICLES", [])

    if len(food_db) < 60:
        errors.append(f"FOOD_DATABASE cần >= 60 thực phẩm (v8.2), hiện có {len(food_db)}")
    if len(presets) < 4:
        errors.append(f"MENU_PRESETS cần >= 4 bộ thực đơn, hiện có {len(presets)}")

    food_ids = {f["id"] for f in food_db}
    forbidden = ["sữa đậu nành", "fami", "yến mạch"]
    day_order = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]
    trip_periods = [
        {"id": "trip1", "days": ["T2", "T3", "T4"]},
        {"id": "trip2", "days": ["T5", "T6", "T7", "CN"]},
    ]
    day_periods = [{"id": d, "days": [d]} for d in day_order]

    print(f"=== KIỂM TOÁN v8.5 — KHO {len(food_db)} THỰC PHẨM & {len(presets)} BỘ THỰC ĐƠN ===")

    for preset in presets:
        pid = preset["id"]
        meal_plan = preset["mealPlan"]
        shop_items = preset["shoppingItems"]

        if [d["id"] for d in meal_plan] != day_order:
            errors.append(f"[{pid}] mealPlan không đủ thứ tự T2..CN")

        sum_k = sum_p = sum_c = sum_f = 0.0
        total_rows = 0
        for day in meal_plan:
            for meal in day["meals"]:
                if meal.get("imgKey") not in meal_images:
                    errors.append(f"[{pid}] imgKey không tồn tại trong MEAL_IMAGES: '{meal.get('imgKey')}' tại {day['id']} {meal['type']} ({meal['title']})")
                meal_fids = {it.get("foodId") for it in meal["items"]}
                # Recipe-purity checks (v8.3)
                if "hat_bi" in meal_fids and ("sua_chua" not in meal_fids or meal["type"] != "Sáng"):
                    errors.append(f"[{pid}] Purity: hat_bi không đi kèm sua_chua ở bữa Sáng tại {day['id']} {meal['type']} ({meal['title']})")
                if "sua_chua" in meal_fids:
                    if meal["type"] != "Sáng":
                        errors.append(f"[{pid}] Purity: sua_chua ngoài bữa Sáng tại {day['id']} {meal['type']} ({meal['title']})")
                    bad_pairs = meal_fids & {"banh_trang", "com_st25", "tuong_ot", "nuoc_tuong", "ca_chua", "bun_tuoi"}
                    if bad_pairs:
                        errors.append(f"[{pid}] Purity: sua_chua ghép lệch {sorted(bad_pairs)} tại {day['id']} {meal['type']} ({meal['title']})")
                for it in meal["items"]:
                    total_rows += 1
                    if it.get("foodId") not in food_ids:
                        errors.append(f"[{pid}] foodId không tồn tại: {it.get('foodId')}")
                    if it.get("foodId") == "com_st25" and it.get("qty", 0) < 80:
                        errors.append(f"[{pid}] Purity: lượng cơm quá nhỏ ({it.get('qty')}g) tại {day['id']} {meal['type']} ({meal['title']})")
                    sum_k += it["kcal"]
                    sum_p += it["p"]
                    sum_c += it["c"]
                    sum_f += it["f"]
                    name_l = it["name"].lower()
                    for kw in forbidden:
                        if kw in name_l:
                            errors.append(f"[{pid}] Món bị loại bỏ '{kw}' tại {day['id']} {meal['type']}: {it['name']}")

        avg_k, avg_p, avg_c, avg_f = sum_k / 7, sum_p / 7, sum_c / 7, sum_f / 7
        if abs(avg_k - 1750) > 40:
            errors.append(f"[{pid}] TB Kcal lệch >40 so với 1750: {avg_k:.1f}")
        if not (140 <= avg_p <= 155):
            errors.append(f"[{pid}] TB Protein ngoài khoảng 140–155g: {avg_p:.1f}g")
        if not (55 <= avg_f <= 65):
            errors.append(f"[{pid}] TB Fat ngoài khoảng 55–65g: {avg_f:.1f}g")

        if not preset.get("heroImg") or not os.path.isfile(os.path.normpath(os.path.join(SRC_DIR, preset["heroImg"]))):
            errors.append(f"[{pid}] Thiếu ảnh heroImg: {preset.get('heroImg')}")

        # Verify shopping items integrity & dayUsage reconciliation
        for it in shop_items:
            fid = it.get("foodId")
            if fid not in food_ids:
                errors.append(f"[{pid}] shoppingItem thiếu foodId: {fid}")
            if not it.get("img") or not os.path.isfile(os.path.normpath(os.path.join(SRC_DIR, it["img"]))):
                errors.append(f"[{pid}] Thiếu ảnh shoppingItem '{fid}': {it.get('img')}")
            actual_days = [
                day["id"] for day in meal_plan
                if any(food.get("foodId") == fid for meal in day["meals"] for food in meal["items"])
            ]
            if actual_days != it["days"]:
                errors.append(f"[{pid}] Lệch ngày dùng {it['id']} ({fid}): SHOP={it['days']} vs PLAN={actual_days}")
            usage = it.get("dayUsage", {})
            if sorted(usage.keys(), key=day_order.index) != it["days"]:
                errors.append(f"[{pid}] dayUsage keys lệch days ở {it['id']}")

        week_total = sum(it["week"]["price"] for it in shop_items)
        trip_costs, trip_counts, trip_instock, trip_errs = simulate_periods(shop_items, trip_periods, pid)
        errors.extend([f"[2 đợt] {e}" for e in trip_errs])
        day_costs, _, _, day_errs = simulate_periods(shop_items, day_periods, pid)
        errors.extend([f"[Theo ngày] {e}" for e in day_errs])

        if sum(trip_costs.values()) != week_total:
            errors.append(f"[{pid}] Tổng tiền 2 đợt lệch tuần: {sum(trip_costs.values())} != {week_total}")
        if sum(day_costs.values()) != week_total:
            errors.append(f"[{pid}] Tổng tiền theo ngày lệch tuần: {sum(day_costs.values())} != {week_total}")

        print(
            f"  [{pid:10s}] {avg_k:6.1f} kcal | P={avg_p:5.1f}g C={avg_c:5.1f}g F={avg_f:4.1f}g | "
            f"{len(shop_items):2d} món | {week_total:>9,}đ (Đ1 {trip_costs['trip1']:,}đ / Đ2 {trip_costs['trip2']:,}đ)"
        )

    # Check all FOOD_DATABASE images exist
    for f in food_db:
        if not f.get("img") or not os.path.isfile(os.path.normpath(os.path.join(SRC_DIR, f["img"]))):
            errors.append(f"Thiếu ảnh FOOD_DATABASE '{f['id']}': {f.get('img')}")

    # Check articles & images
    if len(articles) < 6:
        errors.append(f"NUTRITION_ARTICLES cần >= 6 bài viết, hiện có {len(articles)}")
    for art in articles:
        if not art.get("img") or not os.path.isfile(os.path.normpath(os.path.join(SRC_DIR, art["img"]))):
            errors.append(f"Thiếu ảnh bài viết '{art.get('id')}': {art.get('img')}")

    template = data.get("SYSTEM_TEMPLATE")
    if not template or not isinstance(template.get("version"), str) or not template["version"]:
        errors.append("SYSTEM_TEMPLATE thiếu hoặc chưa có trường version hợp lệ")
    else:
        for req_key in ("stores", "shoppingTrips", "kitchenTimerPresets", "foodItems", "menuPlans"):
            if not template.get(req_key):
                errors.append(f"SYSTEM_TEMPLATE thiếu dữ liệu '{req_key}'")

    valid_roles = {"protein", "carb", "fat", "dairy", "fixed"}
    for f in food_db:
        if f.get("macroRole") not in valid_roles:
            errors.append(f"Food Item '{f['id']}' thiếu hoặc sai macroRole: {f.get('macroRole')}")

    # Copy hygiene
    leaked_terms = ["hồ sơ gốc", "gốc repo", "theo bill", "đơn giá bill", "đối diện nhà", "khỏi đi aeon"]
    for fp in [HTML_PATH, os.path.join(SRC_DIR, "domain.js"), os.path.join(SRC_DIR, "app.js"), DATA_JS_PATH]:
        content_l = open(fp, encoding="utf-8").read().lower()
        for term in leaked_terms:
            if term in content_l:
                errors.append(f"Còn từ ngữ nội bộ '{term}' trong {os.path.relpath(fp, ROOT)}")

    # JS syntax check
    node = shutil.which("node")
    if node:
        for js_fp in [DATA_JS_PATH, os.path.join(SRC_DIR, "domain.js"), os.path.join(SRC_DIR, "app.js"), os.path.join(SRC_DIR, "sw.js")]:
            chk = subprocess.run([node, "--check", js_fp], capture_output=True, text=True)
            if chk.returncode != 0:
                errors.append(f"Lỗi cú pháp JS tại {os.path.relpath(js_fp, ROOT)}: {chk.stderr.strip()}")

    # Check meal/item/pantry images & PWA icons
    for key, rel in {**meal_images, **item_images}.items():
        if not os.path.isfile(os.path.normpath(os.path.join(SRC_DIR, rel))):
            errors.append(f"Thiếu ảnh '{key}': {rel}")
    for p in pantry_items:
        if not p.get("img") or not os.path.isfile(os.path.normpath(os.path.join(SRC_DIR, p["img"]))):
            errors.append(f"Thiếu ảnh đồ khô '{p['name']}': {p.get('img')}")

    required_pwa = [
        os.path.join(SRC_DIR, "manifest.webmanifest"),
        os.path.join(SRC_DIR, "sw.js"),
        os.path.join(SRC_DIR, "styles.css"),
        os.path.join(SRC_DIR, "domain.js"),
        os.path.join(SRC_DIR, "app.js"),
        os.path.join(ROOT, "assets", "icons", "apple-touch-icon-180.png"),
        os.path.join(ROOT, "assets", "icons", "icon-192.png"),
        os.path.join(ROOT, "assets", "icons", "icon-512.png"),
        os.path.join(ROOT, "assets", "icons", "icon-maskable-512.png"),
        os.path.join(ROOT, "assets", "icons", "favicon-32.png"),
        os.path.join(ROOT, "assets", "og-share.jpg"),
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
        f"\n[OK] Tất cả kiểm tra v8 ĐẠT: 0 lỗi | {len(food_db)} thực phẩm trong Kho | "
        f"{len(presets)} bộ thực đơn zero-waste | {len(articles)} bài tạp chí | 5 PWA icons."
    )


if __name__ == "__main__":
    main()
