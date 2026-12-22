/* Structured Vietnamese Nutrition, 61-Food Warehouse & 4 Themed Menu Presets (v8.5 PWA) */
const SYSTEM_TEMPLATE_VERSION = '1.0.0';
const TARGETS = { kcal: 1750, p: 145, c: 165, f: 60 };
const BASE_DAYS = [
  { id: 'T2', short: 'T2', label: 'Thứ 2' },
  { id: 'T3', short: 'T3', label: 'Thứ 3' },
  { id: 'T4', short: 'T4', label: 'Thứ 4' },
  { id: 'T5', short: 'T5', label: 'Thứ 5' },
  { id: 'T6', short: 'T6', label: 'Thứ 6' },
  { id: 'T7', short: 'T7', label: 'Thứ 7' },
  { id: 'CN', short: 'CN', label: 'Chủ nhật' }
];
const DAY_IDS = BASE_DAYS.map((d) => d.id);
const FOOD_CATEGORIES = [
  'Đạm & Trứng',
  'Tinh bột',
  'Rau củ & Trái cây',
  'Sữa & Đồ uống',
  'Đồ khô & Gia vị'
];
const BASE_STORES = [
  { id: 'kfm', label: 'Kingfoodmart', short: 'Kingfoodmart', tone: 'orange', isLooseWeight: false, sortOrder: 1 },
  { id: 'supermarket', label: 'Bách Hóa Xanh / Siêu thị', short: 'BHX / Siêu thị', tone: 'emerald', isLooseWeight: false, sortOrder: 2 },
  { id: 'market', label: 'Chợ', short: 'Chợ', tone: 'sky', isLooseWeight: true, sortOrder: 3 }
];
const BASE_SHOPPING_TRIPS = [
  { id: 'trip1', label: 'Đợt 1', fullLabel: 'Đợt 1 (T2 – T4)', days: ['T2', 'T3', 'T4'], sortOrder: 1 },
  { id: 'trip2', label: 'Đợt 2', fullLabel: 'Đợt 2 (T5 – CN)', days: ['T5', 'T6', 'T7', 'CN'], sortOrder: 2 }
];
const BASE_TIMER_PRESETS = [
  { id: 'tp_steam', seconds: 1200, short: "Hấp khoai 20'", label: "Hấp khoai lang & khoai tây (20')", sortOrder: 1 },
  { id: 'tp_panfry', seconds: 600, short: "Saba áp chảo 10'", label: "Áp chảo cá saba sốt cà (10')", sortOrder: 2 },
  { id: 'tp_soup', seconds: 600, short: "Bún canh 10'", label: "Nấu bún canh sáng nhanh (10')", sortOrder: 3 },
  { id: 'tp_stirfry', seconds: 480, short: "Rim / Xào 8'", label: "Rim sườn / xào dầu hào (8')", sortOrder: 4 }
];

const MEAL_IMAGES = {
  toast: "../assets/images/toast.webp",
  potato: "../assets/images/potato.webp",
  chicken: "../assets/images/chicken.webp",
  chicken_thigh: "../assets/images/chicken_thigh.webp",
  pork: "../assets/images/pork.webp",
  basa: "../assets/images/basa.webp",
  beef: "../assets/images/beef.webp",
  shrimp: "../assets/images/shrimp.webp",
  cacao: "../assets/images/cacao.webp",
  yogurt_snack: "../assets/images/yogurt_snack.webp",
  meal_01: "../assets/images/meal_01_trung_hap_khoai_tay.webp",
  meal_02: "../assets/images/meal_02_trung_hap_khoai_tay_ot_bot.webp",
  meal_03: "../assets/images/meal_03_trung_hap_khoai_tay_don_gian.webp",
  meal_04: "../assets/images/meal_04_khoai_tay_hap_tom_trung.webp",
  meal_05: "../assets/images/meal_05_khoai_lang_sua_chua_hat_bi.webp",
  meal_06: "../assets/images/meal_06_trung_op_la_ca_chua.webp",
  meal_07: "../assets/images/meal_07_trung_op_la_dua_leo.webp",
  meal_08: "../assets/images/meal_08_trung_luoc_sup_lo.webp",
  meal_09: "../assets/images/meal_09_trung_luoc_nuoc_tuong.webp",
  meal_10: "../assets/images/meal_10_banh_bao_kep_bo_trung.webp",
  meal_11: "../assets/images/meal_11_banh_bao_trung_sua_chua.webp",
  meal_12: "../assets/images/meal_12_banh_tao_bot_bap_nckd.webp",
  meal_13: "../assets/images/meal_13_sua_chua_trung_luoc_hat_bi.webp",
  meal_14: "../assets/images/meal_14_sua_chua_hat_bi.webp",
  meal_15: "../assets/images/meal_15_com_ga_cai_thia.webp",
  meal_16: "../assets/images/meal_16_com_ga_ca_rot_cai_thia.webp",
  meal_17: "../assets/images/meal_17_com_ga_sup_lo.webp",
  meal_18: "../assets/images/meal_18_uc_ga_rau_cu_canh_tom.webp",
  meal_19: "../assets/images/meal_19_ma_dui_ga_rim_dau_que.webp",
  meal_20: "../assets/images/meal_20_ma_dui_ga_rim_canh_cai_thao.webp",
  meal_21: "../assets/images/meal_21_suon_cot_let_rim.webp",
  meal_22: "../assets/images/meal_22_suon_cot_let_cuon.webp",
  meal_23: "../assets/images/meal_23_ca_saba_canh_ca_basa_cai_thia.webp",
  meal_24: "../assets/images/meal_24_ca_saba_canh_ca_basa_dau_hu.webp",
  meal_25: "../assets/images/meal_25_goi_cuon_tom_trung.webp",
  meal_26: "../assets/images/meal_26_goi_cuon_thit_luoc.webp",
  meal_27: "../assets/images/meal_27_goi_cuon_thit_luoc_rau_thom.webp",
  meal_28: "../assets/images/meal_28_goi_cuon_ca_nuong.webp",
  meal_29: "../assets/images/meal_29_bun_tron_thit_luoc_don_gian.webp",
  meal_30: "../assets/images/meal_30_bun_tron_thit_luoc_sot_me.webp",
  meal_31: "../assets/images/meal_31_bun_tron_tom_sot_me.webp",
  meal_32: "../assets/images/meal_32_bun_ca_nuong_cay.webp",
  meal_33: "../assets/images/meal_33_bun_suon_chua.webp",
  meal_34: "../assets/images/meal_34_bun_tom_moc.webp",
  meal_35: "../assets/images/meal_35_banh_da_bo_kim_chi.webp",
  meal_36: "../assets/images/meal_36_com_bo_dau_co_ve.webp",
  meal_37: "../assets/images/meal_37_com_bo_xi_muoi.webp",
  meal_38: "../assets/images/meal_38_com_kim_chi_bo.webp",
  meal_39: "../assets/images/meal_39_com_muop_xao_tom.webp",
  meal_40: "../assets/images/meal_40_com_rang_bo_nam.webp",
  meal_41: "../assets/images/meal_41_com_bo_trung_dau_hu.webp",
  meal_42: "../assets/images/meal_42_bun_bo_vien_dau_hu.webp",
  meal_43: "../assets/images/meal_43_udon_tom_rau_cu.webp",
  meal_44: "../assets/images/meal_44_udon_bo_ca_chua.webp",
  meal_45: "../assets/images/meal_45_udon_bo_bam.webp",
  meal_46: "../assets/images/meal_46_nam_kep_tom_quet.webp",
  meal_47: "../assets/images/meal_47_canh_tom_trung_rong_bien.webp"
};

const ITEM_IMAGES = {
  p1: "../assets/images/items/shop_chicken_breast.webp",
  p2: "../assets/images/items/shop_chicken_thigh.webp",
  p3: "../assets/images/items/shop_pork_tenderloin.webp",
  p10: "../assets/images/items/shop_pork_chop.webp",
  p9: "../assets/images/items/shop_saba_fillet.webp",
  p4: "../assets/images/items/shop_basa_fillet.webp",
  p5: "../assets/images/items/shop_beef_round.webp",
  p6: "../assets/images/items/shop_shrimp_raw.webp",
  p7: "../assets/images/items/shop_eggs.webp",
  p8: "../assets/images/items/shop_tofu.webp",
  c2: "../assets/images/items/shop_sweet_potato.webp",
  c3: "../assets/images/items/shop_baby_potato.webp",
  c4: "../assets/images/items/shop_fresh_vermicelli.webp",
  v1: "../assets/images/items/shop_broccoli.webp",
  v2: "../assets/images/items/shop_bok_choy.webp",
  v3: "../assets/images/items/shop_green_beans.webp",
  v4: "../assets/images/items/shop_beef_tomato.webp",
  v5: "../assets/images/items/shop_guava.webp",
  v6: "../assets/images/items/shop_scallion.webp",
  v7: "../assets/images/items/shop_napa_cabbage.webp",
  v8: "../assets/images/items/shop_cucumber.webp",
  v9: "../assets/images/items/shop_lettuce.webp",
  v10: "../assets/images/items/shop_mixed_veggies.webp",
  d3: "../assets/images/items/shop_vinamilk_choco_220ml.webp",
  d4: "../assets/images/items/shop_plain_yogurt.webp"
};

/* ==========================================================================
   Kho thực phẩm chuẩn (61 món: 31 ảnh thực tế KFM/BHX + gia vị & đồ khô)
   ========================================================================== */
