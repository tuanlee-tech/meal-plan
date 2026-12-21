# Triết lý thiết kế thực đơn & Tài liệu bàn giao cho AI Agent (v7)

Tài liệu này tổng hợp toàn bộ **triết lý dinh dưỡng kiểu Việt Nam, kho 36 thực phẩm đã đo chuẩn, kiến trúc động cơ tồn kho 2 đợt/theo ngày, tính năng sửa số lượng thực mua & sửa giá kho** cùng quy trình kiểm toán/build của ứng dụng PWA **Dinh dưỡng 7 Ngày (v7)**. AI Agent cần đọc file này cùng `data/constraints.json` và `data/prices_vn.json` trước khi chỉnh sửa thực đơn hoặc mã nguồn.

---

## 1. Hồ sơ mục tiêu & Triết lý thực đơn Việt Nam (v7)
- **Mục tiêu dinh dưỡng (1.0× chuẩn):**
  - Năng lượng: **~1.750 ± 40 kcal/ngày** (hiện tại TB 7 ngày: **1.761,0 kcal**).
  - Macro: **144,8g P** (`140–155g`) | **170,2g C** | **59,1g F** (`55–65g`).
- **Thay đổi cốt lõi từ v6 → v7 (Khắc phục menu cũ khô, khó ăn, khó tiêu):**
  1. **Kho 36 thực phẩm đã đo (`FOOD_DATABASE` trong `src/data.js`):** Dùng toàn bộ 34 thực phẩm người dùng đã tự đo macro + giữ lại **Cá basa phi lê VietGAP** & **Sữa chua không đường Vinamilk** (`60 kcal | P 3.7g | C 4.8g | F 3g` — khớp chuẩn năng lượng 61 kcal). Mọi món trong `MEAL_PLAN` đều tính tự động qua hàm `foodEntry(foodId, qty, label)` từ `FOOD_DATABASE` để bảo đảm **1 nguồn sự thật duy nhất (zero drift)**.
  2. **Bỏ hoàn toàn Sữa đậu nành (`0 ml`) & Giảm tối đa Đậu hũ (`1 hộp 280g/tuần`):** Hạn chế tối đa đậu nành để tránh khó tiêu/đầy bụng; chỉ giữ 1 hộp đậu hũ ta Vị Nguyên chia 2 món canh đặc thù (*Canh tôm thẻ đậu hũ cà chua* Tối T5 & *Canh cá basa đậu hũ cải thìa* Tối T6).
  3. **Nấu kiểu Việt Nam đậm đà, dễ nuốt, khớp lịch ăn thực tế:**
     - **Sáng (ở nhà — nhẹ bụng, mềm nóng):** Bún tươi canh tôm cà chua hành lá + trứng chần (T2), Bún thịt thăn bằm cải thảo + trứng chần (T4), Bún ức gà xé cải thảo + trứng chần (CN), Trứng ốp la/luộc lòng đào/chiên cà chua + khoai hấp + sữa chua/ổi (T3, T5, T6, T7).
     - **Trưa T2–T6 (mang cơm hộp công ty — mọng sốt, hâm vi sóng không khô):** Ức gà xào dầu hào súp lơ (T2, T6), Cá saba sốt cà chua + Canh cá basa cải thìa (T3), Má đùi gà rim dầu hào dầu mè (T4), Sườn cốt lết áp chảo rim tiêu dầu hào (T5) ăn cùng cơm trắng ST25.
     - **Phụ T2–T6 (công ty, trước 15h):** Sữa tươi Vinamilk Socola bịch 220ml + 10g bột cacao nguyên chất (`209,8 kcal | P 8,6g | C 26,2g | F 7,8g`).
     - **Tối & Cuối tuần (ở nhà — đổi gió kiểu Việt):** Bánh tráng cuốn mè đen ức gà áp chảo/sườn cốt lết nướng chấm mắm chua ngọt (Tối T3, Trưa CN), Thịt thăn lợn luộc cuốn rau sống (Tối T4), Bò xào đậu que & canh cải thảo (Tối T2), Bún bò xào Nam Bộ (Trưa T7), Canh tôm đậu hũ cà chua & khoai tây nướng chấm mayonnaise dịu ngọt (Tối T5).
  4. **Giới hạn an toàn:** Ức gà giữ đúng `125g/bữa` (`≤ 150g/bữa`), không dùng yến mạch hay sữa đậu nành, giữ đủ **250g cá saba Na Uy/tuần** (Omega-3 EPA+DHA).

