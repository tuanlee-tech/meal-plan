# Hệ sinh thái Dinh dưỡng 7 ngày & Sống khỏe Tế bào (v5)

Repo chứa mã nguồn ứng dụng web di động quản lý **thực đơn 7 ngày (chuẩn mẫu 1.750 kcal)**, **danh sách đi chợ thông minh (Kingfoodmart + Siêu thị giá rẻ + Chợ)**, **quy trình sơ chế 60'**, cùng **Cẩm nang Hệ sinh thái Dinh dưỡng & Lối sống 360°** thích ứng cho mọi giới tính và lứa tuổi.

## Cấu trúc thư mục

```text
meal-plan-repo/
├── README.md                    # Hướng dẫn nhanh
├── AGENT_HANDOFF.md             # Triết lý dinh dưỡng, ràng buộc & quy chuẩn kỹ thuật cho AI Agent
├── ECOSYSTEM_GUIDE.md           # Cẩm nang toàn diện: đa đối tượng, tế bào, timing, chế biến & lối sống 360°
├── src/
│   ├── index.html               # App shell PWA (safe-area, inline SVG sprite, native <dialog> sheets)
│   ├── styles.css               # Hệ thống CSS mobile-first không phụ thuộc CDN
│   ├── data.js                  # Toàn bộ dữ liệu thực đơn, giỏ hàng pack, cẩm nang & ảnh
│   ├── app.js                   # Vuốt ngang scroll-snap, View Transitions, bottom sheet & tồn kho
│   ├── manifest.webmanifest     # Cấu hình cài đặt PWA cho Android / Desktop
│   └── sw.js                    # Service Worker hỗ trợ chạy mượt & offline
├── dist/
│   └── meal_plan_mobile.html    # Bản 1 file độc lập (nhúng toàn bộ CSS/JS/WebP/Icon base64)
├── data/
│   ├── constraints.json         # Ràng buộc & chiến lược nơi mua dạng JSON
│   └── prices_vn.json           # Bảng giá tham chiếu (Kingfoodmart, Siêu thị giá rẻ, Chợ)
├── assets/
│   ├── icons/                   # Bộ icon ứng dụng iOS (180px) & Android (192/512/maskable)
│   └── images/                  # 10 ảnh món ăn (.webp) + items/ (24 ảnh thực phẩm đi chợ .webp)
└── scripts/
    ├── prepare_assets.py        # Tối ưu ảnh thực phẩm/món ăn sang WebP & xuất bộ icon PWA
    ├── verify_macros.py         # Kiểm toán tự động Macro 7 ngày, ngân sách, Zero-Waste & PWA assets
    └── build_single_file.py     # Đóng gói src/ + assets/ -> dist/meal_plan_mobile.html
```

## Cách sử dụng nhanh

1. **Mở ngay 1 file trên điện thoại / trình duyệt:** Mở trực tiếp `dist/meal_plan_mobile.html` (0 request mạng ngoài).
2. **Cài như ứng dụng Native PWA (iOS & Android, chạy offline):** Phục vụ thư mục gốc repo qua HTTP/HTTPS (ví dụ `python -m http.server 8080` rồi mở `http://localhost:8080/src/`) và chọn *Thêm vào Màn hình chính / Cài đặt ứng dụng*.
3. **Đọc cẩm nang áp dụng cho cả gia đình:** Xem [ECOSYSTEM_GUIDE.md](ECOSYSTEM_GUIDE.md) hoặc mở tab **Cẩm nang** trong app.
4. **Deploy lên Cloudflare Pages:**
   - **Framework preset:** `None`
   - **Build command:** `python3 scripts/build_pages.py` *(hoặc để trống vì thư mục `public/` đã được đóng gói sẵn)*
   - **Build output directory:** `public`
   - Script chỉ dùng thư viện chuẩn Python 3, tự gom `index.html`, `manifest.webmanifest`, `sw.js`, `_headers` và `./assets/` gọn nhẹ ở root `/`.
5. **Phát triển hoặc bàn giao cho AI Agent:** Cho Agent đọc `AGENT_HANDOFF.md` và `data/constraints.json`, chỉnh sửa `src/data.js` / `src/app.js` / `src/styles.css`, sau đó chạy:
   ```bash
   python scripts/verify_macros.py
   python scripts/build_single_file.py
   python scripts/build_pages.py
   ```

## Tóm tắt chỉ số bản hiện tại (v5 — Hồ sơ gốc Nam 29T, Body Recomp)
- **Thực đơn 7 ngày (TB):** **1.756 kcal/ngày** | **145,9g P** | **163,9g C** | **60,1g F** (dao động 1.746–1.764 kcal/ngày).
- **Nâng cấp cốt lõi v5:** Bổ sung **Cá saba Na Uy Fillet Ocean Gift 250g** (`79.900đ` tại Kingfoodmart, rẻ hơn AEON OG Blue `85.000đ`, khỏi đi lẻ AEON), giữ **cá basa KFM 300g** làm canh cá cải thìa cà chua (giảm đậu hũ 6 → 5 hộp), thêm **hạt bí xanh 15g** & dùng hết **ly Fami thứ 10** vào tối CN, hạ cacao `20g → 10g` (uống trước 15h).
- **Dự toán chi phí:** **846.800đ / tuần** (~121.000đ / ngày) gồm Kingfoodmart (`361.600đ`), Siêu thị giá rẻ (`445.200đ`), Chợ (`40.000đ`). 100% giá thực tế (đã chốt trứng gà `28.000đ/10 quả`, sữa chua Vinamilk `27.000đ/lốc`). Hạt bí xanh Hoàng Nguyên `145.000đ/500g` để mục đồ khô dự trữ riêng (`~4.350đ/15g`).
