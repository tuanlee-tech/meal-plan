# Tài liệu bàn giao cho AI Agent — Dinh dưỡng 7 Ngày (v8.5)

Tài liệu này tóm tắt kiến trúc **v8.5 (61 thực phẩm KFM/BHX + cân lẻ chợ tự do + 47/47 ảnh món ăn riêng `640×400` WebP + Pointer Events chuột/cảm ứng + 4 menu Thuần Việt)**.

## 1. Mục tiêu hồ sơ & Ràng buộc (cả 4 bộ đều đạt)
- **Năng lượng TB 7 ngày:** `1.750 ± 40 kcal/ngày` · **Macro:** `140–155g P` | `~165g C` | `55–65g F`.
- **Hàng chợ (`store === 'market'`):** Tính cân lẻ tự do theo đúng lượng cần (ví dụ `tom_the` tính `20.000đ/100g cả vỏ`), không ép bội số pack siêu thị. Hàng `kfm` / `supermarket` giữ nguyên zero-waste theo bội số nguyên của pack.
- **Tương tác chuột & cảm ứng (Pointer Events):** Toàn bộ thao tác vuốt dòng đi chợ, chuyển ngày thực đơn, kéo ngang thanh lọc/bảng và kéo đóng bottom sheet đều hỗ trợ cả chuột (`pointerType: 'mouse'`) lẫn cảm ứng.
- **Ảnh nguyên liệu & món ăn:** `31` ảnh nguyên liệu WebP + `47/47` ảnh món ăn riêng `640×400` WebP (crop `1.20×` bỏ watermark ngôi sao).

## 2. 4 Bộ Thực Đơn (`MENU_PRESETS` trong `src/data.js`)
1. **`com_nha` — `Chuẩn Vị` (`Chuẩn Vị Quen Thuộc`):** `1.742,7 kcal | 140,7g P | 166,9g C | 59,6g F` · `23 món` · `843.400đ`.
2. **`bun_cuon` — `Thanh Mát` (`Thanh Mát Bún Cuốn`):** `1.746,5 kcal | 140,4g P | 166,4g C | 58,9g F` · `21 món` · `1.022.400đ`.
3. **`com_bo` — `Đậm Đà` (`Đậm Đà Cơm Chảo`):** `1.782,2 kcal | 149,4g P | 168,0g C | 58,2g F` · `19 món` · `1.134.300đ`.
4. **`udon_nuong` — `Bếp Nhanh` (`Bếp Nhanh Nồi Chiên`):** `1.769,3 kcal | 147,7g P | 169,4g C | 57,1g F` · `19 món` · `1.097.700đ`.

- Service Worker `src/sw.js`: `CACHE_VERSION = 'meal-pwa-v23'`, `MAX_ASSET_ENTRIES = 160`.

## 3. Quy trình kiểm toán & build bắt buộc
```bash
python scripts/verify_macros.py      # 61 thực phẩm, purity check, macro 4 bộ, market loose-weight & zero-waste supermarket packs
python scripts/build_single_file.py  # dist/meal_plan_mobile.html
python scripts/build_pages.py        # public/ cho Cloudflare Pages
```