---

## 2. Ngân sách tuần & Phân bổ 2 đợt theo nguyên pack siêu thị
- **Tổng ngân sách dự tính (25 món đi chợ tuần, Zero-Waste tồn cuối tuần = 0):** **`918.600đ / tuần`** (~`131.229đ / ngày`)
  - **Kingfoodmart (8 món):** `388.600đ` (ức gà 500g, má đùi 500g, thăn lợn 400g, sườn cốt lết 300g, cá saba 250g, cá basa 300g, cải thìa 300g, xà lách 300g).
  - **Siêu thị (16 món):** `410.000đ` (đùi bò 2×200g, trứng 2 vỉ 20 quả, 1 hộp đậu hũ 280g, bún tươi Ba Khánh 2×300g, khoai lang 500g, khoai tây 500g, súp lơ 500g, cải thảo 500g, đậu que 2×250g, dưa leo 500g, cà chua 500g, rau củ 3 loại 300g, ổi 2×500g, hành lá 100g, 5 bịch sữa socola 220ml, 1 lốc sữa chua không đường 4 hộp).
  - **Chợ (1 món):** `120.000đ` (tôm thẻ tươi 600g cả vỏ ~ 420g thịt, chia 3 túi × 200g).
- **Chế độ 2 đợt khớp nguyên pack (`T2–T4` và `T5–CN`):**
  - **Đợt 1 (T2–T4):** `614.400đ` (**21 món** — mua nguyên container siêu thị, không còn chia lẻ 1/2 khay).
  - **Đợt 2 (T5–CN):** `304.200đ` (**11 món mua thêm**, **14 món tự chuyển sang mục "Đã có sẵn từ Đợt 1 — 0đ"** sau khi đã tick mua Đợt 1).
  - **Đồ khô & gia vị dự trữ** (nằm trong `FOOD_DATABASE` + mục **Kho & Giá**, không cộng vào giỏ tuần): Hạt bí xanh, bột cacao, gạo ST25, bánh tráng cuốn mè đen Phương Nguyên, dầu oliu Olivolà, dầu mè Meizan, dầu hào Maggi, nước tương Nhị Ca, tương ớt Nam Dương, xốt mayonnaise dịu ngọt, nước mắm chua ngọt.

---

## 3. Kiến trúc kỹ thuật v7 (Task 1 & Task 2)

### A. Động cơ tồn kho FIFO thống nhất (`computePeriodsInventory` trong `src/app.js`)
- Dùng chung 1 thuật toán pack siêu thị cho cả hai chế độ:
  - **2 đợt (`trip1`, `trip2`):** `TRIP_PERIODS = [Đợt 1 (T2–T4), Đợt 2 (T5–CN)]`, key `trip1_<id>` / `trip2_<id>`.
  - **Theo ngày (`T2..CN`):** `DAY_PERIODS` (7 ngày), key `day_<dayId>_<id>`.
- **Quy tắc trừ tồn kho:** Chỉ trừ phần dư sang đợt/ngày sau khi người dùng đã **tick "Đã bỏ giỏ"** ở đợt/ngày trước (hoặc nhập số lượng thực mua `> 0`). Nếu chưa tick Đợt 1, món ở Đợt 2 vẫn hiện nhắc mua kèm chú thích `"Chưa tick ở Đợt 1 — tick để tự trừ tồn"`; khi tick Đợt 1 xong, món đã đủ lập tức chuyển xuống mục **"Đã có sẵn từ Đợt 1 (0đ)"**.

