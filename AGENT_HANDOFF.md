# Triết lý thiết kế thực đơn & Tài liệu bàn giao cho AI Agent (v5)

Tài liệu này tổng hợp toàn bộ **triết lý dinh dưỡng, ràng buộc thực tế, cấu trúc dữ liệu và quy chuẩn giao diện** của hệ sinh thái dinh dưỡng 7 ngày (bản mẫu gốc 1.750 kcal, mở rộng đa giới tính/lứa tuổi). AI Agent cần đọc file này cùng `data/constraints.json` và `ECOSYSTEM_GUIDE.md` trước khi chỉnh sửa thực đơn hoặc mã nguồn.

---

## 1. Chân dung gốc & Mở rộng Hệ sinh thái
- **Hồ sơ gốc:** Nam, 29 tuổi, làm việc văn phòng (ngồi nhiều), sống tại TP.HCM.
  - **Mục tiêu 1 — Giảm mỡ, tăng cơ (Body Recomposition):** ~1.750 kcal/ngày | ~145–150g P | ~150–165g C | ~60g F.
  - **Mục tiêu 2 — Sức khỏe tế bào, dưỡng nhan & giảm nguy cơ bệnh mạn tính/ung thư:** Khung bằng chứng WCRF/AICR + thực phẩm giàu chất chống oxy hóa, Omega-3 EPA/DHA, chất xơ prebiotic, hạn chế đường tự do & đồ nướng cháy khét.
  - **Mục tiêu 3 — Hỗ trợ sức khỏe sinh sản nam giới:** Giãn tĩnh mạch tinh trái 2.3mm, thể tích & độ di động tinh dịch chưa cao. Bổ sung tự nhiên **Omega-3 EPA+DHA, Kẽm, Selen, Lycopene, Vitamin C, Vitamin D & Flavanol** (lưu ý: dinh dưỡng là nền tảng hỗ trợ, không thay thế theo dõi Nam học).
- **Mở rộng đa đối tượng (Tab Cẩm nang & `ECOSYSTEM_GUIDE.md`):** Dùng chung một thực đơn nền giàu vi chất và nhân **hệ số khẩu phần** cho: Nam (1.0×), Nữ (0.82×), Vận động nhiều/Tăng cơ (1.26×), Trung niên/Cao tuổi 50+ (0.91×), Thanh thiếu niên đang lớn (1.11×) kèm lưu ý an toàn riêng.

---

## 2. Triết lý chọn thực phẩm v5 (Cân bằng Đạm – Omega-3 – Vi chất – Chi phí)

### A. Nhóm Đạm (TB ~145,9g Protein/ngày, 7 nguồn đạm xoay vòng)
- **Cá saba Na Uy Fillet Ocean Gift (250g = 79.900đ tại Kingfoodmart):** Rẻ hơn AEON OG Blue (85.000đ) và ngay đối diện nhà → không cần đi thêm siêu thị khác. Chia **2 bữa × 125g** (Trưa T3 & Tối T6), cung cấp **~5,7–6,5g EPA+DHA/tuần**, **~1.600 IU Vitamin D**, **~110 µg Selen** & **~22 µg B12**.
- **Cá basa phi lê VietGAP (300g = 40.000đ tại KFM):** Không thay thế saba mà đi **kèm thành canh cá basa cải thìa cà chua** (2 bữa × 150g) để kéo đủ đạm nạc giá rẻ mà không tăng béo bão hòa.
- **Ức gà không da Japfa (500g = 4 × 125g):** Giới hạn ≤ 150g/bữa để không ngán; ghép vào Tối T3 (cùng ngày với saba) để cân bằng Fat.
- **Phi lê má đùi không da Japfa (500g = 3 × 165g):** Mềm, mọng nước, ghép Trưa T4 (bỏ dầu ô liu), Trưa T5, Trưa CN.
- **Đùi bò nạc (300g = 2 × 150g) & Tôm thẻ tươi chợ (200g):** Nguồn **Kẽm, Sắt heme & Selen** dồi dào.
- **Thăn chuột heo Vĩnh Tân (400g = 2 × 200g):** Nạc mềm, giàu **Vitamin B1**.
- **Đậu hũ ta Vị Nguyên (5 hộp × 280g = 10 bữa × 140g) & Trứng gà (20 quả):** Giảm đậu hũ từ 6 → 5 hộp để đa dạng nguồn đạm; giữ 100% tiêu chí Zero-Waste.

### B. Nhóm Tinh bột & Hạt (Năng lượng bền bỉ, nuôi vi sinh ruột)
- **Tinh bột phức:** Khoai lang mật + khoai tây bi (để nguội tạo tinh bột kháng) + sandwich khoai tây gạo lứt Momiji + cơm có sẵn. Không ép ăn yến mạch nếu khó nuốt.
- **Hạt bí xanh rang không muối (15g/lần từ túi 500g dự trữ):** Giàu **Magiê, Kẽm, Vitamin E**, giúp đóng kín ngày CN (`1.646 → 1.757 kcal`).

### C. Nhóm Rau củ, Trái cây & Khoa học chế biến
- **Cà chua beef (5 bữa × 100g chín):** Luôn đi cùng nguồn chất béo (cá saba, dầu ô liu hoặc thịt/đậu hũ) để giải phóng & hấp thu **Lycopene**.
- **Ổi Đài Loan (6 lần × 140g):** Nguồn **Vitamin C** rẻ vượt trội (13k/kg), hỗ trợ tổng hợp collagen & hấp thu sắt non-heme.
- **Bông cải xanh, cải thìa, đậu cove:** 100% bữa trưa & tối có rau; cắt bông cải nghỉ 10–15' trước khi hấp/vi sóng ngắn để bảo toàn enzyme tạo **Sulforaphane**.
- **Tỏi băm:** Nghỉ 10' trước khi nấu để kích hoạt **allicin**.