const FOOD_DATABASE = [
  // --- Nhóm Đạm & Trứng ---
  { id: 'uc_ga', name: 'Ức gà không da', cat: 'Đạm & Trứng', macroRole: 'protein', baseQty: 100, baseUnit: 'g', kcal: 106, p: 22.5, c: 0, f: 1.9, shopId: 'p1', store: 'kfm', packSize: 500, packUnit: 'g', packLabel: '1 khay 500g', packPrice: 52000, isPantry: false, estimated: false, img: '../assets/images/items/shop_chicken_breast.webp' },
  { id: 'ma_dui_ga', name: 'Má đùi gà không xương, không da', cat: 'Đạm & Trứng', macroRole: 'protein', baseQty: 100, baseUnit: 'g', kcal: 116, p: 18.6, c: 0, f: 7.9, shopId: 'p2', store: 'kfm', packSize: 500, packUnit: 'g', packLabel: '1 khay 500g', packPrice: 59500, isPantry: false, estimated: false, img: '../assets/images/items/shop_chicken_thigh.webp' },
  { id: 'than_lon', name: 'Thịt thăn lợn', cat: 'Đạm & Trứng', macroRole: 'protein', baseQty: 100, baseUnit: 'g', kcal: 116, p: 21.8, c: 0, f: 3.2, shopId: 'p3', store: 'kfm', packSize: 400, packUnit: 'g', packLabel: '1 khay 400g', packPrice: 69200, isPantry: false, estimated: false, img: '../assets/images/items/shop_pork_tenderloin.webp' },
  { id: 'suon_cot_let', name: 'Sườn cốt lết heo', cat: 'Đạm & Trứng', macroRole: 'protein', baseQty: 100, baseUnit: 'g', kcal: 155, p: 21.6, c: 0, f: 6.9, shopId: 'p10', store: 'kfm', packSize: 400, packUnit: 'g', packLabel: '1 khay 400g', packPrice: 50000, isPantry: false, estimated: false, img: '../assets/images/items/shop_pork_chop.webp' },
  { id: 'suon_non', name: 'Sườn non heo', cat: 'Đạm & Trứng', macroRole: 'protein', baseQty: 100, baseUnit: 'g', kcal: 198, p: 15.8, c: 0, f: 14.8, shopId: 'p11', store: 'kfm', packSize: 400, packUnit: 'g', packLabel: '1 khay 400g', packPrice: 100000, isPantry: false, estimated: false, img: '../assets/images/items/shop_pork_ribs.webp' },
  { id: 'ca_saba', name: 'Cá saba Na Uy phi lê', cat: 'Đạm & Trứng', macroRole: 'protein', baseQty: 100, baseUnit: 'g', kcal: 261, p: 24, c: 0, f: 18, shopId: 'p9', store: 'kfm', packSize: 250, packUnit: 'g', packLabel: '1 gói 250g', packPrice: 79900, isPantry: false, estimated: false, img: '../assets/images/items/shop_saba_fillet.webp' },
  { id: 'ca_basa', name: 'Cá basa phi lê VietGAP', cat: 'Đạm & Trứng', macroRole: 'protein', baseQty: 100, baseUnit: 'g', kcal: 95, p: 16.5, c: 0, f: 3, shopId: 'p4', store: 'kfm', packSize: 300, packUnit: 'g', packLabel: '1 vỉ 300g', packPrice: 40000, isPantry: false, estimated: false, img: '../assets/images/items/shop_basa_fillet.webp' },
  { id: 'dui_bo', name: 'Thịt đùi bò nạc', cat: 'Đạm & Trứng', macroRole: 'protein', baseQty: 100, baseUnit: 'g', kcal: 121, p: 23.4, c: 0, f: 3, shopId: 'p5', store: 'supermarket', packSize: 200, packUnit: 'g', packLabel: '1 khay 200g', packPrice: 47500, isPantry: false, estimated: false, img: '../assets/images/items/shop_beef_round.webp' },
  { id: 'tom_the', name: 'Tôm thẻ tươi', cat: 'Đạm & Trứng', macroRole: 'protein', baseQty: 100, baseUnit: 'g', kcal: 95, p: 20.9, c: 0, f: 0.7, shopId: 'p6', store: 'market', packSize: 100, packUnit: 'g', packLabel: 'Cân lẻ theo lạng (20.000đ/100g cả vỏ)', packPrice: 20000, isPantry: false, estimated: false, buyRatio: 200 / 140, img: '../assets/images/items/shop_shrimp_raw.webp' },
  { id: 'trung', name: 'Trứng gà công nghiệp', cat: 'Đạm & Trứng', macroRole: 'protein', baseQty: 1, baseUnit: 'quả', kcal: 70, p: 6.2, c: 0.7, f: 4.7, shopId: 'p7', store: 'supermarket', packSize: 10, packUnit: 'quả', packLabel: '1 vỉ 10 quả', packPrice: 28000, isPantry: false, estimated: false, img: '../assets/images/items/shop_eggs.webp' },
  { id: 'dau_hu', name: 'Đậu hũ ta Vị Nguyên', cat: 'Đạm & Trứng', macroRole: 'protein', baseQty: 280, baseUnit: 'g', kcal: 278, p: 25.3, c: 2.9, f: 18.4, shopId: 'p8', store: 'supermarket', packSize: 280, packUnit: 'g', packLabel: '1 hộp 280g', packPrice: 13500, isPantry: false, estimated: false, img: '../assets/images/items/shop_tofu.webp' },

  // --- Nhóm Tinh bột ---
  { id: 'bun_tuoi', name: 'Bún tươi Ba Khánh', cat: 'Tinh bột', macroRole: 'carb', baseQty: 100, baseUnit: 'g', kcal: 124, p: 2.4, c: 27.9, f: 0, shopId: 'c4', store: 'kfm', packSize: 500, packUnit: 'g', packLabel: '1 gói 500g', packPrice: 12000, isPantry: false, estimated: false, img: '../assets/images/items/shop_fresh_vermicelli.webp' },
  { id: 'banh_da', name: 'Bánh đa khô Vifon', cat: 'Tinh bột', macroRole: 'carb', baseQty: 100, baseUnit: 'g', kcal: 348, p: 6.5, c: 79, f: 0.6, shopId: 'c5', store: 'kfm', packSize: 300, packUnit: 'g', packLabel: '1 gói 300g', packPrice: 27000, isPantry: false, estimated: false, img: '../assets/images/items/shop_red_rice_noodles.webp' },
  { id: 'mi_udon', name: 'Mì Udon tươi Ottogi', cat: 'Tinh bột', macroRole: 'carb', baseQty: 200, baseUnit: 'g', kcal: 270, p: 7, c: 58, f: 1.1, shopId: 'c6', store: 'kfm', packSize: 200, packUnit: 'g', packLabel: '1 gói 200g', packPrice: 19000, isPantry: false, estimated: false, img: '../assets/images/items/shop_fresh_udon.webp' },
  { id: 'banh_bao_khong', name: 'Bánh bao không nhân Thọ Phát', cat: 'Tinh bột', macroRole: 'carb', baseQty: 1, baseUnit: 'cái', kcal: 145, p: 4.2, c: 28, f: 1.8, shopId: 'c7', store: 'kfm', packSize: 6, packUnit: 'cái', packLabel: '1 gói 6 cái (300g)', packPrice: 25000, isPantry: false, estimated: false, img: '../assets/images/items/shop_plain_bao.webp' },
  { id: 'khoai_lang', name: 'Khoai lang mật', cat: 'Tinh bột', macroRole: 'carb', baseQty: 100, baseUnit: 'g', kcal: 111, p: 1.7, c: 24.9, f: 0.2, shopId: 'c2', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 túi 500g', packPrice: 12500, isPantry: false, estimated: false, img: '../assets/images/items/shop_sweet_potato.webp' },
  { id: 'khoai_tay', name: 'Khoai tây', cat: 'Tinh bột', macroRole: 'carb', baseQty: 100, baseUnit: 'g', kcal: 96, p: 2, c: 21.9, f: 0, shopId: 'c3', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 túi 500g', packPrice: 15300, isPantry: false, estimated: false, img: '../assets/images/items/shop_baby_potato.webp' },
  { id: 'com_st25', name: 'Cơm trắng ST25 (chín)', cat: 'Tinh bột', macroRole: 'carb', baseQty: 100, baseUnit: 'g', kcal: 131, p: 3, c: 29, f: 0.4, shopId: null, store: 'pantry', packSize: 5000, packUnit: 'g', packLabel: '1 túi gạo 5kg', packPrice: 185000, isPantry: true, estimated: true, img: '../assets/images/items/shop_pantry_staples.webp' },
  { id: 'banh_trang', name: 'Bánh tráng cuốn mè đen Phương Nguyên', cat: 'Tinh bột', macroRole: 'carb', baseQty: 100, baseUnit: 'g', kcal: 368, p: 5.46, c: 80.6, f: 2.61, shopId: null, store: 'pantry', packSize: 200, packUnit: 'g', packLabel: '1 gói 200g', packPrice: 28000, isPantry: true, estimated: true, img: '../assets/images/items/shop_pantry_staples.webp' },

  // --- Nhóm Rau củ & Trái cây ---
  { id: 'sup_lo', name: 'Súp lơ xanh', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 34, p: 2.6, c: 5.3, f: 0.3, shopId: 'v1', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 bông 500g', packPrice: 19000, isPantry: false, estimated: false, img: '../assets/images/items/shop_broccoli.webp' },
  { id: 'cai_thia', name: 'Cải thìa VietGAP', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 13, p: 1.5, c: 2.2, f: 0.2, shopId: 'v2', store: 'kfm', packSize: 300, packUnit: 'g', packLabel: '1 gói 300g', packPrice: 18000, isPantry: false, estimated: false, img: '../assets/images/items/shop_bok_choy.webp' },
  { id: 'cai_thao', name: 'Cải thảo', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 16, p: 1.2, c: 3.2, f: 0.2, shopId: 'v7', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 bắp 500g', packPrice: 12000, isPantry: false, estimated: false, img: '../assets/images/items/shop_napa_cabbage.webp' },
  { id: 'bap_cai', name: 'Bắp cải trắng', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 25, p: 1.3, c: 5.8, f: 0.1, shopId: 'v12', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 nửa bắp 500g', packPrice: 8000, isPantry: false, estimated: false, img: '../assets/images/items/shop_white_cabbage.webp' },
  { id: 'dau_que', name: 'Đậu que (đậu cô ve)', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 39, p: 2.1, c: 7.3, f: 0.1, shopId: 'v3', store: 'supermarket', packSize: 250, packUnit: 'g', packLabel: '1 túi 250g', packPrice: 8600, isPantry: false, estimated: false, img: '../assets/images/items/shop_green_beans.webp' },
  { id: 'dua_leo', name: 'Dưa leo', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 18, p: 0.8, c: 3.6, f: 0.1, shopId: 'v8', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 túi 500g', packPrice: 17500, isPantry: false, estimated: false, img: '../assets/images/items/shop_cucumber.webp' },
  { id: 'xa_lach', name: 'Xà lách lô lô xanh', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 18, p: 1.1, c: 4.1, f: 0.2, shopId: 'v9', store: 'supermarket', packSize: 300, packUnit: 'g', packLabel: '1 gói 300g', packPrice: 22900, isPantry: false, estimated: false, img: '../assets/images/items/shop_lettuce.webp' },
  { id: 'tia_to', name: 'Rau thơm các loại', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 32, p: 2.6, c: 6.2, f: 0.5, shopId: 'v13', store: 'supermarket', packSize: 200, packUnit: 'g', packLabel: '1 túi 200g', packPrice: 6200, isPantry: false, estimated: false, img: '../assets/images/items/shop_perilla_herbs.webp' },
  { id: 'ca_chua', name: 'Cà chua', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 66, baseUnit: 'g', kcal: 13, p: 0.6, c: 2.9, f: 0, shopId: 'v4', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 khay 500g', packPrice: 18300, isPantry: false, estimated: false, img: '../assets/images/items/shop_beef_tomato.webp' },
  { id: 'ca_rot', name: 'Cà rốt', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 41, p: 0.9, c: 9.6, f: 0.2, shopId: 'v11', store: 'supermarket', packSize: 300, packUnit: 'g', packLabel: '1 túi 300g', packPrice: 10600, isPantry: false, estimated: false, img: '../assets/images/items/shop_carrots.webp' },
  { id: 'ot_chuong', name: 'Ớt chuông', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 26, p: 1, c: 6, f: 0.2, shopId: 'v20', store: 'supermarket', packSize: 300, packUnit: 'g', packLabel: '2 quả 300g', packPrice: 17000, isPantry: false, estimated: false, img: '../assets/images/items/shop_bell_pepper.webp' },
  { id: 'kim_chi', name: 'Kim chi cải thảo cắt lát Bibigo', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 29, p: 1.8, c: 5.2, f: 0.2, shopId: 'v15', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 hộp 500g', packPrice: 55000, isPantry: false, estimated: false, img: '../assets/images/items/shop_kimchi.webp' },
  { id: 'muop_huong', name: 'Mướp hương', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 20, p: 0.7, c: 4.4, f: 0.2, shopId: 'v16', store: 'supermarket', packSize: 400, packUnit: 'g', packLabel: '1 quả 400g', packPrice: 10000, isPantry: false, estimated: false, img: '../assets/images/items/shop_luffa_gourd.webp' },
  { id: 'nam_hai_san', name: 'Nấm hải sản', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 35, p: 2.7, c: 7.3, f: 0.3, shopId: 'v17', store: 'kfm', packSize: 150, packUnit: 'g', packLabel: '1 gói 150g', packPrice: 14000, isPantry: false, estimated: false, img: '../assets/images/items/shop_shimeji_mushroom.webp' },
  { id: 'nam_mo', name: 'Nấm mỡ trắng Yoshimoto', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 22, p: 3.1, c: 3.3, f: 0.3, shopId: 'v18', store: 'kfm', packSize: 150, packUnit: 'g', packLabel: '1 gói 150g', packPrice: 56000, isPantry: false, estimated: false, img: '../assets/images/items/shop_button_mushroom.webp' },
  { id: 'nam_dui_ga', name: 'Nấm đùi gà VN', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 35, p: 3.3, c: 6.1, f: 0.4, shopId: 'v19', store: 'kfm', packSize: 200, packUnit: 'g', packLabel: '1 túi 200g', packPrice: 20000, isPantry: false, estimated: false, img: '../assets/images/items/shop_king_oyster_mushroom.webp' },
  { id: 'rau_cu_3', name: 'Rau quả hỗn hợp Trần Gia', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 59, p: 2.4, c: 12.9, f: 0, shopId: 'v10', store: 'kfm', packSize: 500, packUnit: 'g', packLabel: '1 gói 500g', packPrice: 38000, isPantry: false, estimated: false, img: '../assets/images/items/shop_mixed_veggies.webp' },
  { id: 'xoai', name: 'Xoài keo', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 60, p: 0.8, c: 15, f: 0.4, shopId: 'v14', store: 'supermarket', packSize: 350, packUnit: 'g', packLabel: '1 trái 350g', packPrice: 10000, isPantry: false, estimated: false, img: '../assets/images/items/shop_mango.webp' },
  { id: 'tao_tuoi', name: 'Táo tươi', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 52, p: 0.3, c: 13.8, f: 0.2, shopId: 'v21', store: 'supermarket', packSize: 300, packUnit: 'g', packLabel: '2 quả 300g', packPrice: 16000, isPantry: false, estimated: false, img: '../assets/images/items/shop_apple.webp' },
  { id: 'oi', name: 'Ổi (nguyên trái)', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 68, p: 2.6, c: 14.3, f: 1, shopId: 'v5', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 túi 500g', packPrice: 6500, isPantry: false, estimated: false, img: '../assets/images/items/shop_guava.webp' },
  { id: 'hanh_la', name: 'Hành lá', cat: 'Rau củ & Trái cây', macroRole: 'fixed', baseQty: 6, baseUnit: 'g', kcal: 2, p: 0.1, c: 0.3, f: 0, shopId: 'v6', store: 'supermarket', packSize: 100, packUnit: 'g', packLabel: '1 gói 100g', packPrice: 7200, isPantry: false, estimated: false, img: '../assets/images/items/shop_scallion.webp' },

  // --- Nhóm Sữa & Đồ uống ---
  { id: 'sua_tuoi', name: 'Sữa tươi không đường Vinamilk', cat: 'Sữa & Đồ uống', macroRole: 'dairy', baseQty: 100, baseUnit: 'ml', kcal: 61.6, p: 3, c: 4.6, f: 3.5, shopId: 'd5', store: 'supermarket', packSize: 220, packUnit: 'ml', packLabel: '1 bịch 220ml', packPrice: 9400, isPantry: false, estimated: false, img: '../assets/images/items/shop_fresh_milk_220ml.webp' },
  { id: 'sua_socola', name: 'Sữa Vinamilk Socola', cat: 'Sữa & Đồ uống', macroRole: 'dairy', baseQty: 220, baseUnit: 'ml', kcal: 181, p: 6.4, c: 23.5, f: 6.8, shopId: 'd3', store: 'supermarket', packSize: 1, packUnit: 'bịch', packLabel: '1 bịch 220ml', packPrice: 8400, isPantry: false, estimated: false, buyRatio: 1 / 220, img: '../assets/images/items/shop_vinamilk_choco_220ml.webp' },
  { id: 'sua_chua', name: 'Sữa chua không đường Vinamilk', cat: 'Sữa & Đồ uống', macroRole: 'dairy', baseQty: 100, baseUnit: 'g', kcal: 60, p: 3.7, c: 4.8, f: 3, shopId: 'd4', store: 'supermarket', packSize: 4, packUnit: 'hộp', packLabel: '1 lốc 4 hộp', packPrice: 27000, isPantry: false, estimated: false, buyRatio: 1 / 100, img: '../assets/images/items/shop_plain_yogurt.webp' },

  // --- Nhóm Đồ khô & Gia vị dự trữ ---
  { id: 'hat_bi', name: 'Hạt bí xanh rang', cat: 'Đồ khô & Gia vị', macroRole: 'fat', baseQty: 100, baseUnit: 'g', kcal: 574, p: 29.8, c: 14.7, f: 49, shopId: null, store: 'pantry', packSize: 500, packUnit: 'g', packLabel: '1 túi 500g', packPrice: 145000, isPantry: true, estimated: false, img: '../assets/images/items/shop_pumpkin_seeds.webp' },
  { id: 'cacao', name: 'Bột cacao nguyên chất', cat: 'Đồ khô & Gia vị', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 288, p: 22, c: 26.8, f: 10.3, shopId: null, store: 'pantry', packSize: 250, packUnit: 'g', packLabel: '1 túi 250g', packPrice: 95000, isPantry: true, estimated: true, img: '../assets/images/items/shop_cacao_powder.webp' },
  { id: 'dau_oliu', name: 'Dầu oliu Olivolà', cat: 'Đồ khô & Gia vị', macroRole: 'fat', baseQty: 1, baseUnit: 'ml', kcal: 9, p: 0, c: 0, f: 1, shopId: null, store: 'pantry', packSize: 250, packUnit: 'ml', packLabel: '1 chai 250ml', packPrice: 89000, isPantry: true, estimated: true, img: '../assets/images/items/shop_pantry_staples.webp' },
  { id: 'dau_me', name: 'Dầu mè Meizan', cat: 'Đồ khô & Gia vị', macroRole: 'fat', baseQty: 1, baseUnit: 'ml', kcal: 9, p: 0, c: 0, f: 1, shopId: null, store: 'pantry', packSize: 250, packUnit: 'ml', packLabel: '1 chai 250ml', packPrice: 52000, isPantry: true, estimated: true, img: '../assets/images/items/shop_pantry_staples.webp' },
  { id: 'dau_hao', name: 'Dầu hào Maggi', cat: 'Đồ khô & Gia vị', macroRole: 'fixed', baseQty: 100, baseUnit: 'g', kcal: 94, p: 1.2, c: 22.8, f: 0, shopId: null, store: 'pantry', packSize: 350, packUnit: 'g', packLabel: '1 chai 350g', packPrice: 32000, isPantry: true, estimated: true, img: '../assets/images/items/shop_pantry_staples.webp' },
  { id: 'nuoc_tuong', name: 'Nước tương Nhị Ca', cat: 'Đồ khô & Gia vị', macroRole: 'fixed', baseQty: 100, baseUnit: 'ml', kcal: 9, p: 2, c: 0.3, f: 0, shopId: null, store: 'pantry', packSize: 500, packUnit: 'ml', packLabel: '1 chai 500ml', packPrice: 26000, isPantry: true, estimated: true, img: '../assets/images/items/shop_pantry_staples.webp' },
  { id: 'tuong_ot', name: 'Tương ớt cay vừa Nam Dương', cat: 'Đồ khô & Gia vị', macroRole: 'fixed', baseQty: 8, baseUnit: 'g', kcal: 11, p: 0.1, c: 2.7, f: 0, shopId: null, store: 'pantry', packSize: 255, packUnit: 'g', packLabel: '1 chai 255g', packPrice: 16000, isPantry: true, estimated: true, img: '../assets/images/items/shop_pantry_staples.webp' },
  { id: 'mayo', name: 'Xốt mayonnaise dịu ngọt', cat: 'Đồ khô & Gia vị', macroRole: 'fat', baseQty: 100, baseUnit: 'g', kcal: 903, p: 1, c: 21, f: 91, shopId: null, store: 'pantry', packSize: 260, packUnit: 'g', packLabel: '1 chai 260g', packPrice: 38000, isPantry: true, estimated: true, img: '../assets/images/items/shop_pantry_staples.webp' },
  { id: 'mam_chua_ngot', name: 'Nước mắm chua ngọt', cat: 'Đồ khô & Gia vị', macroRole: 'fixed', baseQty: 10, baseUnit: 'ml', kcal: 10, p: 0.2, c: 2.1, f: 0, shopId: null, store: 'pantry', packSize: 300, packUnit: 'ml', packLabel: '1 chai 300ml', packPrice: 35000, isPantry: true, estimated: true, img: '../assets/images/items/shop_pantry_staples.webp' },
  { id: 'rong_bien', name: 'Rong biển sấy khô Bình Minh', cat: 'Đồ khô & Gia vị', macroRole: 'fixed', baseQty: 10, baseUnit: 'g', kcal: 26, p: 2.1, c: 4, f: 0.3, shopId: null, store: 'pantry', packSize: 50, packUnit: 'g', packLabel: '1 gói 50g', packPrice: 30000, isPantry: true, estimated: false, img: '../assets/images/items/shop_dried_seaweed.webp' },
  { id: 'goi_lau_thai', name: 'Xốt lẩu Thái Chinsu', cat: 'Đồ khô & Gia vị', macroRole: 'fixed', baseQty: 40, baseUnit: 'g', kcal: 76, p: 1.2, c: 11.2, f: 2.8, shopId: null, store: 'pantry', packSize: 80, packUnit: 'g', packLabel: '1 gói 80g', packPrice: 12000, isPantry: true, estimated: false, img: '../assets/images/items/shop_thai_hotpot_base.webp' },
  { id: 'sot_xi_muoi', name: 'Tương ớt xí muội Cholimex', cat: 'Đồ khô & Gia vị', macroRole: 'fixed', baseQty: 20, baseUnit: 'g', kcal: 41, p: 0.1, c: 10.1, f: 0, shopId: null, store: 'pantry', packSize: 270, packUnit: 'g', packLabel: '1 chai 270g', packPrice: 16300, isPantry: true, estimated: false, img: '../assets/images/items/shop_plum_sauce.webp' },
  { id: 'me_trang', name: 'Mè trắng Phú Minh Tâm', cat: 'Đồ khô & Gia vị', macroRole: 'fat', baseQty: 10, baseUnit: 'g', kcal: 58, p: 1.8, c: 2.1, f: 5.1, shopId: null, store: 'pantry', packSize: 100, packUnit: 'g', packLabel: '1 gói 100g', packPrice: 20000, isPantry: true, estimated: false, img: '../assets/images/items/shop_white_sesame.webp' },
  { id: 'me_den', name: 'Mè đen Phú Minh Tâm', cat: 'Đồ khô & Gia vị', macroRole: 'fat', baseQty: 10, baseUnit: 'g', kcal: 57, p: 1.8, c: 2.3, f: 5, shopId: null, store: 'pantry', packSize: 100, packUnit: 'g', packLabel: '1 gói 100g', packPrice: 16500, isPantry: true, estimated: false, img: '../assets/images/items/shop_black_sesame.webp' },
  { id: 'ot_bot', name: 'Ớt bột Hàn Quốc Dh Foods', cat: 'Đồ khô & Gia vị', macroRole: 'fixed', baseQty: 5, baseUnit: 'g', kcal: 14, p: 0.6, c: 2.7, f: 0.6, shopId: null, store: 'pantry', packSize: 90, packUnit: 'g', packLabel: '1 hũ 90g', packPrice: 38000, isPantry: true, estimated: false, img: '../assets/images/items/shop_chili_powder.webp' },
  { id: 'bot_bap', name: 'Bột bắp', cat: 'Đồ khô & Gia vị', macroRole: 'carb', baseQty: 10, baseUnit: 'g', kcal: 38, p: 0, c: 9.1, f: 0, shopId: null, store: 'pantry', packSize: 150, packUnit: 'g', packLabel: '1 gói 150g', packPrice: 7500, isPantry: true, estimated: false, img: '../assets/images/items/shop_cornstarch.webp' },
  { id: 'bot_nang', name: 'Bột năng', cat: 'Đồ khô & Gia vị', macroRole: 'fixed', baseQty: 10, baseUnit: 'g', kcal: 36, p: 0, c: 8.9, f: 0, shopId: null, store: 'pantry', packSize: 400, packUnit: 'g', packLabel: '1 gói 400g', packPrice: 19500, isPantry: true, estimated: false, img: '../assets/images/items/shop_tapioca_starch.webp' },
  { id: 'chanh_tuoi', name: 'Chanh tươi', cat: 'Đồ khô & Gia vị', macroRole: 'fixed', baseQty: 1, baseUnit: 'quả', kcal: 12, p: 0.3, c: 4, f: 0.1, shopId: null, store: 'pantry', packSize: 5, packUnit: 'quả', packLabel: '1 túi 5 quả', packPrice: 12000, isPantry: true, estimated: false, img: '../assets/images/items/shop_fresh_lime.webp' }
];

const FOOD_MAP = Object.fromEntries(FOOD_DATABASE.map((f) => [f.id, f]));

function foodEntry(foodId, qty, customName) {
  const f = FOOD_MAP[foodId];
  const r = qty / f.baseQty;
  return {
    foodId,
    qty,
    name: customName,
    kcal: +(f.kcal * r).toFixed(1),
    p: +(f.p * r).toFixed(1),
    c: +(f.c * r).toFixed(1),
    f: +(f.f * r).toFixed(1)
  };
}

function fmtPackLabel(packs, packLabel) {
  if (packs <= 1) return packLabel;
  return `${packs} x ${packLabel.replace(/^1\s+/, '')}`;
}

/* ==========================================================================
   Tự động sinh danh sách đi chợ zero-waste từ thực đơn từng bộ (1 nguồn sự thật)
   ========================================================================== */
function buildMenuShoppingItems(mealPlan, options = {}) {
  const foodMap = options.foodMap || FOOD_MAP;
  const dayIds = options.dayIds || DAY_IDS;
  const stores = options.stores || BASE_STORES;
  const shoppingTrips = Array.isArray(options.shoppingTrips) && options.shoppingTrips.length > 0
    ? options.shoppingTrips
    : BASE_SHOPPING_TRIPS;
  const storeMap = Object.fromEntries(stores.map((s) => [s.id, s]));

  const byFood = new Map();
  const mealTitlesByFood = new Map();

  for (const day of mealPlan) {
    for (const meal of day.meals) {
      for (const item of meal.items) {
        const food = foodMap[item.foodId];
        if (!food || food.isPantry) continue;

        const ratio = food.buyRatio || 1;
        const buyQty = Math.round(item.qty * ratio);
        if (!byFood.has(food.id)) {
          byFood.set(food.id, {});
          mealTitlesByFood.set(food.id, new Set());
        }
        const usage = byFood.get(food.id);
        usage[day.id] = (usage[day.id] || 0) + buyQty;
        mealTitlesByFood.get(food.id).add(`${meal.type} ${day.short}`);
      }
    }
  }

  const orderCat = options.categories || FOOD_CATEGORIES.filter((c) => c !== 'Đồ khô & Gia vị');
  const items = [];

  for (const [foodId, dayUsage] of byFood.entries()) {
    const food = foodMap[foodId];
    const days = dayIds.filter((d) => (dayUsage[d] || 0) > 0);
    const totalNeed = days.reduce((s, d) => s + dayUsage[d], 0);
    const storeObj = storeMap[food.store];
    const isMarket = storeObj ? !!storeObj.isLooseWeight : food.store === 'market';
    const hasShellRatio = !!(food.buyRatio && food.buyRatio > 1.01);
    const shellSuffix = hasShellRatio ? ' (cả vỏ)' : '';
    const unitSpacer = food.packUnit === 'g' || food.packUnit === 'ml' ? '' : ' ';
    const packs = isMarket ? +(totalNeed / food.packSize).toFixed(2) : Math.ceil(totalNeed / food.packSize);
    const totalPrice = isMarket
      ? Math.round((totalNeed / food.packSize) * food.packPrice)
      : packs * food.packPrice;
    const weekQtyLabel = isMarket
      ? `${totalNeed}${unitSpacer}${food.packUnit}${shellSuffix}`
      : fmtPackLabel(packs, food.packLabel);
    const usedIn = [...mealTitlesByFood.get(foodId)].slice(0, 6).join(', ');
    const tripSummary = shoppingTrips.length === 1
      ? `mua gọn trong ${shoppingTrips[0].label}`
      : `tự chia theo ${shoppingTrips.length} đợt đi chợ`;
    const packNote = isMarket
      ? `Mua cân lẻ tại ${storeObj ? storeObj.short : 'chợ'} vừa đủ ${weekQtyLabel} — không giới hạn theo pack`
      : packs === 1
        ? `Mua trọn ${food.packLabel} — đủ dùng gọn trong tuần`
        : `Tổng ${packs} pack (${totalNeed}${unitSpacer}${food.packUnit}) — ${tripSummary}`;
    const lines = [
      packNote,
      `Dùng cho: ${usedIn}${mealTitlesByFood.get(foodId).size > 6 ? '…' : ''}`
    ];

    items.push({
      id: food.shopId || food.id,
      foodId: food.id,
      cat: food.cat,
      store: food.store,
      name: food.name,
      img: food.img === '' ? '' : (food.img || '../assets/images/items/shop_pantry_staples.webp'),
      week: { qty: weekQtyLabel, price: totalPrice },
      packSize: food.packSize,
      packUnit: food.packUnit,
      packLabel: food.packLabel,
      packPrice: food.packPrice,
      hasShellRatio,
      dayUsage,
      days,
      lines
    });
  }

  items.sort((a, b) => {
    const ca = orderCat.indexOf(a.cat);
    const cb = orderCat.indexOf(b.cat);
    if (ca !== cb) return (ca === -1 ? 999 : ca) - (cb === -1 ? 999 : cb);
    return a.name.localeCompare(b.name, 'vi');
  });

  return items;
}

/* ==========================================================================
   MacroEngine — Mục tiêu Calo & Đạm ưu tiên, tự cân bằng Carb/Fat theo nhóm
   ========================================================================== */
const MacroEngine = (() => {
  const MIN_KCAL = 1000;
  const MAX_KCAL = 4500;
  const MIN_P = 40;
  const MAX_P = 320;
  const MAX_PROTEIN_SHARE = 0.70;
  const FAT_IDEAL_SHARE = 0.29;
  const FAT_FLOOR_SHARE = 0.20;
  const FAT_REM_CAP = 0.45;

  const VALID_ROLES = new Set(['protein', 'carb', 'fat', 'dairy', 'fixed']);

  const PRESETS = [
    { id: 'cut', label: 'Giảm mỡ', kcal: 1500, p: 130 },
    { id: 'default', label: 'Mặc định', kcal: TARGETS.kcal, p: TARGETS.p },
    { id: 'recomp', label: 'Tăng cơ nhẹ', kcal: 2000, p: 155 },
    { id: 'bulk', label: 'Tăng cân sạch', kcal: 2400, p: 175 }
  ];

  function validateMacroInput(rawKcal, rawP) {
    const kcal = Math.round(Number(rawKcal));
    const p = Math.round(Number(rawP));
    if (!Number.isFinite(kcal) || kcal < MIN_KCAL || kcal > MAX_KCAL) {
      return {
        ok: false,
        kcal: Number.isFinite(kcal) ? kcal : TARGETS.kcal,
        p: Number.isFinite(p) ? p : TARGETS.p,
        maxP: Math.floor((Math.min(MAX_KCAL, Math.max(MIN_KCAL, kcal || TARGETS.kcal)) * MAX_PROTEIN_SHARE) / 4),
        error: `Tổng Calo phải nằm trong khoảng ${MIN_KCAL.toLocaleString('vi-VN')} – ${MAX_KCAL.toLocaleString('vi-VN')} kcal/ngày.`
      };
    }
    const maxP = Math.min(MAX_P, Math.floor((kcal * MAX_PROTEIN_SHARE) / 4));
    if (!Number.isFinite(p) || p < MIN_P || p > MAX_P) {
      return {
        ok: false,
        kcal,
        p: Number.isFinite(p) ? p : TARGETS.p,
        maxP,
        error: `Lượng Đạm phải nằm trong khoảng ${MIN_P} – ${MAX_P}g/ngày.`
      };
    }
    if (p * 4 > kcal * MAX_PROTEIN_SHARE) {
      return {
        ok: false,
        kcal,
        p,
        maxP,
        error: `Mức Đạm tối đa cho ${kcal.toLocaleString('vi-VN')} kcal là ${maxP}g.`
      };
    }
    return { ok: true, kcal, p, maxP };
  }

  function computeAutoMacroTargets(rawKcal, rawP) {
    const v = validateMacroInput(rawKcal, rawP);
    if (!v.ok) {
      return { valid: false, error: v.error, kcal: v.kcal, p: v.p, maxP: v.maxP };
    }
    const { kcal, p, maxP } = v;
    const remKcal = kcal - p * 4;
    const fatFloorKcal = kcal * FAT_FLOOR_SHARE;
    const fatIdealKcal = kcal * FAT_IDEAL_SHARE;
    const fatKcal = Math.max(fatFloorKcal, Math.min(fatIdealKcal, remKcal * FAT_REM_CAP));
    const f = Math.max(15, Math.round(fatKcal / 9));
    const c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4));
    const pPct = Math.round(((p * 4) / kcal) * 100);
    const fPct = Math.round(((f * 9) / kcal) * 100);
    const cPct = Math.max(0, 100 - pPct - fPct);
    return { valid: true, kcal, p, c, f, pPct, cPct, fPct, maxP };
  }

  function getLeverConfig(item, food) {
    const qty = item.qty;
    if (!food) return { role: 'fixed', step: 1, min: qty, max: qty, discrete: true };

    const role = VALID_ROLES.has(food.macroRole) ? food.macroRole : 'fixed';
    const isCountUnit = food.baseUnit !== 'g' && food.baseUnit !== 'ml';

    if (role === 'protein') {
      if (isCountUnit) {
        return { role: 'protein', step: 1, min: 1, max: Math.max(4, Math.round(qty * 2.5)), discrete: true };
      }
      return {
        role: 'protein',
        step: 5,
        min: Math.max(20, Math.round((qty * 0.35) / 5) * 5),
        max: Math.max(qty, Math.round((qty * 2.5) / 5) * 5),
        discrete: false
      };
    }

    if (role === 'fat') {
      if (isCountUnit) {
        return { role: 'fat', step: 1, min: 1, max: Math.max(4, Math.round(qty * 2.5)), discrete: true };
      }
      if (food.baseUnit === 'ml') {
        return {
          role: 'fat',
          step: 1,
          min: Math.min(qty, Math.max(2, Math.round(qty * 0.35))),
          max: Math.max(18, Math.round(qty * 2.5)),
          discrete: false
        };
      }
      if (qty <= 10) {
        return {
          role: 'fat',
          step: 1,
          min: Math.max(1, Math.round(qty * 0.35)),
          max: Math.max(qty, Math.round(qty * 2.5)),
          discrete: false
        };
      }
      if (qty <= 20) {
        return {
          role: 'fat',
          step: 2,
          min: Math.max(2, Math.round((qty * 0.35) / 2) * 2),
          max: Math.max(qty, Math.round((qty * 2.5) / 2) * 2),
          discrete: false
        };
      }
      return {
        role: 'fat',
        step: 5,
        min: Math.max(10, Math.round((qty * 0.35) / 5) * 5),
        max: Math.max(qty, Math.round((qty * 2.5) / 5) * 5),
        discrete: false
      };
    }

    if (role === 'carb') {
      if (isCountUnit) {
        return { role: 'carb', step: 1, min: 1, max: Math.max(3, Math.round(qty * 2.5)), discrete: true };
      }
      if (qty < 15) {
        return { role: 'fixed', step: 1, min: qty, max: qty, discrete: true };
      }
      return {
        role: 'carb',
        step: 5,
        min: Math.max(15, Math.round((qty * 0.35) / 5) * 5),
        max: Math.max(qty, Math.round((qty * 2.5) / 5) * 5),
        discrete: false
      };
    }

    if (role === 'dairy') {
      if (isCountUnit) {
        return { role: 'dairy', step: 1, min: 1, max: Math.max(3, Math.round(qty * 2.0)), discrete: true };
      }
      if (food.baseUnit === 'g') {
        return {
          role: 'dairy',
          step: 50,
          min: Math.min(qty, 100),
          max: Math.max(300, Math.round((qty * 2.0) / 50) * 50),
          discrete: false
        };
      }
      return {
        role: 'dairy',
        step: 10,
        min: Math.max(50, Math.round((qty * 0.5) / 10) * 10),
        max: Math.max(qty, Math.round((qty * 2.0) / 10) * 10),
        discrete: false
      };
    }

    return { role: 'fixed', step: 1, min: qty, max: qty, discrete: true };
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function formatScaledItemName(baseName, baseQty, newQty, food) {
    if (newQty === baseQty || !food) return baseName;

    if (food.buyRatio && food.buyRatio > 1.01) {
      const shellQty = Math.round(newQty * food.buyRatio);
      const re = /\(\d+g\s*thịt\s*~\s*\d+g\s*cả vỏ\)/i;
      if (re.test(baseName)) {
        return baseName.replace(re, `(${newQty}g thịt ~ ${shellQty}g cả vỏ)`);
      }
    }

    const cookedRe = /\(\d+g\s*chín\)/i;
    if (cookedRe.test(baseName)) {
      return baseName.replace(cookedRe, `(${newQty}g chín)`);
    }

    if (
      food.buyRatio &&
      food.buyRatio > 0 &&
      food.buyRatio < 1 &&
      food.baseUnit === 'g' &&
      food.packUnit &&
      Math.abs(newQty * food.buyRatio - Math.round(newQty * food.buyRatio)) < 1e-6
    ) {
      const count = Math.round(newQty * food.buyRatio);
      const label = `(${count} ${food.packUnit} ${newQty}g)`;
      if (/\([^)]*g\)/i.test(baseName)) {
        return baseName.replace(/\([^)]*g\)/i, label);
      }
    }

    if (newQty === food.packSize && food.packUnit === food.baseUnit && food.packLabel) {
      const unitEsc = escapeRegExp(food.baseUnit);
      const packRe = new RegExp(`\\([^)]*${unitEsc}\\)`, 'i');
      if (packRe.test(baseName)) {
        return baseName.replace(packRe, `(${food.packLabel})`);
      }
    }

    const sp = food.baseUnit === 'g' || food.baseUnit === 'ml' ? '' : ' ';
    const replacement = `(${newQty}${sp}${food.baseUnit})`;
    const unitEsc = escapeRegExp(food.baseUnit);
    const exactQtyRe = new RegExp(`\\([^)]*\\b${escapeRegExp(String(baseQty))}\\s*${unitEsc}[^)]*\\)`, 'i');
    if (exactQtyRe.test(baseName)) {
      return baseName.replace(exactQtyRe, replacement);
    }

    const lastParenRe = /\(([^()]+)\)(?!.*\([^()]*\))/;
    const match = baseName.match(lastParenRe);
    if (match && match[1].toLowerCase().includes(food.baseUnit.toLowerCase())) {
      return baseName.replace(lastParenRe, replacement);
    }

    return `${baseName} ${replacement}`;
  }

  function calcTotals(nodes) {
    let kcal = 0;
    let p = 0;
    let c = 0;
    let f = 0;
    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      if (!n.food) continue;
      const r = n.qty / n.food.baseQty;
      kcal += n.food.kcal * r;
      p += n.food.p * r;
      c += n.food.c * r;
      f += n.food.f * r;
    }
    return { kcal, p, c, f };
  }

  function adjustGroup(groupNodes, targetDelta, metricPerUnitFn, weightFn) {
    if (!groupNodes.length || Math.abs(targetDelta) < 0.01) return targetDelta;
    let remaining = targetDelta;

    for (let iter = 0; iter < 4; iter += 1) {
      if (Math.abs(remaining) < 0.01) break;
      const increasing = remaining > 0;
      const active = groupNodes.filter((n) => {
        const m = metricPerUnitFn(n);
        if (m <= 0.0001) return false;
        return increasing ? n.qty < n.cfg.max - 0.001 : n.qty > n.cfg.min + 0.001;
      });
      if (!active.length) break;

      const weights = active.map((n) => Math.max(0.05, weightFn(n)) * Math.max(0.001, metricPerUnitFn(n) * n.food.baseQty));
      const sumW = weights.reduce((s, w) => s + w, 0);
      if (sumW <= 0) break;

      let applied = 0;
      for (let i = 0; i < active.length; i += 1) {
        const n = active[i];
        const share = remaining * (weights[i] / sumW);
        const metricPerUnit = metricPerUnitFn(n);
        const rawDeltaQty = share / metricPerUnit;
        const nextQty = Math.min(n.cfg.max, Math.max(n.cfg.min, n.qty + rawDeltaQty));
        const actualDeltaQty = nextQty - n.qty;
        n.qty = nextQty;
        applied += actualDeltaQty * metricPerUnit;
      }
      remaining -= applied;
      if (Math.abs(applied) < 0.01) break;
    }
    return remaining;
  }

  function resolveFoodMap(foodMapOrList) {
    if (!foodMapOrList) return FOOD_MAP;
    if (Array.isArray(foodMapOrList)) {
      return Object.fromEntries(foodMapOrList.map((f) => [f.id, f]));
    }
    return foodMapOrList;
  }

  function scaleDayMeals(day, target, foodMapOrList) {
    const foodMap = resolveFoodMap(foodMapOrList);
    const nodes = [];
    day.meals.forEach((meal, mealIdx) => {
      meal.items.forEach((item, itemIdx) => {
        const food = foodMap[item.foodId];
        nodes.push({
          mealIdx,
          itemIdx,
          item,
          food,
          cfg: getLeverConfig(item, food),
          qty: item.qty
        });
      });
    });

    const proteinCont = nodes.filter((n) => n.cfg.role === 'protein' && !n.cfg.discrete);
    const proteinAll = nodes.filter((n) => n.cfg.role === 'protein');
    const fatNodes = nodes.filter((n) => n.cfg.role === 'fat');
    const carbCont = nodes.filter((n) => n.cfg.role === 'carb' && !n.cfg.discrete);
    const carbAll = nodes.filter((n) => n.cfg.role === 'carb');
    const dairyNodes = nodes.filter((n) => n.cfg.role === 'dairy');

    const pMetric = (n) => n.food.p / n.food.baseQty;
    const fMetric = (n) => n.food.f / n.food.baseQty;
    const kMetric = (n) => n.food.kcal / n.food.baseQty;

    for (let outer = 0; outer < 3; outer += 1) {
      // 1. Protein pass (prefer lean/fatty weighting when fat deviates)
      let tot = calcTotals(nodes);
      const deltaP = target.p - tot.p;
      const fatExcess = tot.f - target.f;
      const pWeight = (n) => {
        const ratio = n.food.p > 0 ? n.food.f / n.food.p : 0;
        if (deltaP > 0 && fatExcess > 3) return 1 / (1 + ratio * 1.8);
        if (deltaP < 0 && fatExcess > 3) return 1 + ratio * 1.5;
        return 1;
      };
      const remP = adjustGroup(proteinCont, deltaP, pMetric, pWeight);
      if (Math.abs(remP) > 4) {
        adjustGroup(proteinAll, remP, pMetric, pWeight);
      }

      // 2. Fat pass
      tot = calcTotals(nodes);
      adjustGroup(fatNodes, target.f - tot.f, fMetric, () => 1);

      // 3. Carb / Calorie pass
      tot = calcTotals(nodes);
      let remK = adjustGroup(carbCont, target.kcal - tot.kcal, kMetric, () => 1);
      if (Math.abs(remK) > 90) {
        remK = adjustGroup(carbAll, remK, kMetric, () => 1);
      }
      if (Math.abs(remK) > 40 && dairyNodes.length) {
        adjustGroup(dairyNodes, remK, kMetric, () => 1);
      }
    }

    // Round all adjustable nodes to practical culinary increments
    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      if (n.cfg.role === 'fixed') continue;
      const rounded = Math.round(n.qty / n.cfg.step) * n.cfg.step;
      n.qty = Math.min(n.cfg.max, Math.max(n.cfg.min, rounded));
    }

    // Discrete post-rounding polish: Protein (up to 6 steps)
    for (let step = 0; step < 6; step += 1) {
      const tot = calcTotals(nodes);
      const errP = Math.abs(tot.p - target.p);
      if (errP <= 1.5) break;
      const dir = target.p > tot.p ? 1 : -1;
      let bestNode = null;
      let bestErr = errP;
      for (const n of proteinCont) {
        const next = n.qty + dir * n.cfg.step;
        if (next < n.cfg.min || next > n.cfg.max) continue;
        const candP = tot.p + dir * n.cfg.step * pMetric(n);
        const candErr = Math.abs(candP - target.p);
        if (candErr < bestErr - 0.05) {
          bestErr = candErr;
          bestNode = n;
        }
      }
      if (!bestNode) break;
      bestNode.qty += dir * bestNode.cfg.step;
    }

    // Discrete post-rounding polish: Fat (up to 6 steps)
    for (let step = 0; step < 6; step += 1) {
      const tot = calcTotals(nodes);
      const errF = Math.abs(tot.f - target.f);
      const errK = Math.abs(tot.kcal - target.kcal);
      if (errF <= 1.5) break;
      const dir = target.f > tot.f ? 1 : -1;
      let bestNode = null;
      let bestErr = errF;
      for (const n of fatNodes) {
        const next = n.qty + dir * n.cfg.step;
        if (next < n.cfg.min || next > n.cfg.max) continue;
        const candF = tot.f + dir * n.cfg.step * fMetric(n);
        const candK = tot.kcal + dir * n.cfg.step * kMetric(n);
        const candErrF = Math.abs(candF - target.f);
        const candErrK = Math.abs(candK - target.kcal);
        if (candErrF < bestErr - 0.05 && candErrK <= errK + 40) {
          bestErr = candErrF;
          bestNode = n;
        }
      }
      if (!bestNode) break;
      bestNode.qty += dir * bestNode.cfg.step;
    }

    // Discrete post-rounding polish: Carb / Calories (up to 12 steps)
    for (let step = 0; step < 12; step += 1) {
      const tot = calcTotals(nodes);
      const errK = Math.abs(tot.kcal - target.kcal);
      if (errK <= 10) break;
      const dir = target.kcal > tot.kcal ? 1 : -1;
      let bestNode = null;
      let bestErr = errK;
      for (const n of carbCont) {
        const next = n.qty + dir * n.cfg.step;
        if (next < n.cfg.min || next > n.cfg.max) continue;
        const candK = tot.kcal + dir * n.cfg.step * kMetric(n);
        const candErr = Math.abs(candK - target.kcal);
        if (candErr < bestErr - 1) {
          bestErr = candErr;
          bestNode = n;
        }
      }
      if (!bestNode) break;
      bestNode.qty += dir * bestNode.cfg.step;
    }

    // Materialize scaled day
    const nodeMap = new Map();
    for (const n of nodes) nodeMap.set(`${n.mealIdx}:${n.itemIdx}`, n);

    const meals = day.meals.map((meal, mealIdx) => ({
      ...meal,
      items: meal.items.map((item, itemIdx) => {
        const n = nodeMap.get(`${mealIdx}:${itemIdx}`);
        const newQty = n ? n.qty : item.qty;
        const food = n?.food;
        if (!food) return { ...item };
        const r = newQty / food.baseQty;
        return {
          ...item,
          qty: newQty,
          baseQty: item.qty,
          isScaled: newQty !== item.qty,
          name: formatScaledItemName(item.name, item.qty, newQty, food),
          kcal: +(food.kcal * r).toFixed(1),
          p: +(food.p * r).toFixed(1),
          c: +(food.c * r).toFixed(1),
          f: +(food.f * r).toFixed(1)
        };
      })
    }));

    return { ...day, meals };
  }

  function scaleMealPlan(basePlan, target, foodMapOrList) {
    const foodMap = resolveFoodMap(foodMapOrList);
    const mealPlan = basePlan.map((day) => scaleDayMeals(day, target, foodMap));
    const dayCount = Math.max(1, mealPlan.length);
    const actualAvg = mealPlan.reduce((acc, day) => {
      const dt = day.meals.reduce((dm, meal) => {
        const mt = meal.items.reduce((im, it) => ({
          kcal: im.kcal + it.kcal,
          p: im.p + it.p,
          c: im.c + it.c,
          f: im.f + it.f
        }), { kcal: 0, p: 0, c: 0, f: 0 });
        return { kcal: dm.kcal + mt.kcal, p: dm.p + mt.p, c: dm.c + mt.c, f: dm.f + mt.f };
      }, { kcal: 0, p: 0, c: 0, f: 0 });
      return {
        kcal: acc.kcal + dt.kcal / dayCount,
        p: acc.p + dt.p / dayCount,
        c: acc.c + dt.c / dayCount,
        f: acc.f + dt.f / dayCount
      };
    }, { kcal: 0, p: 0, c: 0, f: 0 });

    const isConstrained =
      Math.abs(actualAvg.kcal - target.kcal) > Math.max(60, target.kcal * 0.04) ||
      Math.abs(actualAvg.p - target.p) > Math.max(8, target.p * 0.06);

    return {
      mealPlan,
      actualAvg: {
        kcal: +actualAvg.kcal.toFixed(1),
        p: +actualAvg.p.toFixed(1),
        c: +actualAvg.c.toFixed(1),
        f: +actualAvg.f.toFixed(1)
      },
      isConstrained
    };
  }

  return {
    DEFAULT_TARGETS: TARGETS,
    PRESETS,
    validateMacroInput,
    computeAutoMacroTargets,
    scaleMealPlan,
    formatScaledItemName
  };
})();

const PANTRY_ITEMS = FOOD_DATABASE.filter((f) => f.isPantry);

const STORE_META = Object.freeze({
  all: { id: 'all', label: 'Tất cả nơi mua', short: 'Tất cả', tone: 'neutral', isLooseWeight: false },
  ...Object.fromEntries(BASE_STORES.map((s) => [s.id, s])),
  pantry: { id: 'pantry', label: 'Tủ đồ khô', short: 'Đồ khô', tone: 'purple', isLooseWeight: false }
});

/* ==========================================================================
   4 Bộ Thực Đơn Thuần Việt (không đánh số tuần — chuyển đổi linh hoạt)
   - Mỗi ngày gồm Sáng nhanh + Trưa + Tối
   - Mọi nguyên liệu tươi cộng lại khớp bội số nguyên của pack (zero-waste)
   ========================================================================== */

/* --- BỘ 1: Chuẩn Vị Quen Thuộc (kho cơ bản, công thức đậm sốt thuần vị) --- */
const PLAN_COM_NHA = [
  {
    id: "T2", label: "Thứ 2", short: "T2", tag: "Trứng hấp & Cơm bò đậu cô ve",
    meals: [
      {
        type: "Sáng", title: "Trứng hấp khoai tây cà chua sốt nước tương", method: "Hấp 10'", imgKey: "meal_01",
        items: [
          foodEntry("khoai_tay", 170, "Khoai tây bào sợi (170g)"),
          foodEntry("ca_chua", 100, "Cà chua thái lát (100g)"),
          foodEntry("trung", 2, "Trứng gà hấp mềm (2 quả)"),
          foodEntry("hanh_la", 12, "Hành lá thái nhỏ (12g)"),
          foodEntry("nuoc_tuong", 12, "Nước tương Nhị Ca (12ml)")
        ]
      },
      {
        type: "Trưa", title: "Cơm trứng chiên, ức gà xào cải thìa sốt nước tương", method: "Xào nhanh 12'", imgKey: "meal_15",
        items: [
          foodEntry("uc_ga", 150, "Ức gà thái lát xào mềm (150g)"),
          foodEntry("cai_thia", 150, "Cải thìa xào giòn (150g)"),
          foodEntry("trung", 2, "Trứng gà chiên mềm (2 quả)"),
          foodEntry("com_st25", 140, "Cơm trắng ST25 (140g chín)"),
          foodEntry("nuoc_tuong", 15, "Nước tương Nhị Ca (15ml)"),
          foodEntry("dau_oliu", 8, "Dầu oliu áp chảo (8ml)")
        ]
      },
      {
        type: "Tối", title: "Cơm bò xào đậu cô ve & canh cải thảo", method: "Xào lửa lớn", imgKey: "meal_36",
        items: [
          foodEntry("dui_bo", 200, "Thịt đùi bò nạc thái mỏng (200g)"),
          foodEntry("dau_que", 125, "Đậu cô ve xào giòn (125g)"),
          foodEntry("cai_thao", 125, "Cải thảo nấu canh nóng (125g)"),
          foodEntry("com_st25", 140, "Cơm trắng ST25 (140g chín)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu xào bò (8ml)")
        ]
      }
    ]
  },
  {
    id: "T3", label: "Thứ 3", short: "T3", tag: "Khoai hấp & Gỏi cuốn tôm trứng",
    meals: [
      {
        type: "Sáng", title: "Khoai lang mật nướng NCKD & sữa chua hạt bí", method: "NCKD 15'", imgKey: "meal_05",
        items: [
          foodEntry("khoai_lang", 250, "Khoai lang mật nướng mềm (250g)"),
          foodEntry("sua_chua", 200, "Sữa chua không đường (2 hộp 200g)"),
          foodEntry("hat_bi", 45, "Hạt bí xanh rang (45g)")
        ]
      },
      {
        type: "Trưa", title: "Cá saba sốt cà chua & canh cá basa cải thìa", method: "Sốt chảo + Canh", imgKey: "meal_23",
        items: [
          foodEntry("ca_saba", 125, "Cá saba Na Uy sốt cà chua (125g)"),
          foodEntry("ca_basa", 150, "Cá basa phi lê nấu canh (150g)"),
          foodEntry("ca_chua", 100, "Cà chua làm sốt (100g)"),
          foodEntry("cai_thia", 150, "Cải thìa nấu canh (150g)"),
          foodEntry("hanh_la", 16, "Hành lá rắc canh (16g)"),
          foodEntry("com_st25", 140, "Cơm trắng ST25 (140g chín)"),
          foodEntry("dau_oliu", 7, "Dầu oliu áp chảo cá (7ml)")
        ]
      },
      {
        type: "Tối", title: "Gỏi cuốn tôm trứng chấm mắm chua ngọt", method: "Cuốn tươi 10'", imgKey: "meal_25",
        items: [
          foodEntry("tom_the", 175, "Tôm thẻ luộc bóc vỏ (175g thịt ~ 250g cả vỏ)"),
          foodEntry("trung", 2, "Trứng gà tráng cắt sợi (2 quả)"),
          foodEntry("banh_trang", 45, "Bánh tráng cuốn mè đen (45g)"),
          foodEntry("bun_tuoi", 100, "Bún tươi Ba Khánh (100g)"),
          foodEntry("xa_lach", 75, "Xà lách lô lô xanh (75g)"),
          foodEntry("dua_leo", 125, "Dưa leo thái thanh (125g)"),
          foodEntry("mam_chua_ngot", 25, "Nước mắm chua ngọt (25ml)")
        ]
      }
    ]
  },
  {
    id: "T4", label: "Thứ 4", short: "T4", tag: "Khoai hấp tôm & Gỏi cuốn thịt luộc",
    meals: [
      {
        type: "Sáng", title: "Khoai tây hấp tôm trứng rau quả hỗn hợp", method: "Hấp 15'", imgKey: "meal_04",
        items: [
          foodEntry("khoai_tay", 165, "Khoai tây cắt khối (165g)"),
          foodEntry("rau_cu_3", 250, "Rau quả hỗn hợp Trần Gia (250g)"),
          foodEntry("tom_the", 105, "Tôm thẻ bóc vỏ (105g thịt ~ 150g cả vỏ)"),
          foodEntry("trung", 2, "Trứng gà hấp cùng (2 quả)"),
          foodEntry("hanh_la", 14, "Hành lá (14g)"),
          foodEntry("nuoc_tuong", 12, "Nước tương Nhị Ca (12ml)")
        ]
      },
      {
        type: "Trưa", title: "Má đùi gà rim dầu hào dầu mè & đậu que", method: "Rim bóng 15'", imgKey: "meal_19",
        items: [
          foodEntry("ma_dui_ga", 250, "Má đùi gà bỏ da rim đậm (250g)"),
          foodEntry("dau_que", 125, "Đậu que xào tỏi (125g)"),
          foodEntry("com_st25", 140, "Cơm trắng ST25 (140g chín)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("dau_me", 8, "Dầu mè Meizan (8ml)")
        ]
      },
      {
        type: "Tối", title: "Gỏi cuốn thịt thăn luộc chấm mắm chua ngọt", method: "Luộc + Cuốn", imgKey: "meal_26",
        items: [
          foodEntry("than_lon", 200, "Thịt thăn lợn luộc thái lát (200g)"),
          foodEntry("banh_trang", 45, "Bánh tráng cuốn mè đen (45g)"),
          foodEntry("bun_tuoi", 100, "Bún tươi Ba Khánh (100g)"),
          foodEntry("xa_lach", 75, "Xà lách lô lô xanh (75g)"),
          foodEntry("dua_leo", 125, "Dưa leo giòn (125g)"),
          foodEntry("mam_chua_ngot", 25, "Nước mắm chua ngọt (25ml)")
        ]
      }
    ]
  },
  {
    id: "T5", label: "Thứ 5", short: "T5", tag: "Trứng hấp & Cơm bò xào trứng đậu hũ",
    meals: [
      {
        type: "Sáng", title: "Trứng hấp khoai tây cà chua sốt nước tương", method: "Hấp 10'", imgKey: "meal_01",
        items: [
          foodEntry("khoai_tay", 165, "Khoai tây bào sợi (165g)"),
          foodEntry("ca_chua", 100, "Cà chua thái lát (100g)"),
          foodEntry("trung", 2, "Trứng gà hấp mềm (2 quả)"),
          foodEntry("hanh_la", 14, "Hành lá thái nhỏ (14g)"),
          foodEntry("nuoc_tuong", 12, "Nước tương Nhị Ca (12ml)")
        ]
      },
      {
        type: "Trưa", title: "Sườn cốt lết áp chảo rim tiêu dầu hào", method: "Rim chảo 12'", imgKey: "meal_21",
        items: [
          foodEntry("suon_cot_let", 200, "Sườn cốt lết dần mềm rim tiêu (200g)"),
          foodEntry("sup_lo", 150, "Súp lơ xanh xào dầu hào (150g)"),
          foodEntry("com_st25", 140, "Cơm trắng ST25 (140g chín)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu áp chảo sườn (8ml)"),
          foodEntry("tuong_ot", 8, "Tương ớt Nam Dương (8g)")
        ]
      },
      {
        type: "Tối", title: "Cơm bò xào trứng đậu hũ sốt dầu hào", method: "Chảo sốt sánh", imgKey: "meal_41",
        items: [
          foodEntry("dui_bo", 200, "Thịt đùi bò xào mềm (200g)"),
          foodEntry("dau_hu", 140, "Đậu hũ ta áp chảo vàng (140g)"),
          foodEntry("trung", 2, "Trứng gà đổ tạo khối (2 quả)"),
          foodEntry("com_st25", 140, "Cơm trắng ST25 (140g chín)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("nuoc_tuong", 15, "Nước tương Nhị Ca (15ml)"),
          foodEntry("hanh_la", 14, "Hành lá (14g)")
        ]
      }
    ]
  },
  {
    id: "T6", label: "Thứ 6", short: "T6", tag: "Cá saba sốt cà & Ức gà sốt đậm",
    meals: [
      {
        type: "Sáng", title: "Khoai lang mật nướng NCKD & sữa chua hạt bí", method: "NCKD 15'", imgKey: "meal_05",
        items: [
          foodEntry("khoai_lang", 250, "Khoai lang mật nướng NCKD (250g)"),
          foodEntry("sua_chua", 200, "Sữa chua không đường (2 hộp 200g)"),
          foodEntry("hat_bi", 45, "Hạt bí xanh rang (45g)")
        ]
      },
      {
        type: "Trưa", title: "Cơm trứng chiên, ức gà xào súp lơ sốt nước tương", method: "Xào nhanh", imgKey: "meal_17",
        items: [
          foodEntry("uc_ga", 150, "Ức gà thái lát xào mềm (150g)"),
          foodEntry("sup_lo", 175, "Súp lơ xanh xào giòn (175g)"),
          foodEntry("trung", 2, "Trứng gà chiên mềm (2 quả)"),
          foodEntry("com_st25", 140, "Cơm trắng ST25 (140g chín)"),
          foodEntry("nuoc_tuong", 15, "Nước tương Nhị Ca (15ml)"),
          foodEntry("dau_oliu", 8, "Dầu oliu xào tỏi (8ml)")
        ]
      },
      {
        type: "Tối", title: "Cá saba sốt cà chua & canh cá basa đậu hũ", method: "Sốt chảo + Canh", imgKey: "meal_24",
        items: [
          foodEntry("ca_saba", 125, "Cá saba Na Uy sốt cà (125g)"),
          foodEntry("ca_basa", 150, "Cá basa phi lê nấu canh (150g)"),
          foodEntry("dau_hu", 140, "Đậu hũ ta nấu canh (140g)"),
          foodEntry("ca_chua", 100, "Cà chua nấu sốt & canh (100g)"),
          foodEntry("cai_thao", 125, "Cải thảo nấu canh (125g)"),
          foodEntry("com_st25", 140, "Cơm trắng ST25 (140g chín)"),
          foodEntry("dau_oliu", 7, "Dầu oliu áp chảo cá (7ml)")
        ]
      }
    ]
  },
  {
    id: "T7", label: "Thứ 7", short: "T7", tag: "Bún trộn thịt luộc & Canh tôm",
    meals: [
      {
        type: "Sáng", title: "Trứng ốp la lòng đào sốt cà chua", method: "Áp chảo 5'", imgKey: "meal_06",
        items: [
          foodEntry("trung", 3, "Trứng gà ốp la lòng đào (3 quả)"),
          foodEntry("ca_chua", 100, "Cà chua xào mềm (100g)"),
          foodEntry("hanh_la", 14, "Hành lá thái nhỏ (14g)"),
          foodEntry("tuong_ot", 8, "Tương ớt Nam Dương (8g)"),
          foodEntry("dau_oliu", 6, "Dầu oliu áp chảo (6ml)")
        ]
      },
      {
        type: "Trưa", title: "Bún trộn thịt thăn luộc & rau sống", method: "Luộc + Trộn sốt", imgKey: "meal_29",
        items: [
          foodEntry("than_lon", 200, "Thịt thăn lợn luộc thái lát (200g)"),
          foodEntry("bun_tuoi", 150, "Bún tươi Ba Khánh (150g)"),
          foodEntry("xa_lach", 75, "Xà lách lô lô xanh (75g)"),
          foodEntry("dua_leo", 125, "Dưa leo thái sợi (125g)"),
          foodEntry("mam_chua_ngot", 25, "Nước mắm chua ngọt (25ml)")
        ]
      },
      {
        type: "Tối", title: "Ức gà xào rau quả hỗn hợp & canh tôm cải thảo", method: "Xào + Canh nóng", imgKey: "meal_18",
        items: [
          foodEntry("uc_ga", 200, "Ức gà thái lát xào sốt dầu hào (200g)"),
          foodEntry("rau_cu_3", 250, "Rau quả hỗn hợp Trần Gia (250g)"),
          foodEntry("tom_the", 70, "Tôm thẻ nấu canh ngọt (70g thịt ~ 100g cả vỏ)"),
          foodEntry("cai_thao", 125, "Cải thảo nấu canh (125g)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu xào gà (8ml)"),
          foodEntry("com_st25", 120, "Cơm trắng ST25 (120g chín)")
        ]
      }
    ]
  },
  {
    id: "CN", label: "Chủ nhật", short: "CN", tag: "Sườn nướng cuốn & Má đùi rim",
    meals: [
      {
        type: "Sáng", title: "Trứng luộc lòng đào & súp lơ xanh hấp", method: "Luộc 7'", imgKey: "meal_08",
        items: [
          foodEntry("trung", 2, "Trứng gà luộc lòng đào (2 quả)"),
          foodEntry("sup_lo", 175, "Súp lơ xanh hấp chấm nước tương (175g)"),
          foodEntry("nuoc_tuong", 12, "Nước tương Nhị Ca (12ml)"),
          foodEntry("hanh_la", 16, "Hành lá thái nhỏ (16g)")
        ]
      },
      {
        type: "Trưa", title: "Sườn cốt lết nướng cuốn bánh tráng mè đen", method: "NCKD 15' + Cuốn", imgKey: "meal_22",
        items: [
          foodEntry("suon_cot_let", 200, "Sườn cốt lết nướng sốt dầu hào (200g)"),
          foodEntry("banh_trang", 45, "Bánh tráng cuốn mè đen (45g)"),
          foodEntry("bun_tuoi", 150, "Bún tươi Ba Khánh (150g)"),
          foodEntry("xa_lach", 75, "Xà lách lô lô xanh (75g)"),
          foodEntry("dua_leo", 125, "Dưa leo thái thanh (125g)"),
          foodEntry("mam_chua_ngot", 25, "Nước mắm chua ngọt (25ml)")
        ]
      },
      {
        type: "Tối", title: "Má đùi gà rim tiêu & canh cải thảo trứng", method: "Rim chảo + Canh", imgKey: "meal_20",
        items: [
          foodEntry("ma_dui_ga", 250, "Má đùi gà bỏ da rim tiêu dầu hào (250g)"),
          foodEntry("trung", 1, "Trứng gà nấu canh (1 quả)"),
          foodEntry("cai_thao", 125, "Cải thảo nấu canh ngọt (125g)"),
          foodEntry("com_st25", 140, "Cơm trắng ST25 (140g chín)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("dau_me", 8, "Dầu mè Meizan (8ml)")
        ]
      }
    ]
  }
];

/* --- BỘ 2: Thanh Mát Bún Cuốn (gỏi cuốn, bún trộn, bún sườn chua, bún tôm mọc) --- */
const PLAN_BUN_CUON = [
  {
    id: "T2", label: "Thứ 2", short: "T2", tag: "Gỏi cuốn tôm trứng & Bún trộn",
    meals: [
      {
        type: "Sáng", title: "Trứng hấp khoai tây hành lá ớt bột", method: "Hấp 10'", imgKey: "meal_02",
        items: [
          foodEntry("khoai_tay", 170, "Khoai tây bào sợi (170g)"),
          foodEntry("ca_chua", 100, "Cà chua thái lát (100g)"),
          foodEntry("trung", 3, "Trứng gà hấp mềm (3 quả)"),
          foodEntry("nuoc_tuong", 12, "Nước tương Nhị Ca (12ml)"),
          foodEntry("hanh_la", 14, "Hành lá thái nhỏ (14g)"),
          foodEntry("ot_bot", 3, "Ớt bột Dh Foods (3g)")
        ]
      },
      {
        type: "Trưa", title: "Bún trộn thịt luộc trứng tráng sốt chanh mè", method: "Luộc + Trộn sốt", imgKey: "meal_30",
        items: [
          foodEntry("than_lon", 200, "Thịt heo nạc luộc thái lát (200g)"),
          foodEntry("trung", 2, "Trứng tráng thái sợi (2 quả)"),
          foodEntry("bun_tuoi", 150, "Bún tươi Ba Khánh (150g)"),
          foodEntry("ca_rot", 50, "Cà rốt bào sợi (50g)"),
          foodEntry("bap_cai", 125, "Bắp cải trắng thái mỏng (125g)"),
          foodEntry("cai_thia", 100, "Cải thìa chần mềm (100g)"),
          foodEntry("nuoc_tuong", 20, "Nước tương Nhị Ca (20ml)"),
          foodEntry("tuong_ot", 10, "Tương ớt Nam Dương (10g)"),
          foodEntry("me_trang", 4, "Mè trắng rang Phú Minh Tâm (4g)"),
          foodEntry("chanh_tuoi", 1, "Nước cốt chanh tươi (1 quả)"),
          foodEntry("dau_oliu", 8, "Dầu oliu tráng chảo (8ml)")
        ]
      },
      {
        type: "Tối", title: "Gỏi cuốn tôm trứng chấm mắm chua ngọt", method: "Cuốn tươi 10'", imgKey: "meal_25",
        items: [
          foodEntry("tom_the", 175, "Tôm thẻ luộc bóc vỏ (175g thịt ~ 250g cả vỏ)"),
          foodEntry("trung", 2, "Trứng gà tráng cắt thanh (2 quả)"),
          foodEntry("banh_trang", 45, "Bánh tráng cuốn mè đen (45g)"),
          foodEntry("bun_tuoi", 100, "Bún tươi Ba Khánh (100g)"),
          foodEntry("xa_lach", 75, "Xà lách lô lô xanh (75g)"),
          foodEntry("dua_leo", 125, "Dưa leo thái thanh (125g)"),
          foodEntry("mam_chua_ngot", 25, "Nước mắm chua ngọt (25ml)")
        ]
      }
    ]
  },
  {
    id: "T3", label: "Thứ 3", short: "T3", tag: "Gỏi cuốn cá nướng & Bún cá cay",
    meals: [
      {
        type: "Sáng", title: "Khoai tây hấp tôm trứng rau quả hỗn hợp", method: "Hấp 15'", imgKey: "meal_04",
        items: [
          foodEntry("khoai_tay", 165, "Khoai tây cắt khối (165g)"),
          foodEntry("rau_cu_3", 250, "Rau quả hỗn hợp Trần Gia (250g)"),
          foodEntry("tom_the", 105, "Tôm thẻ tươi (105g thịt ~ 150g cả vỏ)"),
          foodEntry("trung", 2, "Trứng gà hấp mềm (2 quả)"),
          foodEntry("hanh_la", 14, "Hành lá thái nhỏ (14g)"),
          foodEntry("nuoc_tuong", 12, "Nước tương Nhị Ca (12ml)")
        ]
      },
      {
        type: "Trưa", title: "Gỏi cuốn cá basa nướng rau thơm xoài cà rốt", method: "NCKD 15' + Cuốn", imgKey: "meal_28",
        items: [
          foodEntry("ca_basa", 200, "Cá basa nướng NCKD (200g)"),
          foodEntry("xa_lach", 60, "Xà lách lô lô xanh (60g)"),
          foodEntry("tia_to", 60, "Rau thơm các loại (60g)"),
          foodEntry("ca_rot", 50, "Cà rốt thái sợi (50g)"),
          foodEntry("dua_leo", 125, "Dưa leo thái thanh (125g)"),
          foodEntry("xoai", 175, "Xoài keo thái thanh (175g)"),
          foodEntry("banh_trang", 45, "Bánh tráng cuốn mè đen (45g)"),
          foodEntry("mam_chua_ngot", 25, "Nước mắm chua ngọt (25ml)")
        ]
      },
      {
        type: "Tối", title: "Bún cá basa nướng cay lẩu Thái", method: "NCKD + Nước dùng", imgKey: "meal_32",
        items: [
          foodEntry("ca_basa", 250, "Cá basa ướp ớt bột dầu hào nướng (250g)"),
          foodEntry("bun_tuoi", 150, "Bún tươi Ba Khánh (150g)"),
          foodEntry("bap_cai", 125, "Bắp cải trắng thái sợi (125g)"),
          foodEntry("xa_lach", 60, "Xà lách lô lô xanh (60g)"),
          foodEntry("ca_chua", 100, "Cà chua nấu nước dùng (100g)"),
          foodEntry("goi_lau_thai", 40, "Xốt lẩu Thái Chinsu (1/2 gói 40g)"),
          foodEntry("dau_hao", 10, "Dầu hào ướp cá (10g)"),
          foodEntry("ot_bot", 3, "Ớt bột Dh Foods (3g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu phết cá nướng (8ml)")
        ]
      }
    ]
  },
  {
    id: "T4", label: "Thứ 4", short: "T4", tag: "Bún sườn chua & Canh rong biển",
    meals: [
      {
        type: "Sáng", title: "Trứng hấp khoai tây sốt nước tương", method: "Hấp 10'", imgKey: "meal_03",
        items: [
          foodEntry("khoai_tay", 165, "Khoai tây bào sợi (165g)"),
          foodEntry("trung", 3, "Trứng gà hấp mềm (3 quả)"),
          foodEntry("hanh_la", 14, "Hành lá thái nhỏ (14g)"),
          foodEntry("nuoc_tuong", 12, "Nước tương Nhị Ca (12ml)")
        ]
      },
      {
        type: "Trưa", title: "Bún sườn non nấu chua cà chua súp lơ", method: "Hầm nhanh 25'", imgKey: "meal_33",
        items: [
          foodEntry("suon_non", 200, "Sườn non heo hầm mềm (200g)"),
          foodEntry("bun_tuoi", 150, "Bún tươi Ba Khánh (150g)"),
          foodEntry("ca_chua", 100, "Cà chua nấu vị chua dịu (100g)"),
          foodEntry("ca_rot", 100, "Cà rốt tỉa hoa (100g)"),
          foodEntry("sup_lo", 250, "Súp lơ xanh chần giòn (250g)"),
          foodEntry("hanh_la", 14, "Hành lá (14g)"),
          foodEntry("dau_oliu", 6, "Dầu oliu xào cà chua (6ml)")
        ]
      },
      {
        type: "Tối", title: "Canh tôm trứng nấm rong biển ăn kèm bún", method: "Nấu canh 10'", imgKey: "meal_47",
        items: [
          foodEntry("tom_the", 175, "Tôm thẻ bóc vỏ (175g thịt ~ 250g cả vỏ)"),
          foodEntry("trung", 2, "Trứng gà đánh vân canh (2 quả)"),
          foodEntry("nam_hai_san", 75, "Nấm hải sản tươi (75g)"),
          foodEntry("rong_bien", 10, "Rong biển Bình Minh (10g)"),
          foodEntry("bun_tuoi", 200, "Bún tươi Ba Khánh (200g)"),
          foodEntry("hanh_la", 14, "Hành lá (14g)"),
          foodEntry("dau_oliu", 5, "Dầu oliu xào tôm (5ml)")
        ]
      }
    ]
  },
  {
    id: "T5", label: "Thứ 5", short: "T5", tag: "Bún tôm mọc tự xay & Gỏi cuốn",
    meals: [
      {
        type: "Sáng", title: "Sữa chua không đường, trứng luộc & hạt bí xanh", method: "Ăn liền", imgKey: "meal_13",
        items: [
          foodEntry("sua_chua", 200, "Sữa chua không đường (2 hộp 200g)"),
          foodEntry("hat_bi", 50, "Hạt bí xanh rang (50g)"),
          foodEntry("trung", 2, "Trứng gà luộc lòng đào (2 quả)")
        ]
      },
      {
        type: "Trưa", title: "Bún tôm mọc thịt thăn tự xay nấm hải sản", method: "Xay viên + Nước dùng", imgKey: "meal_34",
        items: [
          foodEntry("tom_the", 140, "Tôm thẻ tươi (140g thịt ~ 200g cả vỏ)"),
          foodEntry("than_lon", 200, "Thịt thăn lợn tự xay vo viên (200g)"),
          foodEntry("bot_bap", 8, "Bột bắp tạo độ dẻo viên (8g)"),
          foodEntry("nam_hai_san", 75, "Nấm hải sản (75g)"),
          foodEntry("cai_thao", 250, "Cải thảo ngọt nước (250g)"),
          foodEntry("ca_chua", 100, "Cà chua tạo màu (100g)"),
          foodEntry("bun_tuoi", 150, "Bún tươi Ba Khánh (150g)"),
          foodEntry("hanh_la", 14, "Hành lá (14g)")
        ]
      },
      {
        type: "Tối", title: "Gỏi cuốn thịt thăn luộc & rau thơm", method: "Cuốn tươi 10'", imgKey: "meal_27",
        items: [
          foodEntry("than_lon", 200, "Thịt thăn lợn luộc thái lát (200g)"),
          foodEntry("trung", 2, "Trứng tráng thái sợi (2 quả)"),
          foodEntry("banh_trang", 45, "Bánh tráng cuốn mè đen (45g)"),
          foodEntry("xa_lach", 45, "Xà lách lô lô xanh (45g)"),
          foodEntry("tia_to", 80, "Rau thơm các loại (80g)"),
          foodEntry("dua_leo", 125, "Dưa leo (125g)"),
          foodEntry("mam_chua_ngot", 25, "Nước mắm chua ngọt (25ml)")
        ]
      }
    ]
  },
  {
    id: "T6", label: "Thứ 6", short: "T6", tag: "Bún cá nướng cay & Bún sườn chua",
    meals: [
      {
        type: "Sáng", title: "Trứng ốp la lòng đào & dưa leo", method: "Áp chảo 5'", imgKey: "meal_07",
        items: [
          foodEntry("trung", 3, "Trứng gà ốp la lòng đào (3 quả)"),
          foodEntry("dua_leo", 125, "Dưa leo ăn kèm (125g)"),
          foodEntry("tuong_ot", 10, "Tương ớt Nam Dương (10g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu áp chảo (8ml)")
        ]
      },
      {
        type: "Trưa", title: "Bún cá basa nướng cay lẩu Thái", method: "NCKD 15' + Nấu canh", imgKey: "meal_32",
        items: [
          foodEntry("ca_basa", 250, "Cá basa nướng ớt bột dầu hào (250g)"),
          foodEntry("bun_tuoi", 200, "Bún tươi Ba Khánh (200g)"),
          foodEntry("bap_cai", 125, "Bắp cải trắng thái mỏng (125g)"),
          foodEntry("cai_thia", 100, "Cải thìa chần (100g)"),
          foodEntry("goi_lau_thai", 40, "Xốt lẩu Thái Chinsu (1/2 gói 40g)"),
          foodEntry("dau_hao", 10, "Dầu hào ướp cá (10g)"),
          foodEntry("ot_bot", 3, "Ớt bột Dh Foods (3g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu phết cá nướng (8ml)")
        ]
      },
      {
        type: "Tối", title: "Bún sườn non nấu chua cà chua súp lơ", method: "Hầm mềm 25'", imgKey: "meal_33",
        items: [
          foodEntry("suon_non", 200, "Sườn non hầm mềm (200g)"),
          foodEntry("bun_tuoi", 150, "Bún tươi Ba Khánh (150g)"),
          foodEntry("ca_chua", 100, "Cà chua nấu vị chua dịu (100g)"),
          foodEntry("ca_rot", 100, "Cà rốt (100g)"),
          foodEntry("sup_lo", 250, "Súp lơ xanh (250g)"),
          foodEntry("hanh_la", 16, "Hành lá (16g)"),
          foodEntry("dau_oliu", 6, "Dầu oliu xào cà chua (6ml)")
        ]
      }
    ]
  },
  {
    id: "T7", label: "Thứ 7", short: "T7", tag: "Bún tôm mọc & Gỏi cuốn cá nướng",
    meals: [
      {
        type: "Sáng", title: "Trứng luộc lòng đào chấm nước tương", method: "Luộc 7'", imgKey: "meal_09",
        items: [
          foodEntry("trung", 3, "Trứng gà luộc lòng đào (3 quả)"),
          foodEntry("nuoc_tuong", 12, "Nước tương Nhị Ca (12ml)")
        ]
      },
      {
        type: "Trưa", title: "Bún tôm mọc thịt thăn tự xay & cải thảo", method: "Nước dùng ngọt", imgKey: "meal_34",
        items: [
          foodEntry("tom_the", 105, "Tôm thẻ tươi (105g thịt ~ 150g cả vỏ)"),
          foodEntry("than_lon", 200, "Thịt thăn lợn xay vo viên (200g)"),
          foodEntry("bot_bap", 8, "Bột bắp kết dính viên (8g)"),
          foodEntry("cai_thao", 250, "Cải thảo ngọt nước (250g)"),
          foodEntry("rau_cu_3", 250, "Rau quả hỗn hợp Trần Gia (250g)"),
          foodEntry("bun_tuoi", 150, "Bún tươi Ba Khánh (150g)"),
          foodEntry("bap_cai", 125, "Bắp cải trắng (125g)"),
          foodEntry("cai_thia", 100, "Cải thìa (100g)")
        ]
      },
      {
        type: "Tối", title: "Gỏi cuốn cá basa nướng rau thơm xoài cà rốt", method: "NCKD 15' + Cuốn", imgKey: "meal_28",
        items: [
          foodEntry("ca_basa", 200, "Cá basa nướng NCKD (200g)"),
          foodEntry("banh_trang", 45, "Bánh tráng cuốn mè đen (45g)"),
          foodEntry("xa_lach", 60, "Xà lách lô lô xanh (60g)"),
          foodEntry("tia_to", 60, "Rau thơm các loại (60g)"),
          foodEntry("xoai", 175, "Xoài keo thái thanh (175g)"),
          foodEntry("mam_chua_ngot", 25, "Nước mắm chua ngọt (25ml)")
        ]
      }
    ]
  },
  {
    id: "CN", label: "Chủ nhật", short: "CN", tag: "Canh rong biển & Bún trộn sốt mè",
    meals: [
      {
        type: "Sáng", title: "Sữa chua không đường & hạt bí xanh", method: "Ăn liền", imgKey: "meal_14",
        items: [
          foodEntry("sua_chua", 200, "Sữa chua không đường (2 hộp 200g)"),
          foodEntry("hat_bi", 60, "Hạt bí xanh rang (60g)")
        ]
      },
      {
        type: "Trưa", title: "Bún trộn tôm luộc trứng tráng sốt chanh mè", method: "Luộc + Trộn sốt", imgKey: "meal_31",
        items: [
          foodEntry("tom_the", 175, "Tôm thẻ luộc bóc vỏ (175g thịt ~ 250g cả vỏ)"),
          foodEntry("trung", 3, "Trứng tráng thái sợi (3 quả)"),
          foodEntry("bun_tuoi", 100, "Bún tươi Ba Khánh (100g)"),
          foodEntry("nuoc_tuong", 20, "Nước tương Nhị Ca (20ml)"),
          foodEntry("tuong_ot", 10, "Tương ớt Nam Dương (10g)"),
          foodEntry("me_trang", 4, "Mè trắng rang Phú Minh Tâm (4g)"),
          foodEntry("chanh_tuoi", 1, "Nước cốt chanh (1 quả)"),
          foodEntry("dau_oliu", 8, "Dầu oliu tráng chảo (8ml)")
        ]
      },
      {
        type: "Tối", title: "Canh tôm trứng rong biển ăn kèm cơm", method: "Nấu canh 10'", imgKey: "meal_47",
        items: [
          foodEntry("tom_the", 175, "Tôm thẻ tươi (175g thịt ~ 250g cả vỏ)"),
          foodEntry("trung", 3, "Trứng gà đánh vân (3 quả)"),
          foodEntry("rong_bien", 10, "Rong biển Bình Minh (10g)"),
          foodEntry("com_st25", 120, "Cơm trắng ST25 (120g chín)"),
          foodEntry("dau_oliu", 5, "Dầu oliu xào tôm (5ml)")
        ]
      }
    ]
  }
];

/* --- BỘ 3: Đậm Đà Cơm Chảo (bánh bao bò, bánh đa kim chi, bò viên tự xay, cơm rang nấm) --- */
const PLAN_COM_BO = [
  {
    id: "T2", label: "Thứ 2", short: "T2", tag: "Bánh bao bò trứng & Bánh đa kim chi",
    meals: [
      {
        type: "Sáng", title: "Bánh bao kẹp bò lát trứng ốp la", method: "Hấp + Áp chảo 8'", imgKey: "meal_10",
        items: [
          foodEntry("banh_bao_khong", 1, "Bánh bao không nhân Thọ Phát (1 cái)"),
          foodEntry("dui_bo", 100, "Thịt bò lát áp chảo (100g)"),
          foodEntry("trung", 1, "Trứng gà ốp la (1 quả)"),
          foodEntry("xa_lach", 75, "Xà lách lô lô xanh (75g)"),
          foodEntry("ca_chua", 100, "Cà chua thái lát (100g)"),
          foodEntry("hanh_la", 12, "Hành lá (12g)"),
          foodEntry("tuong_ot", 8, "Tương ớt Nam Dương (8g)"),
          foodEntry("dau_oliu", 5, "Dầu oliu áp chảo (5ml)")
        ]
      },
      {
        type: "Trưa", title: "Bánh đa bò xào kim chi đậm vị", method: "Xào lửa lớn 10'", imgKey: "meal_35",
        items: [
          foodEntry("banh_da", 100, "Bánh đa khô Vifon ngâm mềm (100g)"),
          foodEntry("dui_bo", 200, "Thịt đùi bò xào mềm (200g)"),
          foodEntry("kim_chi", 125, "Kim chi cải thảo Bibigo (125g)"),
          foodEntry("dau_hao", 12, "Dầu hào Maggi (12g)"),
          foodEntry("dau_oliu", 7, "Dầu oliu xào bò (7ml)")
        ]
      },
      {
        type: "Tối", title: "Cơm bò xào đậu cô ve giòn ngọt", method: "Xào nhanh 10'", imgKey: "meal_36",
        items: [
          foodEntry("dui_bo", 200, "Thịt đùi bò xào tỏi (200g)"),
          foodEntry("dau_que", 125, "Đậu cô ve xào giòn (125g)"),
          foodEntry("com_st25", 90, "Cơm trắng ST25 (90g chín)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("dau_oliu", 7, "Dầu oliu xào bò (7ml)")
        ]
      }
    ]
  },
  {
    id: "T3", label: "Thứ 3", short: "T3", tag: "Trứng hấp khoai & Cơm bò xí muội",
    meals: [
      {
        type: "Sáng", title: "Trứng hấp khoai tây sốt nước tương", method: "Hấp 10'", imgKey: "meal_03",
        items: [
          foodEntry("khoai_tay", 250, "Khoai tây bào sợi (250g)"),
          foodEntry("trung", 2, "Trứng gà hấp mềm (2 quả)"),
          foodEntry("hanh_la", 12, "Hành lá (12g)"),
          foodEntry("nuoc_tuong", 12, "Nước tương Nhị Ca (12ml)")
        ]
      },
      {
        type: "Trưa", title: "Cơm bò xào tương ớt xí muội & cải thìa", method: "Rim sốt sánh 12'", imgKey: "meal_37",
        items: [
          foodEntry("dui_bo", 200, "Thịt bò thái lát xào mềm (200g)"),
          foodEntry("sot_xi_muoi", 20, "Tương ớt xí muội Cholimex (20g)"),
          foodEntry("cai_thia", 150, "Cải thìa xào tỏi (150g)"),
          foodEntry("com_st25", 90, "Cơm trắng ST25 (90g chín)"),
          foodEntry("dau_oliu", 7, "Dầu oliu xào bò (7ml)")
        ]
      },
      {
        type: "Tối", title: "Cơm mướp hương xào tôm nấm & trứng ốp la", method: "Xào sốt bột bắp", imgKey: "meal_39",
        items: [
          foodEntry("tom_the", 175, "Tôm thẻ xào ngọt (175g thịt ~ 250g cả vỏ)"),
          foodEntry("muop_huong", 200, "Mướp hương cắt khúc (200g)"),
          foodEntry("nam_hai_san", 75, "Nấm hải sản tươi (75g)"),
          foodEntry("trung", 2, "Trứng gà ốp la (2 quả)"),
          foodEntry("com_st25", 100, "Cơm trắng ST25 (100g chín)"),
          foodEntry("bot_bap", 8, "Bột bắp tạo độ sánh (8g)"),
          foodEntry("nuoc_tuong", 15, "Nước tương Nhị Ca (15ml)"),
          foodEntry("dau_oliu", 8, "Dầu oliu xào tôm (8ml)")
        ]
      }
    ]
  },
  {
    id: "T4", label: "Thứ 4", short: "T4", tag: "Bánh bao sáng & Bún bò viên tự xay",
    meals: [
      {
        type: "Sáng", title: "Bánh bao kẹp bò lát trứng ốp la", method: "Hấp + Áp chảo 8'", imgKey: "meal_10",
        items: [
          foodEntry("banh_bao_khong", 1, "Bánh bao không nhân Thọ Phát (1 cái)"),
          foodEntry("dui_bo", 100, "Thịt bò lát áp chảo (100g)"),
          foodEntry("trung", 1, "Trứng gà ốp la (1 quả)"),
          foodEntry("xa_lach", 75, "Xà lách lô lô xanh (75g)"),
          foodEntry("ca_chua", 100, "Cà chua thái lát (100g)"),
          foodEntry("hanh_la", 12, "Hành lá (12g)"),
          foodEntry("tuong_ot", 8, "Tương ớt Nam Dương (8g)"),
          foodEntry("dau_oliu", 5, "Dầu oliu áp chảo (5ml)")
        ]
      },
      {
        type: "Trưa", title: "Cơm kim chi xào bò dưa leo cải thìa", method: "Xào lửa lớn", imgKey: "meal_38",
        items: [
          foodEntry("dui_bo", 200, "Thịt đùi bò xào kim chi (200g)"),
          foodEntry("kim_chi", 125, "Kim chi cải thảo Bibigo (125g)"),
          foodEntry("cai_thia", 150, "Cải thìa xào giòn (150g)"),
          foodEntry("dua_leo", 250, "Dưa leo ăn kèm giải ngán (250g)"),
          foodEntry("com_st25", 95, "Cơm trắng ST25 (95g chín)"),
          foodEntry("dau_me", 6, "Dầu mè Meizan (6ml)"),
          foodEntry("dau_oliu", 8, "Dầu oliu xào kim chi (8ml)")
        ]
      },
      {
        type: "Tối", title: "Bún bò viên tự xay đậu hũ hành lá cà chua", method: "Xay viên + Nước dùng", imgKey: "meal_42",
        items: [
          foodEntry("dui_bo", 150, "Thịt đùi bò nạc xay lạnh vo viên (150g)"),
          foodEntry("bot_nang", 8, "Bột năng tạo độ dai bò viên (8g)"),
          foodEntry("dau_hu", 200, "Đậu hũ ta cắt khối (200g)"),
          foodEntry("bun_tuoi", 250, "Bún tươi Ba Khánh (250g)"),
          foodEntry("ca_chua", 100, "Cà chua nấu nước dùng (100g)"),
          foodEntry("hanh_la", 12, "Hành lá thái nhỏ (12g)")
        ]
      }
    ]
  },
  {
    id: "T5", label: "Thứ 5", short: "T5", tag: "Cơm rang bò nấm & Bò xào đậu hũ",
    meals: [
      {
        type: "Sáng", title: "Bánh bao hấp, trứng luộc & sữa chua hạt bí", method: "Hấp 5'", imgKey: "meal_11",
        items: [
          foodEntry("banh_bao_khong", 2, "Bánh bao không nhân Thọ Phát (2 cái)"),
          foodEntry("trung", 1, "Trứng gà luộc lòng đào (1 quả)"),
          foodEntry("sua_chua", 200, "Sữa chua không đường (2 hộp 200g)"),
          foodEntry("hat_bi", 60, "Hạt bí xanh rang (60g)")
        ]
      },
      {
        type: "Trưa", title: "Cơm rang bò nấm mỡ xà lách trứng", method: "Rang lửa lớn 12'", imgKey: "meal_40",
        items: [
          foodEntry("dui_bo", 200, "Thịt bò cắt mỏng xào thơm (200g)"),
          foodEntry("nam_mo", 75, "Nấm mỡ trắng Yoshimoto (75g)"),
          foodEntry("trung", 2, "Trứng gà rang áo cơm (2 quả)"),
          foodEntry("xa_lach", 75, "Xà lách lô lô xanh (75g)"),
          foodEntry("com_st25", 95, "Cơm trắng ST25 nguội (95g chín)"),
          foodEntry("nuoc_tuong", 15, "Nước tương Nhị Ca (15ml)"),
          foodEntry("dau_oliu", 8, "Dầu oliu rang cơm (8ml)")
        ]
      },
      {
        type: "Tối", title: "Cơm bò xào trứng đậu hũ sốt bột năng", method: "Chảo sốt sánh", imgKey: "meal_41",
        items: [
          foodEntry("dui_bo", 200, "Thịt bò xào mềm (200g)"),
          foodEntry("dau_hu", 160, "Đậu hũ ta áp chảo (160g)"),
          foodEntry("trung", 2, "Trứng gà đổ tạo khối (2 quả)"),
          foodEntry("bot_nang", 8, "Bột năng tạo sốt sánh (8g)"),
          foodEntry("dau_hao", 12, "Dầu hào Maggi (12g)"),
          foodEntry("nuoc_tuong", 12, "Nước tương Nhị Ca (12ml)"),
          foodEntry("hanh_la", 12, "Hành lá (12g)"),
          foodEntry("com_st25", 95, "Cơm trắng ST25 (95g chín)")
        ]
      }
    ]
  },
  {
    id: "T6", label: "Thứ 6", short: "T6", tag: "Trứng hấp & Mướp xào tôm nấm",
    meals: [
      {
        type: "Sáng", title: "Trứng hấp khoai tây sốt nước tương", method: "Hấp 10'", imgKey: "meal_03",
        items: [
          foodEntry("khoai_tay", 250, "Khoai tây bào sợi (250g)"),
          foodEntry("trung", 2, "Trứng gà hấp mềm (2 quả)"),
          foodEntry("hanh_la", 12, "Hành lá (12g)"),
          foodEntry("nuoc_tuong", 12, "Nước tương Nhị Ca (12ml)")
        ]
      },
      {
        type: "Trưa", title: "Cơm mướp hương xào tôm nấm & trứng ốp la", method: "Xào sốt bột bắp", imgKey: "meal_39",
        items: [
          foodEntry("tom_the", 175, "Tôm thẻ bóc vỏ (175g thịt ~ 250g cả vỏ)"),
          foodEntry("muop_huong", 200, "Mướp hương tươi (200g)"),
          foodEntry("nam_hai_san", 75, "Nấm hải sản (75g)"),
          foodEntry("trung", 2, "Trứng gà ốp la (2 quả)"),
          foodEntry("bot_bap", 8, "Bột bắp tạo độ sánh (8g)"),
          foodEntry("nuoc_tuong", 15, "Nước tương Nhị Ca (15ml)"),
          foodEntry("com_st25", 100, "Cơm trắng ST25 (100g chín)"),
          foodEntry("dau_oliu", 8, "Dầu oliu xào tôm (8ml)")
        ]
      },
      {
        type: "Tối", title: "Bánh đa bò xào kim chi & dưa leo giòn", method: "Xào lửa lớn", imgKey: "meal_35",
        items: [
          foodEntry("banh_da", 100, "Bánh đa khô Vifon ngâm mềm (100g)"),
          foodEntry("dui_bo", 200, "Thịt đùi bò xào mềm (200g)"),
          foodEntry("kim_chi", 125, "Kim chi cải thảo Bibigo (125g)"),
          foodEntry("dua_leo", 250, "Dưa leo ăn kèm (250g)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("dau_oliu", 7, "Dầu oliu xào bò (7ml)")
        ]
      }
    ]
  },
  {
    id: "T7", label: "Thứ 7", short: "T7", tag: "Bún bò viên tự xay & Cơm rang nấm",
    meals: [
      {
        type: "Sáng", title: "Bánh bao kẹp bò lát trứng ốp la", method: "Hấp + Áp chảo 8'", imgKey: "meal_10",
        items: [
          foodEntry("banh_bao_khong", 2, "Bánh bao không nhân Thọ Phát (2 cái)"),
          foodEntry("dui_bo", 100, "Thịt bò lát áp chảo (100g)"),
          foodEntry("trung", 1, "Trứng gà ốp la (1 quả)"),
          foodEntry("xa_lach", 75, "Xà lách lô lô xanh (75g)"),
          foodEntry("ca_chua", 100, "Cà chua thái lát (100g)"),
          foodEntry("hanh_la", 14, "Hành lá (14g)"),
          foodEntry("tuong_ot", 8, "Tương ớt Nam Dương (8g)"),
          foodEntry("dau_oliu", 5, "Dầu oliu áp chảo (5ml)")
        ]
      },
      {
        type: "Trưa", title: "Bún bò viên tự xay đậu hũ hành lá cà chua", method: "Xay viên + Nước dùng", imgKey: "meal_42",
        items: [
          foodEntry("dui_bo", 150, "Thịt đùi bò nạc xay lạnh vo viên (150g)"),
          foodEntry("bot_nang", 8, "Bột năng tạo độ dai bò viên (8g)"),
          foodEntry("dau_hu", 200, "Đậu hũ ta cắt khối (200g)"),
          foodEntry("bun_tuoi", 250, "Bún tươi Ba Khánh (250g)"),
          foodEntry("ca_chua", 100, "Cà chua nấu nước dùng (100g)"),
          foodEntry("hanh_la", 14, "Hành lá (14g)")
        ]
      },
      {
        type: "Tối", title: "Cơm rang bò nấm mỡ đậm đà", method: "Rang chảo lớn", imgKey: "meal_40",
        items: [
          foodEntry("dui_bo", 200, "Thịt đùi bò cắt mỏng (200g)"),
          foodEntry("nam_mo", 75, "Nấm mỡ trắng Yoshimoto (75g)"),
          foodEntry("trung", 2, "Trứng gà rang cơm (2 quả)"),
          foodEntry("com_st25", 95, "Cơm trắng ST25 (95g chín)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu rang cơm (8ml)")
        ]
      }
    ]
  },
  {
    id: "CN", label: "Chủ nhật", short: "CN", tag: "Cơm bò đậu cô ve & Bánh đa kim chi",
    meals: [
      {
        type: "Sáng", title: "Sữa chua không đường, trứng luộc & hạt bí xanh", method: "Ăn liền", imgKey: "meal_13",
        items: [
          foodEntry("sua_chua", 200, "Sữa chua không đường (2 hộp 200g)"),
          foodEntry("hat_bi", 60, "Hạt bí xanh rang (60g)"),
          foodEntry("trung", 2, "Trứng gà luộc lòng đào (2 quả)")
        ]
      },
      {
        type: "Trưa", title: "Cơm bò xào đậu cô ve & tỏi thơm", method: "Xào lửa lớn", imgKey: "meal_36",
        items: [
          foodEntry("dui_bo", 200, "Thịt đùi bò xào mềm (200g)"),
          foodEntry("dau_que", 125, "Đậu cô ve xào giòn (125g)"),
          foodEntry("com_st25", 95, "Cơm trắng ST25 (95g chín)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu xào bò (8ml)")
        ]
      },
      {
        type: "Tối", title: "Bánh đa bò xào kim chi đậm vị", method: "Xào lửa lớn 10'", imgKey: "meal_35",
        items: [
          foodEntry("banh_da", 100, "Bánh đa khô Vifon ngâm mềm (100g)"),
          foodEntry("dui_bo", 200, "Thịt đùi bò xào mềm (200g)"),
          foodEntry("kim_chi", 125, "Kim chi cải thảo Bibigo (125g)"),
          foodEntry("dau_hao", 12, "Dầu hào Maggi (12g)"),
          foodEntry("dau_oliu", 7, "Dầu oliu xào bò (7ml)")
        ]
      }
    ]
  }
];

/* --- BỘ 4: Bếp Nhanh Nồi Chiên (bánh táo bột bắp, mì udon xào, nấm kẹp tôm quết) --- */
const PLAN_UDON_NUONG = [
  {
    id: "T2", label: "Thứ 2", short: "T2", tag: "Bánh táo bột bắp NCKD & Udon tôm",
    meals: [
      {
        type: "Sáng", title: "Bánh táo trứng sữa nướng NCKD", method: "NCKD 165°C / 25'", imgKey: "meal_12",
        items: [
          foodEntry("bot_bap", 40, "Bột bắp tạo bánh mềm (40g)"),
          foodEntry("trung", 2, "Trứng gà đánh tan (2 quả)"),
          foodEntry("tao_tuoi", 100, "Táo tươi cắt lát (100g)"),
          foodEntry("sua_tuoi", 110, "Sữa tươi không đường Vinamilk (110ml)"),
          foodEntry("me_den", 6, "Mè đen Phú Minh Tâm (6g)")
        ]
      },
      {
        type: "Trưa", title: "Mì udon xào tôm rau củ ớt chuông súp lơ", method: "Xào nhanh 10'", imgKey: "meal_43",
        items: [
          foodEntry("mi_udon", 200, "Mì Udon tươi Ottogi (1 gói 200g)"),
          foodEntry("tom_the", 175, "Tôm thẻ bóc vỏ (175g thịt ~ 250g cả vỏ)"),
          foodEntry("ot_chuong", 75, "Ớt chuông thái sợi (75g)"),
          foodEntry("sup_lo", 100, "Súp lơ xanh chần giòn (100g)"),
          foodEntry("rau_cu_3", 125, "Rau quả hỗn hợp Trần Gia (125g)"),
          foodEntry("ca_chua", 100, "Cà chua thái múi (100g)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu xào udon (8ml)")
        ]
      },
      {
        type: "Tối", title: "Nấm đùi gà kẹp tôm quết nướng NCKD", method: "NCKD 180°C / 20'", imgKey: "meal_46",
        items: [
          foodEntry("nam_dui_ga", 100, "Nấm đùi gà VN cắt lát dọc (100g)"),
          foodEntry("tom_the", 140, "Tôm thẻ xay quết dẻo (140g thịt ~ 200g vỏ)"),
          foodEntry("bot_bap", 8, "Bột bắp kết dính tôm (8g)"),
          foodEntry("ot_bot", 3, "Ớt bột Dh Foods rắc mặt (3g)"),
          foodEntry("sup_lo", 150, "Súp lơ xanh luộc giòn (150g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu phết xiên nấm (8ml)"),
          foodEntry("com_st25", 100, "Cơm trắng ST25 (100g chín)")
        ]
      }
    ]
  },
  {
    id: "T3", label: "Thứ 3", short: "T3", tag: "Khoai hấp tôm & Udon bò cà chua",
    meals: [
      {
        type: "Sáng", title: "Khoai tây hấp tôm trứng rau quả hỗn hợp", method: "Hấp 15'", imgKey: "meal_04",
        items: [
          foodEntry("khoai_tay", 250, "Khoai tây cắt khối (250g)"),
          foodEntry("rau_cu_3", 250, "Rau quả hỗn hợp Trần Gia (250g)"),
          foodEntry("tom_the", 105, "Tôm thẻ tươi (105g thịt ~ 150g cả vỏ)"),
          foodEntry("trung", 2, "Trứng gà hấp mềm (2 quả)"),
          foodEntry("hanh_la", 10, "Hành lá thái nhỏ (10g)"),
          foodEntry("nuoc_tuong", 12, "Nước tương Nhị Ca (12ml)")
        ]
      },
      {
        type: "Trưa", title: "Mì udon xào bò cà chua & trứng lòng đào", method: "Xào sốt 10'", imgKey: "meal_44",
        items: [
          foodEntry("mi_udon", 200, "Mì Udon tươi Ottogi (1 gói 200g)"),
          foodEntry("dui_bo", 200, "Thịt đùi bò xào mềm (200g)"),
          foodEntry("ca_chua", 100, "Cà chua tạo sốt (100g)"),
          foodEntry("trung", 1, "Trứng gà lòng đào (1 quả)"),
          foodEntry("hanh_la", 10, "Hành lá (10g)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu xào bò (8ml)")
        ]
      },
      {
        type: "Tối", title: "Cơm trứng chiên, gà xào cà rốt cải thìa", method: "Xào sốt nước tương", imgKey: "meal_16",
        items: [
          foodEntry("uc_ga", 250, "Ức gà thái lát xào mềm (250g)"),
          foodEntry("ca_rot", 150, "Cà rốt bào sợi (150g)"),
          foodEntry("cai_thia", 150, "Cải thìa xào giòn (150g)"),
          foodEntry("trung", 2, "Trứng gà chiên (2 quả)"),
          foodEntry("nuoc_tuong", 15, "Nước tương Nhị Ca (15ml)"),
          foodEntry("dau_oliu", 8, "Dầu oliu xào gà (8ml)"),
          foodEntry("com_st25", 100, "Cơm trắng ST25 (100g chín)")
        ]
      }
    ]
  },
  {
    id: "T4", label: "Thứ 4", short: "T4", tag: "Bánh táo NCKD & Udon bò bằm",
    meals: [
      {
        type: "Sáng", title: "Bánh táo trứng sữa nướng NCKD", method: "NCKD 165°C / 25'", imgKey: "meal_12",
        items: [
          foodEntry("bot_bap", 40, "Bột bắp tạo bánh mềm (40g)"),
          foodEntry("trung", 2, "Trứng gà đánh tan (2 quả)"),
          foodEntry("tao_tuoi", 100, "Táo tươi cắt lát (100g)"),
          foodEntry("sua_tuoi", 110, "Sữa tươi không đường Vinamilk (110ml)"),
          foodEntry("me_den", 6, "Mè đen Phú Minh Tâm (6g)")
        ]
      },
      {
        type: "Trưa", title: "Mì udon bò bằm ớt chuông trứng lòng đào", method: "Xào nhanh 10'", imgKey: "meal_45",
        items: [
          foodEntry("mi_udon", 200, "Mì Udon tươi Ottogi (1 gói 200g)"),
          foodEntry("dui_bo", 200, "Thịt bò bằm xào thơm (200g)"),
          foodEntry("ot_chuong", 75, "Ớt chuông thái hạt lựu (75g)"),
          foodEntry("trung", 2, "Trứng lòng đào (2 quả)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu xào bò bằm (8ml)"),
          foodEntry("hanh_la", 10, "Hành lá (10g)")
        ]
      },
      {
        type: "Tối", title: "Canh tôm trứng nấm rong biển ăn kèm cơm", method: "Nấu canh 10'", imgKey: "meal_47",
        items: [
          foodEntry("tom_the", 175, "Tôm thẻ tươi (175g thịt ~ 250g cả vỏ)"),
          foodEntry("trung", 2, "Trứng gà đánh vân (2 quả)"),
          foodEntry("nam_hai_san", 75, "Nấm hải sản (75g)"),
          foodEntry("rong_bien", 10, "Rong biển Bình Minh (10g)"),
          foodEntry("com_st25", 100, "Cơm trắng ST25 (100g chín)"),
          foodEntry("hanh_la", 10, "Hành lá (10g)")
        ]
      }
    ]
  },
  {
    id: "T5", label: "Thứ 5", short: "T5", tag: "Trứng hấp & Nấm kẹp tôm quết",
    meals: [
      {
        type: "Sáng", title: "Trứng hấp khoai tây sốt nước tương ớt bột", method: "Hấp 10'", imgKey: "meal_02",
        items: [
          foodEntry("khoai_tay", 250, "Khoai tây bào sợi (250g)"),
          foodEntry("ca_chua", 100, "Cà chua thái lát (100g)"),
          foodEntry("trung", 2, "Trứng gà hấp (2 quả)"),
          foodEntry("nuoc_tuong", 12, "Nước tương Nhị Ca (12ml)"),
          foodEntry("hanh_la", 10, "Hành lá (10g)"),
          foodEntry("ot_bot", 3, "Ớt bột Dh Foods (3g)")
        ]
      },
      {
        type: "Trưa", title: "Cơm trứng chiên, gà xào cà rốt cải thìa", method: "Xào sốt nước tương", imgKey: "meal_16",
        items: [
          foodEntry("uc_ga", 250, "Ức gà thái lát (250g)"),
          foodEntry("ca_rot", 150, "Cà rốt bào sợi (150g)"),
          foodEntry("cai_thia", 150, "Cải thìa xào giòn (150g)"),
          foodEntry("trung", 2, "Trứng chiên mềm (2 quả)"),
          foodEntry("nuoc_tuong", 15, "Nước tương Nhị Ca (15ml)"),
          foodEntry("dau_oliu", 8, "Dầu oliu xào gà (8ml)"),
          foodEntry("com_st25", 100, "Cơm trắng ST25 (100g chín)")
        ]
      },
      {
        type: "Tối", title: "Nấm đùi gà kẹp tôm quết nướng NCKD", method: "NCKD 180°C / 20'", imgKey: "meal_46",
        items: [
          foodEntry("nam_dui_ga", 100, "Nấm đùi gà VN cắt lát dọc (100g)"),
          foodEntry("tom_the", 140, "Tôm thẻ xay quết dẻo (140g thịt ~ 200g vỏ)"),
          foodEntry("bot_bap", 8, "Bột bắp kết dính tôm (8g)"),
          foodEntry("ot_bot", 3, "Ớt bột Dh Foods rắc mặt (3g)"),
          foodEntry("sup_lo", 150, "Súp lơ xanh luộc giòn (150g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu phết xiên nấm (8ml)"),
          foodEntry("com_st25", 100, "Cơm trắng ST25 (100g chín)")
        ]
      }
    ]
  },
  {
    id: "T6", label: "Thứ 6", short: "T6", tag: "Udon tôm rau củ & Canh rong biển",
    meals: [
      {
        type: "Sáng", title: "Sữa chua không đường, trứng luộc & hạt bí xanh", method: "Ăn liền", imgKey: "meal_13",
        items: [
          foodEntry("sua_chua", 200, "Sữa chua không đường (2 hộp 200g)"),
          foodEntry("hat_bi", 55, "Hạt bí xanh rang (55g)"),
          foodEntry("trung", 2, "Trứng gà luộc lòng đào (2 quả)")
        ]
      },
      {
        type: "Trưa", title: "Mì udon xào tôm rau củ ớt chuông súp lơ", method: "Xào nhanh 10'", imgKey: "meal_43",
        items: [
          foodEntry("mi_udon", 200, "Mì Udon tươi Ottogi (1 gói 200g)"),
          foodEntry("tom_the", 175, "Tôm thẻ bóc vỏ (175g thịt ~ 250g cả vỏ)"),
          foodEntry("ot_chuong", 75, "Ớt chuông thái sợi (75g)"),
          foodEntry("sup_lo", 100, "Súp lơ xanh chần giòn (100g)"),
          foodEntry("rau_cu_3", 125, "Rau quả hỗn hợp Trần Gia (125g)"),
          foodEntry("ca_chua", 100, "Cà chua thái múi (100g)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu xào udon (8ml)")
        ]
      },
      {
        type: "Tối", title: "Canh tôm trứng nấm rong biển ăn kèm cơm", method: "Nấu canh 10'", imgKey: "meal_47",
        items: [
          foodEntry("tom_the", 175, "Tôm thẻ tươi (175g thịt ~ 250g cả vỏ)"),
          foodEntry("trung", 2, "Trứng gà đánh vân (2 quả)"),
          foodEntry("nam_hai_san", 75, "Nấm hải sản (75g)"),
          foodEntry("rong_bien", 10, "Rong biển Bình Minh (10g)"),
          foodEntry("com_st25", 100, "Cơm trắng ST25 (100g chín)"),
          foodEntry("hanh_la", 10, "Hành lá (10g)")
        ]
      }
    ]
  },
  {
    id: "T7", label: "Thứ 7", short: "T7", tag: "Udon bò cà chua & Cơm bò đậu hũ",
    meals: [
      {
        type: "Sáng", title: "Sữa chua không đường, trứng luộc & hạt bí xanh", method: "Ăn liền", imgKey: "meal_13",
        items: [
          foodEntry("sua_chua", 200, "Sữa chua không đường (2 hộp 200g)"),
          foodEntry("hat_bi", 55, "Hạt bí xanh rang (55g)"),
          foodEntry("trung", 2, "Trứng gà luộc lòng đào (2 quả)")
        ]
      },
      {
        type: "Trưa", title: "Mì udon xào bò cà chua & trứng lòng đào", method: "Xào sốt 10'", imgKey: "meal_44",
        items: [
          foodEntry("mi_udon", 200, "Mì Udon tươi Ottogi (1 gói 200g)"),
          foodEntry("dui_bo", 200, "Thịt đùi bò xào mềm (200g)"),
          foodEntry("ca_chua", 100, "Cà chua tạo sốt (100g)"),
          foodEntry("trung", 1, "Trứng gà lòng đào (1 quả)"),
          foodEntry("hanh_la", 10, "Hành lá (10g)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu xào bò (8ml)")
        ]
      },
      {
        type: "Tối", title: "Cơm bò xào trứng đậu hũ sốt bột năng", method: "Chảo sốt sánh", imgKey: "meal_41",
        items: [
          foodEntry("dui_bo", 200, "Thịt bò xào mềm (200g)"),
          foodEntry("dau_hu", 140, "Đậu hũ ta áp chảo (140g)"),
          foodEntry("trung", 1, "Trứng gà đổ tạo khối (1 quả)"),
          foodEntry("bot_nang", 8, "Bột năng tạo sốt sánh (8g)"),
          foodEntry("dau_hao", 12, "Dầu hào Maggi (12g)"),
          foodEntry("nuoc_tuong", 12, "Nước tương Nhị Ca (12ml)"),
          foodEntry("hanh_la", 10, "Hành lá (10g)"),
          foodEntry("com_st25", 100, "Cơm trắng ST25 (100g chín)")
        ]
      }
    ]
  },
  {
    id: "CN", label: "Chủ nhật", short: "CN", tag: "Bánh táo NCKD & Udon bò bằm",
    meals: [
      {
        type: "Sáng", title: "Bánh táo trứng sữa nướng NCKD", method: "NCKD 165°C / 25'", imgKey: "meal_12",
        items: [
          foodEntry("bot_bap", 40, "Bột bắp tạo bánh mềm (40g)"),
          foodEntry("trung", 2, "Trứng gà đánh tan (2 quả)"),
          foodEntry("tao_tuoi", 100, "Táo tươi cắt lát (100g)"),
          foodEntry("sua_tuoi", 220, "Sữa tươi không đường Vinamilk (1 bịch 220ml)"),
          foodEntry("me_den", 6, "Mè đen Phú Minh Tâm (6g)")
        ]
      },
      {
        type: "Trưa", title: "Cơm bò xào trứng đậu hũ sốt bột năng", method: "Chảo sốt sánh", imgKey: "meal_41",
        items: [
          foodEntry("dui_bo", 200, "Thịt bò xào mềm (200g)"),
          foodEntry("dau_hu", 140, "Đậu hũ ta áp chảo (140g)"),
          foodEntry("trung", 1, "Trứng gà đổ tạo khối (1 quả)"),
          foodEntry("bot_nang", 8, "Bột năng tạo sốt sánh (8g)"),
          foodEntry("dau_hao", 12, "Dầu hào Maggi (12g)"),
          foodEntry("nuoc_tuong", 12, "Nước tương Nhị Ca (12ml)"),
          foodEntry("hanh_la", 10, "Hành lá (10g)"),
          foodEntry("com_st25", 100, "Cơm trắng ST25 (100g chín)")
        ]
      },
      {
        type: "Tối", title: "Mì udon bò bằm ớt chuông trứng lòng đào", method: "Xào nhanh 10'", imgKey: "meal_45",
        items: [
          foodEntry("mi_udon", 200, "Mì Udon tươi Ottogi (1 gói 200g)"),
          foodEntry("dui_bo", 200, "Thịt bò bằm xào thơm (200g)"),
          foodEntry("ot_chuong", 75, "Ớt chuông thái hạt lựu (75g)"),
          foodEntry("trung", 2, "Trứng lòng đào (2 quả)"),
          foodEntry("dau_hao", 15, "Dầu hào Maggi (15g)"),
          foodEntry("dau_oliu", 8, "Dầu oliu xào bò bằm (8ml)"),
          foodEntry("hanh_la", 10, "Hành lá (10g)")
        ]
      }
    ]
  }
];

function makePrepSteps(themeNote, step2, step3, step4) {
  return [
    {
      id: 's1', time: 'Phút 0–15', title: 'Đi chợ gọn theo 2 đợt khớp nguyên pack siêu thị',
      bullets: [
        themeNote,
        'Đợt 2 tự trừ toàn bộ phần dư từ Đợt 1 ngay khi bạn đánh dấu Đã bỏ giỏ ở Đợt 1.',
        'Nếu siêu thị bán khay khác trọng lượng, chạm vào món → Sửa số lượng thực mua để tồn kho tự tính lại.'
      ],
      tip: 'Các gia vị & đồ khô dùng nhiều tuần nằm ở Kho & Giá trong menu ⋯ để bạn chỉnh giá một lần, dùng mãi.'
    },
    step2,
    step3,
    step4
  ];
}

const MENU_PRESETS = [
  {
    id: 'com_nha',
    name: 'Chuẩn Vị',
    fullName: 'Chuẩn Vị Quen Thuộc',
    subtitle: 'Kho cơ bản sẵn có · Đẫm sốt dễ ăn',
    tone: 'emerald',
    heroImg: MEAL_IMAGES.meal_15,
    highlights: ['Trứng hấp khoai tây', 'Gỏi cuốn thịt thăn luộc', 'Cơm bò xào trứng đậu hũ', 'Sườn cốt lết cuốn bánh tráng'],
    mealPlan: PLAN_COM_NHA,
    shoppingItems: buildMenuShoppingItems(PLAN_COM_NHA),
    prepSteps: makePrepSteps(
      'Dùng kho nguyên liệu cơ bản sẵn có — không cần mua thêm đồ lạ nếu tủ lạnh đang sẵn đồ.',
      {
        id: 's2', time: 'Phút 15–30', title: 'Chia & ướp sẵn đạm cho mềm mọng',
        bullets: ['Ức gà thái lát mỏng ướp dầu hào + tiêu tỏi chia 3 túi (150g, 150g, 200g).', 'Má đùi gà chia 2 túi × 250g; thịt thăn lợn để nguyên 2 phần × 200g luộc cuốn.', 'Cá saba chia 2 phần × 125g; tôm thẻ mua cân lẻ chợ (250g + 150g + 100g cả vỏ).'],
        tip: 'Ướp thịt với dầu hào trước 10 phút giúp xào lửa lớn bóng mượt, không bị khô.'
      },
      {
        id: 's3', time: 'Phút 30–45', title: 'Rửa rau sống & sơ chế rau nấu canh',
        bullets: ['Xà lách, dưa leo ngâm nước muối loãng, quay ráo hộp lót giấy ăn để cuốn suốt tuần.', 'Súp lơ cắt miếng, đậu que tước xơ, cải thảo & cải thìa tách lá rửa ráo.', 'Khoai tây & cà chua để ngăn mát dùng nhanh cho các bữa sáng hấp 10 phút.'],
        tip: 'Bào sợi khoai tây ngay trước khi hấp hoặc ngâm nước muối loãng để khoai trắng đẹp.'
      },
      {
        id: 's4', time: 'Phút 45–60', title: 'Nướng khoai lang mật & chia cơm ST25',
        bullets: ['Nướng sẵn 500g khoai lang mật bằng NCKD để dùng sáng T3 và T6.', 'Nấu cơm ST25 chia sẵn hộp 120–140g để các bữa xào trưa/tối làm xong trong 10 phút.'],
        tip: 'Cơm nguội để qua đêm giúp các món cơm xào/trứng chiên tơi hạt hơn.'
      }
    )
  },
  {
    id: 'bun_cuon',
    name: 'Thanh Mát',
    fullName: 'Thanh Mát Bún Cuốn',
    subtitle: 'Gỏi cuốn cá nướng · Bún trộn · Bún chua cay',
    tone: 'sky',
    heroImg: MEAL_IMAGES.meal_28,
    highlights: ['Gỏi cuốn cá basa nướng', 'Bún trộn sốt chanh mè', 'Bún cá nướng cay lẩu thái', 'Bún sườn non chua & Bún tôm mọc'],
    mealPlan: PLAN_BUN_CUON,
    shoppingItems: buildMenuShoppingItems(PLAN_BUN_CUON),
    prepSteps: makePrepSteps(
      'Tập trung nhóm bún tươi, bánh tráng, tôm, cá basa, sườn non, thăn lợn xay viên & rau sống thanh mát.',
      {
        id: 's2', time: 'Phút 15–30', title: 'Sơ chế tôm, cá basa nướng & sườn non',
        bullets: ['Cá basa chia 2 phần × 250g nướng cay lẩu Thái và 2 phần × 200g nướng mộc cuốn bánh tráng.', 'Sườn non chần sơ nước sôi rửa sạch, chia 2 phần × 200g nấu bún chua.', 'Thịt thăn lợn tự xay 2 phần × 200g vo viên cùng bột bắp; tôm thẻ mua cân lẻ chợ vừa đủ lượng từng bữa.'],
        tip: 'Nướng cá basa NCKD 180°C trong 12–15 phút lót giấy nến để cá xém thơm mà không khô thịt.'
      },
      {
        id: 's3', time: 'Phút 30–45', title: 'Chuẩn bị rau cuốn & rau bún trộn',
        bullets: ['Xà lách, tía tô, dưa leo rửa sạch quay thật ráo lót giấy ăn.', 'Cà rốt bào sợi & bắp cải thái mỏng cất hộp riêng để dùng cho cả bún trộn lẫn bún cá.', 'Xoài cắt thanh khi ăn mới gọt để giữ độ giòn tươi.'],
        tip: 'Rau cuốn lót khăn giấy ăn dưới đáy và trên mặt sẽ tươi giòn tới 5 ngày.'
      },
      {
        id: 's4', time: 'Phút 45–60', title: 'Pha sẵn sốt bún trộn & kiểm tra gói lẩu thái',
        bullets: ['Pha lọ sốt bún trộn (nước tương, tương ớt, mè trắng, cốt chanh) để tủ lạnh.', 'Chia gói xốt lẩu Thái Chinsu 80g thành 2 phần (40g/phần) để nấu 2 bữa bún cá nướng cay.'],
        tip: 'Luộc thịt thăn 1 lần dùng cho cả Bún trộn T2 và Gỏi cuốn T5 tiết kiệm thời gian gấp đôi.'
      }
    )
  },
  {
    id: 'com_bo',
    name: 'Đậm Đà',
    fullName: 'Đậm Đà Cơm Chảo',
    subtitle: 'Bánh đa kim chi · Bò xí muội · Cơm rang nấm',
    tone: 'amber',
    heroImg: MEAL_IMAGES.meal_35,
    highlights: ['Bánh bao kẹp bò trứng', 'Bánh đa bò kim chi', 'Cơm bò xí muội', 'Cơm rang bò nấm mỡ & Mướp xào tôm'],
    mealPlan: PLAN_COM_BO,
    shoppingItems: buildMenuShoppingItems(PLAN_COM_BO),
    prepSteps: makePrepSteps(
      'Tập trung thịt đùi bò, kim chi, bánh đa, bánh bao, nấm mỡ/hải sản & mướp hương.',
      {
        id: 's2', time: 'Phút 15–30', title: 'Thái lát & chia túi bò theo đúng món',
        bullets: ['Thịt bò thái lát mỏng ngang thớ, chia túi 100g (kẹp bánh bao / kim chi) và 200g (xào / cơm rang).', 'Thịt đùi bò xay lạnh 2 phần × 150g vo viên cùng bột năng cho bữa bún nước T4 & T7.', 'Tôm thẻ mua cân lẻ chợ 2 phần × 250g cả vỏ cho mướp hương xào tôm trứng.'],
        tip: 'Để bò ngăn đông 15 phút trước khi thái sẽ dễ cắt lát thật mỏng và đều tay.'
      },
      {
        id: 's3', time: 'Phút 30–45', title: 'Sơ chế nấm, mướp & rau ăn kèm',
        bullets: ['Nấm mỡ lau sạch bằng khăn ẩm (không ngâm nước), nấm hải sản cắt gốc.', 'Cải thìa, đậu que, xà lách, dưa leo rửa ráo bảo quản hộp riêng.', 'Chuẩn bị sẵn hộp kim chi Bibigo 500g chia đúng 4 lần (mỗi lần 125g).'],
        tip: 'Rưới nước sốt pha bột bắp / bột năng lúc chảo vừa nóng giúp sốt bám bóng quanh thịt và đậu hũ.'
      },
      {
        id: 's4', time: 'Phút 45–60', title: 'Chuẩn bị cơm nguội rang & bánh bao sáng',
        bullets: ['Nấu cơm ST25 chia hộp 95–100g để nguội làm cơm rang bò nấm mỡ tơi hạt.', 'Bánh bao không nhân để ngăn mát/đông, sáng hấp 5 phút kẹp bò trứng tương ớt là xong.'],
        tip: 'Chiên xơ đậu hũ trước khi đổ trứng tạo khối giúp đậu hũ dai ngon không bị nát.'
      }
    )
  },
  {
    id: 'udon_nuong',
    name: 'Bếp Nhanh',
    fullName: 'Bếp Nhanh Nồi Chiên',
    subtitle: 'Mì Udon xào · Nấm kẹp tôm quết · Bánh táo NCKD',
    tone: 'rose',
    heroImg: MEAL_IMAGES.meal_43,
    highlights: ['Bánh táo trứng sữa NCKD', 'Mì udon tôm & bò bằm', 'Nấm đùi gà kẹp tôm quết', 'Canh tôm trứng rong biển'],
    mealPlan: PLAN_UDON_NUONG,
    shoppingItems: buildMenuShoppingItems(PLAN_UDON_NUONG),
    prepSteps: makePrepSteps(
      'Tập trung mì Udon tươi, ớt chuông, nấm đùi gà, tôm thẻ quết, bột bắp, sữa tươi & táo tươi cho nồi chiên không dầu.',
      {
        id: 's2', time: 'Phút 15–30', title: 'Chuẩn bị xiên nấm kẹp tôm quết & thịt bò',
        bullets: ['Nấm đùi gà cắt lát dọc dày 0,5cm, phết tôm thẻ xay quết bột bắp xen kẽ rồi xiên que sẵn chia 2 khay (T2 & T5).', 'Thịt đùi bò chia 4 túi × 200g (1 phần bằm sẵn cho Udon bò bằm ớt chuông T4).', 'Ức gà thái lát chia 2 túi × 250g ướp nhẹ nước tương xào cà rốt cải thìa.'],
        tip: 'Quét lớp mỏng dầu oliu + rắc ớt bột lên mặt xiên nấm trước khi chiên NCKD 180°C/20\' sẽ cực thơm.'
      },
      {
        id: 's3', time: 'Phút 30–45', title: 'Cắt ớt chuông, cà rốt bào sợi & súp lơ',
        bullets: ['Ớt chuông thái sợi (T2) và hạt lựu (T4), cất hộp kín giữ giòn.', 'Cà rốt bào sợi & cải thìa rửa ráo sẵn sàng cho 2 bữa cơm gà xào sốt nước tương.', 'Súp lơ xanh cắt miếng vừa ăn chần sơ cho món Udon tôm rau củ.'],
        tip: 'Trụng mì Udon tươi qua nước ấm 30 giây trước khi xào giúp sợi mì dai tơi, không dính bết.'
      },
      {
        id: 's4', time: 'Phút 45–60', title: 'Nướng trước Bánh táo trứng sữa NCKD',
        bullets: ['Trộn 40g bột bắp + 2 trứng + nửa quả táo cắt lát + 110ml sữa tươi không đường + mè đen vào khay giấy bạc.', 'Nướng nồi chiên không dầu 165°C trong 25 phút — làm 2 phần cho T2 & T4 ăn sáng siêu nhàn.'],
        tip: 'Nếu thích vỏ mặt giòn thơm, rắc thêm mè đen và vài lát táo mỏng lên trên cùng.'
      }
    )
  }
];

/* Backward-compatible default exports (point to preset 0: Chuẩn Vị) */
const MEAL_PLAN = MENU_PRESETS[0].mealPlan;
const SHOPPING_ITEMS = MENU_PRESETS[0].shoppingItems;
const PREP_STEPS = MENU_PRESETS[0].prepSteps;

const PROFILES = [
  {
    id: 'male_recomp',
    name: 'Nam — Tăng cơ giảm mỡ',
    short: 'Nam (1.0×)',
    scale: 1.0,
    kcal: 1750,
    protein: '140–155g',
    water: '2,3–2,8L',
    badge: 'Cân bằng 1.0×',
    notes: [
      'Bộ 4 thực đơn Thuần Việt ưu tiên ngon miệng, dễ nấu, dễ duy trì lâu dài.',
      'Chuyển đổi linh hoạt giữa Chuẩn Vị, Thanh Mát, Đậm Đà và Bếp Nhanh bất cứ lúc nào.'
    ]
  }
];

const LIFESTYLE_HABITS = [
  { id: 'h1', title: 'Nắng sáng 10–15\' + 300ml nước sau thức dậy', desc: 'Đồng bộ nhịp sinh học & khóa giấc ngủ đêm.' },
  { id: 'h2', title: 'Uống đủ 30–35ml nước/kg cân nặng', desc: 'Hỗ trợ thận, tiêu hóa chất xơ & giảm khô miệng.' },
  { id: 'h3', title: 'Đi bộ nhẹ 10–15\' sau bữa trưa / tối', desc: 'Hạ đỉnh đường huyết & giảm buồn ngủ văn phòng.' },
  { id: 'h4', title: 'Đứng dậy vươn vai mỗi 45–60\' ngồi máy tính', desc: 'Cắt đứt tác hại của ngồi tĩnh tại kéo dài.' }
];

const NUTRITION_ARTICLES = [
  {
    id: 'omega3',
    category: 'Chất béo thiết yếu',
    tone: 'sky',
    title: 'Omega-3 (EPA & DHA) — Dưỡng chất cho tim, não và màng tế bào',
    lead: 'Cơ thể không tự tổng hợp đủ EPA và DHA nên cần bổ sung đều từ cá biển béo mỗi tuần. Hai axit béo này giúp giữ màng tế bào mềm dẻo, hỗ trợ trí nhớ, thị lực và làm dịu phản ứng viêm.',
    img: MEAL_IMAGES.meal_24,
    benefits: ['Bảo vệ sức khỏe tim mạch & mạch máu', 'Hỗ trợ khả năng tập trung, giấc ngủ và thị lực', 'Giảm viêm nhẹ sau vận động cường độ cao'],
    sources: ['Cá saba Na Uy', 'Cá basa', 'Hạt bí xanh'],
    tip: 'Áp chảo lót giấy nến ở nhiệt vừa hoặc sốt cà chua hành lá giúp giữ trọn Omega-3 mà cực kỳ đậm vị kiểu Việt.'
  },
  {
    id: 'protein',
    category: 'Nền tảng cơ bắp',
    tone: 'amber',
    title: 'Đạm hoàn chỉnh & Cách nấu ức gà, thịt bò không bị khô',
    lead: 'Đạm là vật liệu xây dựng cơ bắp, enzyme tiêu hóa và miễn dịch. Thái lát mỏng xào nhanh với dầu hào, nấu canh chua, cuốn bánh tráng hoặc kẹp tôm quết nướng NCKD giúp đạm nạc mềm mọng dễ ăn hơn rất nhiều.',
    img: MEAL_IMAGES.meal_16,
    benefits: ['Tái tạo mô cơ và duy trì trao đổi chất khỏe mạnh', 'Tạo cảm giác no lâu mà vẫn êm bụng, dễ tiêu', 'Hấp thu hiệu quả khi chia đều 30–45g đạm mỗi bữa chính'],
    sources: ['Ức & má đùi gà', 'Thịt thăn, sườn non', 'Bò nạc & tôm tươi', 'Trứng gà'],
    tip: 'Ướp ức gà/bò thái lát với 1 muỗng dầu hào + tiêu tỏi trước 10 phút rồi xào lửa lớn 2–3 phút sẽ mềm bóng không hề khô.'
  },
  {
    id: 'minerals',
    category: 'Khoáng chất vi lượng',
    tone: 'rose',
    title: 'Kẽm, Sắt Heme, Selen & Magie từ bữa cơm Việt',
    lead: 'Bộ tứ khoáng chất giữ vai trò then chốt trong vận chuyển oxy, miễn dịch, phục hồi thể lực và chất lượng giấc ngủ sâu — đều có dồi dào trong thịt bò xào, tôm tươi, nấm và hạt bí xanh.',
    img: MEAL_IMAGES.meal_36,
    benefits: ['Tái tạo tế bào máu khỏe mạnh, giảm mệt mỏi văn phòng', 'Hỗ trợ phục hồi tế bào và sức khỏe sinh lý tự nhiên', 'Thư giãn cơ bắp, cải thiện chất lượng giấc ngủ'],
    sources: ['Thịt đùi bò nạc', 'Tôm thẻ tươi', 'Hạt bí xanh rang', 'Rong biển'],
    tip: 'Kết hợp bò/tôm cùng ổi, xoài, ớt chuông hoặc súp lơ xanh giàu Vitamin C giúp tăng khả năng hấp thu sắt hiệu quả.'
  },
  {
    id: 'antioxidants',
    category: 'Chống oxy hóa',
    tone: 'emerald',
    title: 'Vitamin C, Lycopene & Sulforaphane trong rau củ quen thuộc',
    lead: 'Cà chua nấu sốt/canh, súp lơ xanh, ớt chuông, cải thảo, cải thìa, bắp cải và cà rốt cung cấp nguồn chất chống oxy hóa bền bỉ mỗi ngày với chi phí siêu thị rất hợp lý.',
    img: MEAL_IMAGES.meal_44,
    benefits: ['Hỗ trợ tổng hợp collagen & làn da khỏe mạnh', 'Kích hoạt enzyme bảo vệ tế bào trước stress oxy hóa', 'Tăng sức đề kháng tự nhiên hằng ngày'],
    sources: ['Ớt chuông & ổi', 'Súp lơ xanh', 'Cà chua chín', 'Cà rốt & bắp cải'],
    tip: 'Nấu chín cà chua với dầu oliu (như mì udon bò cà chua, trứng hấp cà chua) giúp tăng hấp thu Lycopene 2–4 lần.'
  },
  {
    id: 'gut',
    category: 'Hệ tiêu hóa nhẹ bụng',
    tone: 'purple',
    title: 'Lợi khuẩn, Chất xơ tươi & Mẹo chọn món dễ tiêu',
    lead: 'Kết hợp sữa chua không đường, kim chi, canh rong biển, các loại nấm và rau sống cuốn bánh tráng giúp hệ vi sinh ruột đa dạng, nhẹ bụng cả ngày.',
    img: MEAL_IMAGES.meal_47,
    benefits: ['Duy trì hệ vi sinh ruột khỏe mạnh & tiêu hóa êm ái', 'Giảm cảm giác nặng bụng, buồn ngủ sau bữa trưa', 'Ổn định đường huyết nhờ ăn rau/canh trước tinh bột'],
    sources: ['Sữa chua không đường', 'Kim chi cải thảo', 'Nấm đùi gà & nấm mỡ', 'Xà lách & tía tô'],
    tip: 'Ăn rau hoặc húp canh trước rồi mới ăn thịt và cơm/bún giúp giảm đỉnh đường huyết sau ăn 20–40%.'
  },
  {
    id: 'neuro_bone',
    category: 'Năng lượng & Nhanh gọn',
    tone: 'orange',
    title: 'Choline, Tinh bột sạch & Bí quyết nấu ăn chỉ 15 phút',
    lead: 'Trứng lòng đào giàu Choline cho trí nhớ, bánh táo trứng sữa bột bắp nướng nồi chiên không dầu hoặc khoai tây hấp tôm trứng giúp tiết kiệm thời gian nấu nướng mỗi sáng.',
    img: MEAL_IMAGES.meal_12,
    benefits: ['Hỗ trợ dẫn truyền thần kinh và tập trung làm việc', 'Tiết kiệm thời gian chuẩn bị bữa sáng & bữa trưa', 'Cân bằng năng lượng bền bỉ suốt ngày làm việc'],
    sources: ['Lòng đỏ trứng gà', 'Bột bắp & táo tươi', 'Khoai tây & khoai lang', 'Bánh đa & mì Udon'],
    tip: 'Sơ chế sẵn gia vị, ướp thịt & thái rau củ vào chủ nhật giúp mỗi bữa ăn trong tuần chỉ tốn 10–15 phút.'
  }
];

/* ==========================================================================
   Normalized Versioned System Template & Shared Read-Only Nutrition Guide
   ========================================================================== */
const SYSTEM_TEMPLATE = Object.freeze({
  version: SYSTEM_TEMPLATE_VERSION,
  defaultTargets: TARGETS,
  macroTargetPresets: MacroEngine.PRESETS,
  days: BASE_DAYS,
  foodCategories: FOOD_CATEGORIES,
  stores: BASE_STORES,
  shoppingTrips: BASE_SHOPPING_TRIPS,
  kitchenTimerPresets: BASE_TIMER_PRESETS,
  media: {
    mealImages: MEAL_IMAGES,
    itemImages: ITEM_IMAGES
  },
  foodItems: FOOD_DATABASE,
  menuPlans: MENU_PRESETS
});

const NUTRITION_GUIDE = Object.freeze({
  articles: NUTRITION_ARTICLES
});

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SYSTEM_TEMPLATE,
    NUTRITION_GUIDE,
    TARGETS,
    DAY_IDS,
    MEAL_IMAGES,
    ITEM_IMAGES,
    FOOD_DATABASE,
    FOOD_MAP,
    PANTRY_ITEMS,
    STORE_META,
    MENU_PRESETS,
    NUTRITION_ARTICLES,
    buildMenuShoppingItems,
    MacroEngine
  };
}