### B. Chỉnh sửa số lượng thực tế đã mua (`#edit-qty-dialog` & `state.purchasedOverrides`)
- Mỗi thẻ món trong tab **Đi chợ** (ở cả 3 chế độ `Cả tuần`, `2 đợt`, `Theo ngày`) đều có nút **bút chì Edit** (`.shop-edit-btn`) và nút **"Sửa số lượng"** trong chi tiết món (`#item-dialog`).
- Cho phép nhập số lượng thực tế theo đơn vị chuẩn (`g`, `ml`, `quả`, `bịch`, `hộp`) với 4 nút nhanh (`-1 pack`, `+1 pack`, `Quy định`, `0`), tự tính tiền tỷ lệ theo đơn giá Kho + ô tuỳ chọn nhập **Số tiền thực trả (VNĐ)**.
- Khi lưu `qty > 0`: tự đánh dấu `checkedShop[checkKey] = true` và tự tính lại tồn kho/phần cần mua bù cho các ngày hoặc đợt kế tiếp (ví dụ: Đợt 1 cần 250g ức gà, thực tế chỉ mua được khay 350g → tồn 100g chuyển sang Đợt 2 → Đợt 2 tự báo đã trừ 100g tồn và nhắc mua bù).

### C. Kho thực phẩm & Chỉnh sửa giá (`#catalog-dialog` & `state.catalogOverrides`)
- Nút **"Kho & Giá"** đặt ngay góc trên Hero card của tab **Đi chợ** (giữ nguyên thanh điều hướng 4 tab gọn nhẹ).
- Hiển thị toàn bộ **36 thực phẩm đã đo** từ `FOOD_DATABASE` (lọc nhóm + tìm kiếm + badge Kcal/P/C/F chuẩn).
- Bấm bút chì trên từng thực phẩm để chỉnh **Giá pack (VNĐ)**, **Định lượng pack**, **Quy cách hiển thị**, **Nơi mua** → lưu `state.catalogOverrides`, cập nhật ngay toàn bộ ngân sách ở `Cả tuần`, `2 đợt`, `Theo ngày` và **được giữ nguyên khi bấm "Tuần mới"** (chỉ xoá khi bấm *"Khôi phục"* ngay trong Kho & Giá).

### D. Lưu trữ & PWA
- `STORAGE_KEY`: `'meal_plan_vn_v7'` (tự migrate `darkMode`, `activeTab`, `activeDay` từ `v6`, làm mới `checkedShop` theo thực đơn v7).
- Service Worker `src/sw.js`: `CACHE_VERSION = 'meal-pwa-v13'` (`NetworkFirst` cho HTML/CSS/JS/manifest, `CacheFirst` cho ảnh WebP/PNG).
- Lưu ý ảnh: Các nguyên liệu mới (sườn cốt lết, bún tươi, cải thảo, dưa leo, xà lách, rau củ 3 loại) hiện đang dùng tạm WebP tương đương trong `assets/images/items/`; nếu có ảnh thật, chỉ cần chạy `python3 scripts/prepare_assets.py` và cập nhật đường dẫn trong `ITEM_IMAGES`.

---

## 4. Quy trình kiểm toán & build bắt buộc sau mỗi lần sửa
Chạy tuần tự 3 lệnh sau từ thư mục gốc repo (tất cả phải exit code `0`):
```bash
python3 scripts/verify_macros.py      # Kiểm toán 36 món Kho, Macro 7 ngày, 0ml sữa đậu nành, đậu hũ <= 280g, 2 đợt & Theo ngày zero-waste, JS syntax
python3 scripts/build_single_file.py  # Xuất bản offline 1 file: dist/meal_plan_mobile.html
python3 scripts/build_pages.py        # Xuất bản Cloudflare Pages static bundle: public/
```