### D. Nhóm Sữa & Bữa phụ văn phòng
- **Sữa đậu nành Fami Canxi hộp 1L (2 hộp = 10 ly × 200ml):** Dùng **hết tròn 10 ly** (7 sáng ở nhà + 2 phụ T7/CN + 1 tối CN — hết dư thừa!).
- **Bữa phụ đi làm T2–T6:** Sữa socola bịch 220ml + **10g bột cacao nguyên chất** (`189 kcal | 8,8g P | 27,8g C | 7,1g F`), uống **trước 15h** để tránh caffeine/theobromine làm giảm giấc ngủ sâu & giảm oxalate (tùy chọn nâng cấp: thay bằng sữa tươi không đường/ít đường để hạ đường tự do).

---

## 3. Triết lý đi chợ "Zero-Waste" (Gọn 2 siêu thị + 1 sạp tôm)
- **Không cần đi AEON Mall** — chấp nhận mua trọn pack ở 2 siêu thị quen thuộc:
  - **Kingfoodmart (đối diện nhà):** `361.600đ` (7 món: ức gà, má đùi, thăn chuột heo, **cá saba Ocean Gift 250g**, cá basa 300g, cải thìa, sandwich). Mua theo 2 đợt (riêng cá saba đông lạnh mua 1 gói Đợt 1, chia 2).
  - **Siêu thị giá rẻ (tham chiếu bill BHX):** `445.200đ` (14 món: bò, trứng 28k/vỉ, 5 hộp đậu hũ, khoai, rau củ, ổi, hành lá, sữa 1L & bịch, sữa chua Vinamilk 27k/lốc).
  - **Chợ:** `40.000đ` (tôm thẻ tươi ngày T5).
- **Tổng tuần:** **`846.800đ`** (~121.000đ/ngày, 100% giá thực tế).
- **Đồ khô dự trữ riêng (không cộng vào giỏ tuần):** Gạo, bột cacao nguyên chất, **hạt bí xanh rang sấy chín Hoàng Nguyên 500g (145.000đ cả bì, ~4.350đ/lần 15g)**, dầu ô liu extra virgin, gia vị cơ bản.

---

## 4. Hướng dẫn kỹ thuật cho AI Agent khi làm tiếp
- `src/index.html`, `src/styles.css`, `src/data.js`, `src/app.js`: Kiến trúc PWA thuần Việt 4 tab (`shop` Đi chợ, `menu` Thực đơn, `prep` Sơ chế 60', `guide` Cẩm nang), **0 phụ thuộc CDN ngoài** (font hệ thống, inline SVG sprite, WebP 200px cho 24 ảnh thực phẩm + WebP 640×400 cho 10 ảnh món ăn).
- Tương tác chuẩn Native Mobile (theo **Modern Web Guidance**): vuốt ngang món đi chợ để bỏ giỏ (`scroll-snap-type: x mandatory` + `IntersectionObserver`), vuốt ngang chuyển ngày `T2..CN` ở Thực đơn và 4 mục ở Cẩm nang (`scrollsnapchange` + fallback `IntersectionObserver`), bottom sheet `<dialog closedby="any">` hỗ trợ kéo thanh nắm xuống để đóng, View Transitions khi chuyển tab, safe-area insets cho tai thỏ/thanh Home iOS & Android.
- PWA & Icons: `src/manifest.webmanifest`, `src/sw.js` (`NetworkFirst` cho HTML, `CacheFirst` cho tài nguyên tĩnh), bộ icon `assets/icons/` (`apple-touch-icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `favicon-32.png`).
- `STORAGE_KEY`: `'meal_plan_vn_v6'` (tự migrate dữ liệu cũ từ `v5`, ép mặc định `dayDeductMode: 'checked'`; bọc `localStorage` trong `try/catch`, không dùng `alert()`/`confirm()`/`prompt()`).
- Mỗi mục trong `SHOPPING_ITEMS` có `packSize`, `packUnit`, `packLabel`, `packPrice` và `dayUsage` để hàm `computeDayInventory(dayId, mode)` ở chế độ **Theo ngày** tự mua trọn pack siêu thị và **trừ ngược tồn kho** qua các ngày sau (`'checked'` mặc định = chưa tick hôm trước thì hôm sau KHÔNG tự giả định đã mua; `'plan'` = chế độ xem trước T2→CN khớp đúng `846.800đ`).

### Quy trình bắt buộc sau mỗi lần sửa thực đơn hoặc giá
1. Cập nhật đồng bộ `src/data.js` (hoặc `src/app.js` / `src/styles.css`), `data/prices_vn.json`, `data/constraints.json`.
2. Nếu thêm ảnh thực phẩm/icon mới, chạy `python scripts/prepare_assets.py`.
3. Chạy `python scripts/verify_macros.py` (kiểm toán bằng Python + Node — phải exit code `0`, TB 7 ngày bám `1.750 ± 40 kcal`, `140–155g P`, `55–65g F`, ức gà `≤ 150g/bữa`, khớp `prices_vn.json`, `trip1 + trip2 == week`, tồn kho pack cuối tuần `= 0`, đủ 34 ảnh WebP & 5 icon PWA).
4. Chạy `python scripts/build_single_file.py` để xuất lại `dist/meal_plan_mobile.html`.
