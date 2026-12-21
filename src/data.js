/* Structured Vietnamese Nutrition, Measured Food Database & Pack Inventory Dataset (v7 PWA) */
const TARGETS = { kcal: 1750, p: 145, c: 165, f: 60 };
const DAY_IDS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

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
  yogurt_snack: "../assets/images/yogurt_snack.webp"
};

const ITEM_IMAGES = {
  p1: "../assets/images/items/shop_chicken_breast.webp",
  p2: "../assets/images/items/shop_chicken_thigh.webp",
  p3: "../assets/images/items/shop_pork_tenderloin.webp",
  p10: "../assets/images/items/shop_pork_tenderloin.webp",
  p9: "../assets/images/items/shop_saba_fillet.webp",
  p4: "../assets/images/items/shop_basa_fillet.webp",
  p5: "../assets/images/items/shop_beef_round.webp",
  p6: "../assets/images/items/shop_shrimp_raw.webp",
  p7: "../assets/images/items/shop_eggs.webp",
  p8: "../assets/images/items/shop_tofu.webp",
  c2: "../assets/images/items/shop_sweet_potato.webp",
  c3: "../assets/images/items/shop_baby_potato.webp",
  c4: "../assets/images/items/shop_pantry_staples.webp",
  v1: "../assets/images/items/shop_broccoli.webp",
  v2: "../assets/images/items/shop_bok_choy.webp",
  v3: "../assets/images/items/shop_green_beans.webp",
  v4: "../assets/images/items/shop_beef_tomato.webp",
  v5: "../assets/images/items/shop_guava.webp",
  v6: "../assets/images/items/shop_scallion.webp",
  v7: "../assets/images/items/shop_bok_choy.webp",
  v8: "../assets/images/items/shop_green_beans.webp",
  v9: "../assets/images/items/shop_bok_choy.webp",
  v10: "../assets/images/items/shop_broccoli.webp",
  d3: "../assets/images/items/shop_vinamilk_choco_220ml.webp",
  d4: "../assets/images/items/shop_plain_yogurt.webp"
};

/* ==========================================================================
   Task 1: Kho thực phẩm chuẩn đã đo (36 món — nguồn dữ liệu duy nhất)
   ========================================================================== */
const FOOD_DATABASE = [
  { id: 'uc_ga', name: 'Ức gà không da', cat: 'Đạm & Trứng', baseQty: 100, baseUnit: 'g', kcal: 106, p: 22.5, c: 0, f: 1.9, shopId: 'p1', store: 'kfm', packSize: 500, packUnit: 'g', packLabel: '1 khay 500g', packPrice: 52000, isPantry: false },
  { id: 'ma_dui_ga', name: 'Má đùi gà không xương, không da', cat: 'Đạm & Trứng', baseQty: 100, baseUnit: 'g', kcal: 116, p: 18.6, c: 0, f: 7.9, shopId: 'p2', store: 'kfm', packSize: 500, packUnit: 'g', packLabel: '1 khay 500g', packPrice: 59500, isPantry: false },
  { id: 'than_lon', name: 'Thịt thăn lợn', cat: 'Đạm & Trứng', baseQty: 100, baseUnit: 'g', kcal: 116, p: 21.8, c: 0, f: 3.2, shopId: 'p3', store: 'kfm', packSize: 400, packUnit: 'g', packLabel: '1 khay 400g', packPrice: 69200, isPantry: false },
  { id: 'suon_cot_let', name: 'Sườn cốt lết', cat: 'Đạm & Trứng', baseQty: 100, baseUnit: 'g', kcal: 155, p: 21.6, c: 0, f: 6.9, shopId: 'p10', store: 'kfm', packSize: 300, packUnit: 'g', packLabel: '1 khay 300g', packPrice: 54000, isPantry: false },
  { id: 'ca_saba', name: 'Cá saba Na Uy phi lê', cat: 'Đạm & Trứng', baseQty: 100, baseUnit: 'g', kcal: 261, p: 24, c: 0, f: 18, shopId: 'p9', store: 'kfm', packSize: 250, packUnit: 'g', packLabel: '1 gói 250g', packPrice: 79900, isPantry: false },
  { id: 'ca_basa', name: 'Cá basa phi lê VietGAP', cat: 'Đạm & Trứng', baseQty: 100, baseUnit: 'g', kcal: 95, p: 16.5, c: 0, f: 3, shopId: 'p4', store: 'kfm', packSize: 300, packUnit: 'g', packLabel: '1 vỉ 300g', packPrice: 40000, isPantry: false },
  { id: 'dui_bo', name: 'Thịt đùi bò nạc', cat: 'Đạm & Trứng', baseQty: 100, baseUnit: 'g', kcal: 121, p: 23.4, c: 0, f: 3, shopId: 'p5', store: 'supermarket', packSize: 200, packUnit: 'g', packLabel: '1 khay 200g', packPrice: 47500, isPantry: false },
  { id: 'tom_the', name: 'Tôm thẻ (thịt)', cat: 'Đạm & Trứng', baseQty: 100, baseUnit: 'g', kcal: 95, p: 20.9, c: 0, f: 0.7, shopId: 'p6', store: 'market', packSize: 200, packUnit: 'g', packLabel: '1 túi 200g (cả vỏ)', packPrice: 40000, isPantry: false },
  { id: 'trung', name: 'Trứng gà công nghiệp (50g/quả)', cat: 'Đạm & Trứng', baseQty: 1, baseUnit: 'quả', kcal: 70, p: 6.2, c: 0.7, f: 4.7, shopId: 'p7', store: 'supermarket', packSize: 10, packUnit: 'quả', packLabel: '1 vỉ 10 quả', packPrice: 28000, isPantry: false },
  { id: 'dau_hu', name: 'Đậu hũ ta Vị Nguyên', cat: 'Đạm & Trứng', baseQty: 280, baseUnit: 'g', kcal: 278, p: 25.3, c: 2.9, f: 18.4, shopId: 'p8', store: 'supermarket', packSize: 280, packUnit: 'g', packLabel: '1 hộp 280g', packPrice: 13500, isPantry: false },

  { id: 'bun_tuoi', name: 'Bún tươi sợi nhỏ Ba Khánh', cat: 'Tinh bột', baseQty: 100, baseUnit: 'g', kcal: 124, p: 2.4, c: 27.9, f: 0, shopId: 'c4', store: 'supermarket', packSize: 300, packUnit: 'g', packLabel: '1 gói 300g', packPrice: 12000, isPantry: false },
  { id: 'khoai_lang', name: 'Khoai lang mật', cat: 'Tinh bột', baseQty: 100, baseUnit: 'g', kcal: 111, p: 1.7, c: 24.9, f: 0.2, shopId: 'c2', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 túi 500g', packPrice: 12500, isPantry: false },
  { id: 'khoai_tay', name: 'Khoai tây', cat: 'Tinh bột', baseQty: 100, baseUnit: 'g', kcal: 96, p: 2, c: 21.9, f: 0, shopId: 'c3', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 túi 500g', packPrice: 15300, isPantry: false },
  { id: 'com_st25', name: 'Cơm trắng ST25 (chín)', cat: 'Tinh bột', baseQty: 100, baseUnit: 'g', kcal: 131, p: 3, c: 29, f: 0.4, shopId: null, store: 'pantry', packSize: 5000, packUnit: 'g', packLabel: '1 túi gạo 5kg', packPrice: 185000, isPantry: true },
  { id: 'banh_trang', name: 'Bánh tráng cuốn mè đen Phương Nguyên', cat: 'Tinh bột', baseQty: 100, baseUnit: 'g', kcal: 368, p: 5.46, c: 80.6, f: 2.61, shopId: null, store: 'pantry', packSize: 200, packUnit: 'g', packLabel: '1 gói 200g', packPrice: 28000, isPantry: true },

  { id: 'sup_lo', name: 'Súp lơ xanh luộc', cat: 'Rau củ & Trái cây', baseQty: 100, baseUnit: 'g', kcal: 34, p: 2.6, c: 5.3, f: 0.3, shopId: 'v1', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 bông 500g', packPrice: 19000, isPantry: false },
  { id: 'cai_thia', name: 'Cải thìa', cat: 'Rau củ & Trái cây', baseQty: 100, baseUnit: 'g', kcal: 13, p: 1.5, c: 2.2, f: 0.2, shopId: 'v2', store: 'kfm', packSize: 300, packUnit: 'g', packLabel: '1 gói 300g', packPrice: 18000, isPantry: false },
  { id: 'cai_thao', name: 'Cải thảo', cat: 'Rau củ & Trái cây', baseQty: 100, baseUnit: 'g', kcal: 16, p: 1.2, c: 3.2, f: 0.2, shopId: 'v7', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 bắp 500g', packPrice: 16000, isPantry: false },
  { id: 'dau_que', name: 'Đậu que luộc', cat: 'Rau củ & Trái cây', baseQty: 100, baseUnit: 'g', kcal: 39, p: 2.1, c: 7.3, f: 0.1, shopId: 'v3', store: 'supermarket', packSize: 250, packUnit: 'g', packLabel: '1 túi 250g', packPrice: 8600, isPantry: false },
  { id: 'dua_leo', name: 'Dưa leo', cat: 'Rau củ & Trái cây', baseQty: 100, baseUnit: 'g', kcal: 18, p: 0.8, c: 3.6, f: 0.1, shopId: 'v8', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 túi 500g', packPrice: 12000, isPantry: false },
  { id: 'xa_lach', name: 'Rau xà lách', cat: 'Rau củ & Trái cây', baseQty: 100, baseUnit: 'g', kcal: 18, p: 1.1, c: 4.1, f: 0.2, shopId: 'v9', store: 'kfm', packSize: 300, packUnit: 'g', packLabel: '1 gói 300g', packPrice: 16000, isPantry: false },
  { id: 'ca_chua', name: 'Cà chua (quả nhỏ 66g)', cat: 'Rau củ & Trái cây', baseQty: 66, baseUnit: 'g', kcal: 13, p: 0.6, c: 2.9, f: 0, shopId: 'v4', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 khay 500g', packPrice: 18300, isPantry: false },
  { id: 'rau_cu_3', name: 'Rau củ 3 loại tổng hợp', cat: 'Rau củ & Trái cây', baseQty: 100, baseUnit: 'g', kcal: 59, p: 2.4, c: 12.9, f: 0, shopId: 'v10', store: 'supermarket', packSize: 300, packUnit: 'g', packLabel: '1 gói 300g', packPrice: 22000, isPantry: false },
  { id: 'oi', name: 'Ổi (nguyên trái)', cat: 'Rau củ & Trái cây', baseQty: 100, baseUnit: 'g', kcal: 68, p: 2.6, c: 14.3, f: 1, shopId: 'v5', store: 'supermarket', packSize: 500, packUnit: 'g', packLabel: '1 túi 500g', packPrice: 6500, isPantry: false },
  { id: 'hanh_la', name: 'Hành lá (1 muỗng canh 6g)', cat: 'Rau củ & Trái cây', baseQty: 6, baseUnit: 'g', kcal: 2, p: 0.1, c: 0.3, f: 0, shopId: 'v6', store: 'supermarket', packSize: 100, packUnit: 'g', packLabel: '1 gói 100g', packPrice: 7200, isPantry: false },

  { id: 'sua_socola', name: 'Sữa Vinamilk Socola', cat: 'Sữa & Đồ uống', baseQty: 220, baseUnit: 'ml', kcal: 181, p: 6.4, c: 23.5, f: 6.8, shopId: 'd3', store: 'supermarket', packSize: 1, packUnit: 'bịch', packLabel: '1 bịch 220ml', packPrice: 8400, isPantry: false },
  { id: 'sua_chua', name: 'Sữa chua không đường Vinamilk', cat: 'Sữa & Đồ uống', baseQty: 100, baseUnit: 'g', kcal: 60, p: 3.7, c: 4.8, f: 3, shopId: 'd4', store: 'supermarket', packSize: 4, packUnit: 'hộp', packLabel: '1 lốc 4 hộp', packPrice: 27000, isPantry: false },

  { id: 'hat_bi', name: 'Hạt bí xanh rang', cat: 'Đồ khô & Gia vị', baseQty: 100, baseUnit: 'g', kcal: 574, p: 29.8, c: 14.7, f: 49, shopId: null, store: 'pantry', packSize: 500, packUnit: 'g', packLabel: '1 túi 500g', packPrice: 145000, isPantry: true },
  { id: 'cacao', name: 'Bột cacao nguyên chất', cat: 'Đồ khô & Gia vị', baseQty: 100, baseUnit: 'g', kcal: 288, p: 22, c: 26.8, f: 10.3, shopId: null, store: 'pantry', packSize: 250, packUnit: 'g', packLabel: '1 túi 250g', packPrice: 95000, isPantry: true },
  { id: 'dau_oliu', name: 'Dầu oliu Olivolà', cat: 'Đồ khô & Gia vị', baseQty: 1, baseUnit: 'ml', kcal: 9, p: 0, c: 0, f: 1, shopId: null, store: 'pantry', packSize: 250, packUnit: 'ml', packLabel: '1 chai 250ml', packPrice: 89000, isPantry: true },
  { id: 'dau_me', name: 'Dầu mè Meizan', cat: 'Đồ khô & Gia vị', baseQty: 1, baseUnit: 'ml', kcal: 9, p: 0, c: 0, f: 1, shopId: null, store: 'pantry', packSize: 250, packUnit: 'ml', packLabel: '1 chai 250ml', packPrice: 52000, isPantry: true },
  { id: 'dau_hao', name: 'Dầu hào Maggi', cat: 'Đồ khô & Gia vị', baseQty: 100, baseUnit: 'g', kcal: 94, p: 1.2, c: 22.8, f: 0, shopId: null, store: 'pantry', packSize: 350, packUnit: 'g', packLabel: '1 chai 350g', packPrice: 32000, isPantry: true },
  { id: 'nuoc_tuong', name: 'Nước tương Nhị Ca', cat: 'Đồ khô & Gia vị', baseQty: 100, baseUnit: 'ml', kcal: 9, p: 2, c: 0.3, f: 0, shopId: null, store: 'pantry', packSize: 500, packUnit: 'ml', packLabel: '1 chai 500ml', packPrice: 26000, isPantry: true },
  { id: 'tuong_ot', name: 'Tương ớt cay vừa Nam Dương (8g/cf)', cat: 'Đồ khô & Gia vị', baseQty: 8, baseUnit: 'g', kcal: 11, p: 0.1, c: 2.7, f: 0, shopId: null, store: 'pantry', packSize: 255, packUnit: 'g', packLabel: '1 chai 255g', packPrice: 16000, isPantry: true },
  { id: 'mayo', name: 'Xốt mayonnaise dịu ngọt', cat: 'Đồ khô & Gia vị', baseQty: 100, baseUnit: 'g', kcal: 903, p: 1, c: 21, f: 91, shopId: null, store: 'pantry', packSize: 260, packUnit: 'g', packLabel: '1 chai 260g', packPrice: 38000, isPantry: true },
  { id: 'mam_chua_ngot', name: 'Nước mắm chua ngọt', cat: 'Đồ khô & Gia vị', baseQty: 10, baseUnit: 'ml', kcal: 10, p: 0.2, c: 2.1, f: 0, shopId: null, store: 'pantry', packSize: 300, packUnit: 'ml', packLabel: '1 chai 300ml', packPrice: 35000, isPantry: true }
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

const PANTRY_ITEMS = [
  {
    foodId: 'hat_bi',
    name: 'Hạt bí xanh rang không muối',
    detail: '145.000đ / túi 500g — dùng 15–20g/lần bổ sung Magiê, Kẽm, Vitamin E',
    img: "../assets/images/items/shop_pumpkin_seeds.webp"
  },
  {
    foodId: 'cacao',
    name: 'Bột cacao nguyên chất không đường',
    detail: 'Pha 10g/ngày T2–T6 trước 15h cùng sữa socola 220ml',
    img: "../assets/images/items/shop_cacao_powder.webp"
  },
  {
    foodId: 'banh_trang',
    name: 'Bánh tráng cuốn mè đen Phương Nguyên',
    detail: 'Gói 200g giữ khô dùng 2–3 tuần (cuốn T3 tối & CN trưa)',
    img: "../assets/images/items/shop_pantry_staples.webp"
  },
  {
    foodId: 'com_st25',
    name: 'Gạo trắng ST25 & bộ gia vị Việt',
    detail: 'Dầu oliu Olivolà, dầu mè Meizan, dầu hào Maggi, nước tương Nhị Ca, tương ớt Nam Dương, mayonnaise dịu ngọt, nước mắm chua ngọt',
    img: "../assets/images/items/shop_pantry_staples.webp"
  }
];

const STORE_META = {
  all: { label: 'Tất cả nơi mua', short: 'Tất cả', tone: 'neutral' },
  kfm: { label: 'Kingfoodmart', short: 'Kingfoodmart', tone: 'orange' },
  supermarket: { label: 'Siêu thị', short: 'Siêu thị', tone: 'emerald' },
  market: { label: 'Chợ', short: 'Chợ', tone: 'sky' },
  pantry: { label: 'Tủ đồ khô', short: 'Đồ khô', tone: 'purple' }
};

const SHOPPING_ITEMS = [
  {
    id: 'p1', foodId: 'uc_ga', cat: 'Đạm & Trứng', store: 'kfm',
    name: 'Phi lê ức gà không da',
    img: ITEM_IMAGES.p1,
    week: { qty: '1 khay 500g', price: 52000 },
    packSize: 500, packUnit: 'g', packLabel: '1 khay 500g', packPrice: 52000,
    dayUsage: { T2: 125, T3: 125, T6: 125, CN: 125 },
    days: ['T2', 'T3', 'T6', 'CN'],
    lines: ['Chia 4 phần × 125g (xào dầu hào, áp chảo cuốn bánh tráng & bún gà xé)', 'Mua trọn 1 khay 500g Đợt 1 — đủ dùng cả tuần không cần mua lại Đợt 2']
  },
  {
    id: 'p2', foodId: 'ma_dui_ga', cat: 'Đạm & Trứng', store: 'kfm',
    name: 'Má đùi gà không xương, không da',
    img: ITEM_IMAGES.p2,
    week: { qty: '1 khay 500g', price: 59500 },
    packSize: 500, packUnit: 'g', packLabel: '1 khay 500g', packPrice: 59500,
    dayUsage: { T4: 170, T7: 165, CN: 165 },
    days: ['T4', 'T7', 'CN'],
    lines: ['Thịt mềm mọng, đã lọc sẵn da & xương (rim dầu hào dầu mè, rim tiêu)', 'Dùng cho: Trưa T4 (170g), Tối T7 (165g), Tối CN (165g)']
  },
  {
    id: 'p3', foodId: 'than_lon', cat: 'Đạm & Trứng', store: 'kfm',
    name: 'Thịt thăn lợn',
    img: ITEM_IMAGES.p3,
    week: { qty: '1 khay 400g', price: 69200 },
    packSize: 400, packUnit: 'g', packLabel: '1 khay 400g', packPrice: 69200,
    dayUsage: { T4: 300, T5: 100 },
    days: ['T4', 'T5'],
    lines: ['Chia 100g bằm nấu bún sáng T4, 200g luộc cuốn tối T4, 100g canh sáng T5', 'Mua trọn 1 khay 400g ở Đợt 1 — phần dư 100g để sáng T5 dùng']
  },
  {
    id: 'p10', foodId: 'suon_cot_let', cat: 'Đạm & Trứng', store: 'kfm',
    name: 'Sườn cốt lết heo',
    img: ITEM_IMAGES.p10,
    week: { qty: '1 khay 300g', price: 54000 },
    packSize: 300, packUnit: 'g', packLabel: '1 khay 300g', packPrice: 54000,
    dayUsage: { T5: 150, CN: 150 },
    days: ['T5', 'CN'],
    lines: ['Chia 2 miếng × 150g: rim tiêu dầu hào Trưa T5 & nướng cuốn bánh tráng Trưa CN', 'Chỉ cần mua ở Đợt 2 (T5–CN), Đợt 1 không dùng']
  },
  {
    id: 'p9', foodId: 'ca_saba', cat: 'Đạm & Trứng', store: 'kfm',
    name: 'Cá saba Na Uy phi lê',
    img: ITEM_IMAGES.p9,
    week: { qty: '1 gói 250g', price: 79900 },
    packSize: 250, packUnit: 'g', packLabel: '1 gói 250g', packPrice: 79900,
    dayUsage: { T3: 125, T6: 125 },
    days: ['T3', 'T6'],
    lines: ['Giàu Omega-3 EPA/DHA, Vitamin D & Selen — chia 2 bữa × 125g', 'Sốt cà chua hành lá Trưa T3 & áp chảo tương ớt dầu mè Tối T6']
  },
  {
    id: 'p4', foodId: 'ca_basa', cat: 'Đạm & Trứng', store: 'kfm',
    name: 'Cá basa phi lê VietGAP',
    img: ITEM_IMAGES.p4,
    week: { qty: '1 vỉ 300g', price: 40000 },
    packSize: 300, packUnit: 'g', packLabel: '1 vỉ 300g', packPrice: 40000,
    dayUsage: { T3: 150, T6: 150 },
    days: ['T3', 'T6'],
    lines: ['Nấu canh cải thìa nóng hổi ăn kèm cá saba — dễ nuốt, ngọt nước', 'Dùng cho: Trưa T3 (150g) và Tối T6 (150g)']
  },
  {
    id: 'p5', foodId: 'dui_bo', cat: 'Đạm & Trứng', store: 'supermarket',
    name: 'Thịt đùi bò nạc',
    img: ITEM_IMAGES.p5,
    week: { qty: '2 khay (400g)', price: 95000 },
    packSize: 200, packUnit: 'g', packLabel: '1 khay 200g', packPrice: 47500,
    dayUsage: { T2: 200, T7: 200 },
    days: ['T2', 'T7'],
    lines: ['Mỗi đợt mua 1 khay 200g cho thịt tươi mềm, giàu Kẽm & Sắt heme', 'Dùng cho: Bò xào đậu que Tối T2 & Bún bò xào Nam Bộ Trưa T7']
  },
  {
    id: 'p6', foodId: 'tom_the', cat: 'Đạm & Trứng', store: 'market',
    name: 'Tôm thẻ tươi (cả vỏ)',
    img: ITEM_IMAGES.p6,
    week: { qty: '3 túi (600g vỏ)', price: 120000 },
    packSize: 200, packUnit: 'g', packLabel: '1 túi 200g (cả vỏ)', packPrice: 40000,
    dayUsage: { T2: 200, T5: 200, T7: 200 },
    days: ['T2', 'T5', 'T7'],
    lines: ['200g tôm cả vỏ lột được ~140g thịt tôm tươi ngọt (20k/100g)', 'Dùng cho: Bún tôm Sáng T2, Canh tôm đậu hũ Tối T5, Tôm hấp tỏi Tối T7']
  },
  {
    id: 'p7', foodId: 'trung', cat: 'Đạm & Trứng', store: 'supermarket',
    name: 'Trứng gà công nghiệp',
    img: ITEM_IMAGES.p7,
    week: { qty: '2 vỉ (20 quả)', price: 56000 },
    packSize: 10, packUnit: 'quả', packLabel: '1 vỉ 10 quả', packPrice: 28000,
    dayUsage: { T2: 2, T3: 3, T4: 3, T5: 3, T6: 3, T7: 3, CN: 3 },
    days: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
    lines: ['T2: 2 quả, T3–CN: 3 quả/sáng (hết tròn 2 vỉ = 20 quả)', 'Đợt 1 mua 1 vỉ (dư 2 quả chuyển sang Đợt 2), Đợt 2 mua thêm 1 vỉ']
  },
  {
    id: 'p8', foodId: 'dau_hu', cat: 'Đạm & Trứng', store: 'supermarket',
    name: 'Đậu hũ ta Vị Nguyên',
    img: ITEM_IMAGES.p8,
    week: { qty: '1 hộp 280g', price: 13500 },
    packSize: 280, packUnit: 'g', packLabel: '1 hộp 280g', packPrice: 13500,
    dayUsage: { T5: 140, T6: 140 },
    days: ['T5', 'T6'],
    lines: ['Giảm tối đa xuống chỉ 1 hộp/tuần cho các món canh nóng dễ tiêu', 'Chỉ mua ở Đợt 2: Canh tôm đậu hũ cà chua (Tối T5) & Canh cá basa đậu hũ (Tối T6)']
  },

  {
    id: 'c4', foodId: 'bun_tuoi', cat: 'Tinh bột', store: 'supermarket',
    name: 'Bún tươi sợi nhỏ Ba Khánh',
    img: ITEM_IMAGES.c4,
    week: { qty: '2 gói (600g)', price: 24000 },
    packSize: 300, packUnit: 'g', packLabel: '1 gói 300g', packPrice: 12000,
    dayUsage: { T2: 100, T3: 75, T4: 125, T7: 130, CN: 170 },
    days: ['T2', 'T3', 'T4', 'T7', 'CN'],
    lines: ['Đợt 1 dùng tròn 1 gói 300g (T2, T3, T4); Đợt 2 dùng tròn 1 gói 300g (T7, CN)', 'Trụng nhanh nước sôi trước khi ăn bún canh hoặc cuốn bánh tráng']
  },
  {
    id: 'c2', foodId: 'khoai_lang', cat: 'Tinh bột', store: 'supermarket',
    name: 'Khoai lang mật',
    img: ITEM_IMAGES.c2,
    week: { qty: '1 túi 500g', price: 12500 },
    packSize: 500, packUnit: 'g', packLabel: '1 túi 500g', packPrice: 12500,
    dayUsage: { T2: 140, T3: 120, T5: 120, T6: 120 },
    days: ['T2', 'T3', 'T5', 'T6'],
    lines: ['Hấp mềm 1 lần dùng cho Tối T2, Sáng T3, Sáng T5, Sáng T6', 'Mua trọn 1 túi 500g ở Đợt 1 — đủ dùng đến hết tuần']
  },
  {
    id: 'c3', foodId: 'khoai_tay', cat: 'Tinh bột', store: 'supermarket',
    name: 'Khoai tây',
    img: ITEM_IMAGES.c3,
    week: { qty: '1 túi 500g', price: 15300 },
    packSize: 500, packUnit: 'g', packLabel: '1 túi 500g', packPrice: 15300,
    dayUsage: { T5: 170, T7: 330 },
    days: ['T5', 'T7'],
    lines: ['Dùng cho: Tối T5 (170g nướng chấm mayo), Sáng T7 (170g) & Tối T7 (160g)', 'Chỉ cần mua ở Đợt 2 (1 túi 500g)']
  },

  {
    id: 'v1', foodId: 'sup_lo', cat: 'Rau củ & Trái cây', store: 'supermarket',
    name: 'Súp lơ xanh',
    img: ITEM_IMAGES.v1,
    week: { qty: '1 bông 500g', price: 19000 },
    packSize: 500, packUnit: 'g', packLabel: '1 bông 500g', packPrice: 19000,
    dayUsage: { T2: 125, T4: 125, T6: 125, CN: 125 },
    days: ['T2', 'T4', 'T6', 'CN'],
    lines: ['Chia 4 phần × 125g (xào dầu hào ức gà, nấu canh & luộc chấm)', 'Mua 1 bông ~500g ở Đợt 1, bọc hộp lót khăn giấy giữ tươi giòn']
  },
  {
    id: 'v2', foodId: 'cai_thia', cat: 'Rau củ & Trái cây', store: 'kfm',
    name: 'Cải thìa VietGAP',
    img: ITEM_IMAGES.v2,
    week: { qty: '1 gói 300g', price: 18000 },
    packSize: 300, packUnit: 'g', packLabel: '1 gói 300g', packPrice: 18000,
    dayUsage: { T3: 150, T6: 150 },
    days: ['T3', 'T6'],
    lines: ['Chia 2 bữa × 150g nấu canh cá basa nóng hổi (Trưa T3 & Tối T6)', 'Mua trọn 1 gói 300g ở Đợt 1']
  },
  {
    id: 'v7', foodId: 'cai_thao', cat: 'Rau củ & Trái cây', store: 'supermarket',
    name: 'Cải thảo',
    img: ITEM_IMAGES.v7,
    week: { qty: '1 bắp 500g', price: 16000 },
    packSize: 500, packUnit: 'g', packLabel: '1 bắp 500g', packPrice: 16000,
    dayUsage: { T2: 125, T4: 125, T7: 125, CN: 125 },
    days: ['T2', 'T4', 'T7', 'CN'],
    lines: ['Rau ngọt mát dễ nấu canh & bún sáng (4 bữa × 125g)', 'Dùng cho: Tối T2, Sáng T4, Tối T7, Sáng CN']
  },
  {
    id: 'v3', foodId: 'dau_que', cat: 'Rau củ & Trái cây', store: 'supermarket',
    name: 'Đậu que',
    img: ITEM_IMAGES.v3,
    week: { qty: '2 túi (500g)', price: 17200 },
    packSize: 250, packUnit: 'g', packLabel: '1 túi 250g', packPrice: 8600,
    dayUsage: { T2: 125, T4: 125, T5: 125, CN: 125 },
    days: ['T2', 'T4', 'T5', 'CN'],
    lines: ['Đợt 1 mua 1 túi 250g (T2, T4); Đợt 2 mua 1 túi 250g (T5, CN)', 'Xào tỏi dầu hào với bò/sườn hoặc luộc chấm nước tương Nhị Ca']
  },
  {
    id: 'v8', foodId: 'dua_leo', cat: 'Rau củ & Trái cây', store: 'supermarket',
    name: 'Dưa leo',
    img: ITEM_IMAGES.v8,
    week: { qty: '1 túi 500g', price: 12000 },
    packSize: 500, packUnit: 'g', packLabel: '1 túi 500g', packPrice: 12000,
    dayUsage: { T3: 100, T4: 100, T5: 100, T7: 100, CN: 100 },
    days: ['T3', 'T4', 'T5', 'T7', 'CN'],
    lines: ['Thanh mát giải ngán cho các món cuốn bánh tráng & bún trộn (5 bữa × 100g)', 'Bảo quản ngăn rau giữ giòn trọn tuần']
  },
  {
    id: 'v9', foodId: 'xa_lach', cat: 'Rau củ & Trái cây', store: 'kfm',
    name: 'Rau xà lách',
    img: ITEM_IMAGES.v9,
    week: { qty: '1 gói 300g', price: 16000 },
    packSize: 300, packUnit: 'g', packLabel: '1 gói 300g', packPrice: 16000,
    dayUsage: { T3: 75, T4: 75, T7: 75, CN: 75 },
    days: ['T3', 'T4', 'T7', 'CN'],
    lines: ['Ăn sống cuốn bánh tráng mè đen, cuốn thịt luộc & trộn bún bò (4 bữa × 75g)', 'Rửa ráo, để hộp lót giấy ăn giữ giòn xanh']
  },
  {
    id: 'v4', foodId: 'ca_chua', cat: 'Rau củ & Trái cây', store: 'supermarket',
    name: 'Cà chua',
    img: ITEM_IMAGES.v4,
    week: { qty: '1 khay 500g', price: 18300 },
    packSize: 500, packUnit: 'g', packLabel: '1 khay 500g', packPrice: 18300,
    dayUsage: { T2: 200, T3: 100, T5: 100, T7: 100 },
    days: ['T2', 'T3', 'T5', 'T7'],
    lines: ['Nấu bún tôm, canh cải thảo, sốt cá saba, canh tôm đậu hũ & trứng chiên cà chua', 'Giàu Lycopene dễ hấp thu khi nấu chín cùng dầu oliu hoặc cá']
  },
  {
    id: 'v10', foodId: 'rau_cu_3', cat: 'Rau củ & Trái cây', store: 'supermarket',
    name: 'Rau củ 3 loại tổng hợp',
    img: ITEM_IMAGES.v10,
    week: { qty: '1 gói 300g', price: 22000 },
    packSize: 300, packUnit: 'g', packLabel: '1 gói 300g', packPrice: 22000,
    dayUsage: { T7: 150, CN: 150 },
    days: ['T7', 'CN'],
    lines: ['Tiện lợi cho bữa tối cuối tuần (xào nhẹ dầu hào hoặc hấp nhanh)', 'Chỉ cần mua 1 gói 300g ở Đợt 2 (Tối T7 & Tối CN)']
  },
  {
    id: 'v5', foodId: 'oi', cat: 'Rau củ & Trái cây', store: 'supermarket',
    name: 'Ổi (nguyên trái)',
    img: ITEM_IMAGES.v5,
    week: { qty: '2 túi (~1kg)', price: 13000 },
    packSize: 500, packUnit: 'g', packLabel: '1 túi 500g', packPrice: 6500,
    dayUsage: { T3: 165, T4: 165, T5: 170, T6: 165, T7: 165, CN: 170 },
    days: ['T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
    lines: ['6 lần × 140g phần ăn (~165–170g nguyên trái/lần), giàu Vitamin C tự nhiên', 'Đợt 1 mua 1 túi 500g (dư 170g chuyển Đợt 2), Đợt 2 mua thêm 1 túi 500g']
  },
  {
    id: 'v6', foodId: 'hanh_la', cat: 'Rau củ & Trái cây', store: 'supermarket',
    name: 'Hành lá',
    img: ITEM_IMAGES.v6,
    week: { qty: '1 gói 100g', price: 7200 },
    packSize: 100, packUnit: 'g', packLabel: '1 gói 100g', packPrice: 7200,
    dayUsage: { T2: 18, T3: 18, T4: 12, T5: 18, T6: 12, T7: 12, CN: 10 },
    days: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
    lines: ['Cắt khúc trữ hộp lót giấy ăn để thơm tươi trọn tuần', 'Tạo mùi thơm đặc trưng cho bún canh, trứng chiên, sốt cà chua & món rim']
  },

  {
    id: 'd3', foodId: 'sua_socola', cat: 'Sữa & Đồ uống', store: 'supermarket',
    name: 'Sữa Vinamilk Socola bịch 220ml',
    img: ITEM_IMAGES.d3,
    week: { qty: '5 bịch (220ml)', price: 42000 },
    packSize: 1, packUnit: 'bịch', packLabel: '1 bịch 220ml', packPrice: 8400,
    dayUsage: { T2: 1, T3: 1, T4: 1, T5: 1, T6: 1 },
    days: ['T2', 'T3', 'T4', 'T5', 'T6'],
    lines: ['Bữa phụ chiều T2–T6 tại công ty pha cùng 10g bột cacao nguyên chất (trước 15h)', 'Đợt 1 mua 3 bịch (T2–T4), Đợt 2 mua 2 bịch (T5–T6)']
  },
  {
    id: 'd4', foodId: 'sua_chua', cat: 'Sữa & Đồ uống', store: 'supermarket',
    name: 'Sữa chua không đường Vinamilk',
    img: ITEM_IMAGES.d4,
    week: { qty: '1 lốc (4 hộp 100g)', price: 27000 },
    packSize: 4, packUnit: 'hộp', packLabel: '1 lốc 4 hộp', packPrice: 27000,
    dayUsage: { T3: 1, T6: 1, T7: 1, CN: 1 },
    days: ['T3', 'T6', 'T7', 'CN'],
    lines: ['Bổ sung lợi khuẩn hỗ trợ tiêu hóa nhẹ nhàng thay thế hoàn toàn sữa đậu nành', 'Mua trọn 1 lốc 4 hộp ở Đợt 1 — dùng cho T3, T6, T7, CN']
  }
];

const CACAO_OFFICE_SNACK = {
  type: 'Phụ',
  title: 'Sữa socola pha bột cacao nguyên chất',
  method: 'Trước 15h, tiện mang đi làm',
  imgKey: 'cacao',
  items: [
    foodEntry('sua_socola', 220, 'Sữa tươi Vinamilk Socola (bịch 220ml)'),
    foodEntry('cacao', 10, 'Bột cacao nguyên chất không đường (10g)')
  ]
};

const MEAL_PLAN = [
  {
    id: 'T2', label: 'Thứ 2', short: 'T2', tag: 'Khởi động nhẹ bụng',
    meals: [
      {
        type: 'Sáng', title: 'Bún tôm thẻ cà chua hành lá & trứng chần', method: 'Nấu canh nhanh 10\'', imgKey: 'shrimp',
        items: [
          foodEntry('bun_tuoi', 100, 'Bún tươi sợi nhỏ Ba Khánh (100g)'),
          foodEntry('tom_the', 140, 'Tôm thẻ tươi bóc vỏ (140g thịt ~ 200g cả vỏ)'),
          foodEntry('trung', 2, 'Trứng gà chần nước dùng (2 quả)'),
          foodEntry('ca_chua', 100, 'Cà chua xào tạo màu nước dùng (100g)'),
          foodEntry('hanh_la', 12, 'Hành lá thái nhỏ (12g)'),
          foodEntry('nuoc_tuong', 10, 'Nước tương Nhị Ca nêm (10ml)'),
          foodEntry('dau_oliu', 4, 'Dầu oliu Olivolà phi tỏi cà chua (4ml)')
        ]
      },
      {
        type: 'Trưa', title: 'Ức gà xào dầu hào súp lơ xanh & cơm ST25', method: 'Xào nhanh, mang cơm hộp', imgKey: 'chicken',
        items: [
          foodEntry('uc_ga', 125, 'Ức gà không da thái lát xào mềm (125g)'),
          foodEntry('sup_lo', 125, 'Súp lơ xanh chần rồi xào giòn (125g)'),
          foodEntry('dau_hao', 12, 'Dầu hào Maggi ướp & xào sốt (12g)'),
          foodEntry('dau_oliu', 5, 'Dầu oliu Olivolà xào tỏi (5ml)'),
          foodEntry('hanh_la', 6, 'Hành lá rắc thơm (6g)'),
          foodEntry('com_st25', 120, 'Cơm trắng ST25 nóng mềm (120g chín)')
        ]
      },
      CACAO_OFFICE_SNACK,
      {
        type: 'Tối', title: 'Đùi bò xào tỏi đậu que, canh cải thảo & khoai lang', method: 'Xào nhanh + Nấu canh', imgKey: 'beef',
        items: [
          foodEntry('dui_bo', 200, 'Thịt đùi bò nạc thái mỏng xào lửa lớn (200g)'),
          foodEntry('dau_que', 125, 'Đậu que xào giòn cùng bò (125g)'),
          foodEntry('cai_thao', 125, 'Cải thảo nấu canh nóng (125g)'),
          foodEntry('ca_chua', 100, 'Cà chua nấu canh ngọt thanh (100g)'),
          foodEntry('dau_hao', 12, 'Dầu hào Maggi ướp bò (12g)'),
          foodEntry('dau_oliu', 5, 'Dầu oliu Olivolà xào tỏi (5ml)'),
          foodEntry('khoai_lang', 140, 'Khoai lang mật hấp mềm (140g)'),
          foodEntry('hat_bi', 20, 'Hạt bí xanh rang nhâm nhi sau bữa (20g)')
        ]
      }
    ]
  },
  {
    id: 'T3', label: 'Thứ 3', short: 'T3', tag: 'Cá biển sốt cà & Cuốn Việt',
    meals: [
      {
        type: 'Sáng', title: 'Trứng ốp la lòng đào, khoai lang & sữa chua', method: 'Áp chảo + Ăn liền', imgKey: 'potato',
        items: [
          foodEntry('trung', 3, 'Trứng gà ốp la lòng đào mềm (3 quả)'),
          foodEntry('tuong_ot', 8, 'Tương ớt Nam Dương chấm trứng (8g)'),
          foodEntry('hanh_la', 6, 'Hành lá rắc mặt trứng (6g)'),
          foodEntry('khoai_lang', 120, 'Khoai lang mật hấp mềm (120g)'),
          foodEntry('sua_chua', 100, 'Sữa chua không đường Vinamilk (1 hộp 100g)')
        ]
      },
      {
        type: 'Trưa', title: 'Cá saba sốt cà chua & canh cá basa cải thìa', method: 'Sốt chảo + Canh nóng', imgKey: 'basa',
        items: [
          foodEntry('ca_saba', 125, 'Cá saba Na Uy áp chảo sốt cà chua (125g)'),
          foodEntry('ca_basa', 150, 'Cá basa phi lê nấu canh cải thìa (150g)'),
          foodEntry('ca_chua', 100, 'Cà chua băm làm sốt đậm đà (100g)'),
          foodEntry('cai_thia', 150, 'Cải thìa nấu canh ngọt (150g)'),
          foodEntry('hanh_la', 12, 'Hành lá thả canh & sốt cá (12g)'),
          foodEntry('com_st25', 80, 'Cơm trắng ST25 (80g chín)')
        ]
      },
      CACAO_OFFICE_SNACK,
      {
        type: 'Tối', title: 'Bánh tráng cuốn mè đen ức gà áp chảo & mắm chua ngọt', method: 'Áp chảo + Cuốn tươi', imgKey: 'chicken',
        items: [
          foodEntry('uc_ga', 125, 'Ức gà không da áp chảo xắt thanh mềm (125g)'),
          foodEntry('dau_oliu', 4, 'Dầu oliu Olivolà áp chảo (4ml)'),
          foodEntry('banh_trang', 35, 'Bánh tráng cuốn mè đen Phương Nguyên (35g)'),
          foodEntry('bun_tuoi', 75, 'Bún tươi sợi nhỏ Ba Khánh cuốn kèm (75g)'),
          foodEntry('xa_lach', 75, 'Rau xà lách tươi (75g)'),
          foodEntry('dua_leo', 100, 'Dưa leo thái thanh giòn (100g)'),
          foodEntry('mam_chua_ngot', 20, 'Nước mắm chua ngọt chấm cuốn (20ml)'),
          foodEntry('oi', 140, 'Ổi tươi tráng miệng (140g phần ăn)')
        ]
      }
    ]
  },
  {
    id: 'T4', label: 'Thứ 4', short: 'T4', tag: 'Mâm cơm gia đình Việt',
    meals: [
      {
        type: 'Sáng', title: 'Bún thịt thăn bằm cải thảo hành lá & trứng chần', method: 'Nấu canh nhanh 10\'', imgKey: 'pork',
        items: [
          foodEntry('bun_tuoi', 125, 'Bún tươi sợi nhỏ Ba Khánh (125g)'),
          foodEntry('than_lon', 100, 'Thịt thăn lợn bằm nấu nước dùng ngọt (100g)'),
          foodEntry('trung', 3, 'Trứng gà chần lòng đào (3 quả)'),
          foodEntry('cai_thao', 125, 'Cải thảo nấu mềm ngọt nước (125g)'),
          foodEntry('hanh_la', 12, 'Hành lá thái nhỏ (12g)'),
          foodEntry('nuoc_tuong', 10, 'Nước tương Nhị Ca nêm (10ml)'),
          foodEntry('oi', 140, 'Ổi tươi tráng miệng (140g phần ăn)')
        ]
      },
      {
        type: 'Trưa', title: 'Má đùi gà rim dầu hào dầu mè & đậu que luộc', method: 'Rim chảo + Luộc, cơm hộp', imgKey: 'chicken_thigh',
        items: [
          foodEntry('ma_dui_ga', 170, 'Má đùi gà bỏ da rim đậm đà (170g)'),
          foodEntry('dau_hao', 12, 'Dầu hào Maggi rim bóng mượt (12g)'),
          foodEntry('dau_me', 3, 'Dầu mè Meizan dậy mùi thơm (3ml)'),
          foodEntry('dau_que', 125, 'Đậu que luộc xanh giòn (125g)'),
          foodEntry('nuoc_tuong', 10, 'Nước tương Nhị Ca chấm rau (10ml)'),
          foodEntry('com_st25', 100, 'Cơm trắng ST25 (100g chín)')
        ]
      },
      CACAO_OFFICE_SNACK,
      {
        type: 'Tối', title: 'Thịt thăn lợn luộc cuốn rau sống chấm mắm chua ngọt', method: 'Luộc mềm + Canh rau', imgKey: 'pork',
        items: [
          foodEntry('than_lon', 200, 'Thịt thăn lợn luộc thái mỏng mềm ngọt (200g)'),
          foodEntry('xa_lach', 75, 'Rau xà lách cuốn thịt (75g)'),
          foodEntry('dua_leo', 100, 'Dưa leo thái lát ăn kèm (100g)'),
          foodEntry('mam_chua_ngot', 20, 'Nước mắm chua ngọt tỏi ớt (20ml)'),
          foodEntry('sup_lo', 125, 'Súp lơ xanh luộc nước luộc thịt làm canh (125g)'),
          foodEntry('com_st25', 90, 'Cơm trắng ST25 (90g chín)'),
          foodEntry('hat_bi', 15, 'Hạt bí xanh rang (15g)')
        ]
      }
    ]
  },
  {
    id: 'T5', label: 'Thứ 5', short: 'T5', tag: 'Sườn rim tiêu & Canh tôm đậu hũ',
    meals: [
      {
        type: 'Sáng', title: 'Canh thịt thăn hành lá, trứng ốp la & khoai lang', method: 'Canh nhanh + Áp chảo', imgKey: 'potato',
        items: [
          foodEntry('than_lon', 100, 'Thịt thăn lợn nấu canh gừng hành ấm bụng (100g)'),
          foodEntry('trung', 3, 'Trứng gà ốp la chấm nước tương (3 quả)'),
          foodEntry('nuoc_tuong', 10, 'Nước tương Nhị Ca (10ml)'),
          foodEntry('hanh_la', 6, 'Hành lá thái khúc (6g)'),
          foodEntry('khoai_lang', 120, 'Khoai lang mật hấp mềm (120g)'),
          foodEntry('oi', 140, 'Ổi tươi tráng miệng (140g phần ăn)')
        ]
      },
      {
        type: 'Trưa', title: 'Sườn cốt lết áp chảo rim tiêu dầu hào & đậu que', method: 'Rim chảo, mang cơm hộp', imgKey: 'pork',
        items: [
          foodEntry('suon_cot_let', 150, 'Sườn cốt lết dần mềm áp chảo rim tiêu (150g)'),
          foodEntry('dau_hao', 12, 'Dầu hào Maggi rim thấm vị (12g)'),
          foodEntry('tuong_ot', 8, 'Tương ớt Nam Dương tạo màu cay nhẹ (8g)'),
          foodEntry('dau_que', 125, 'Đậu que xào tỏi nước lọc (125g)'),
          foodEntry('com_st25', 90, 'Cơm trắng ST25 (90g chín)')
        ]
      },
      CACAO_OFFICE_SNACK,
      {
        type: 'Tối', title: 'Canh tôm thẻ đậu hũ cà chua & khoai tây nướng mayo', method: 'Nấu canh + NCKD', imgKey: 'shrimp',
        items: [
          foodEntry('tom_the', 140, 'Tôm thẻ tươi bóc vỏ nấu canh ngọt (140g thịt ~ 200g vỏ)'),
          foodEntry('dau_hu', 140, 'Đậu hũ ta Vị Nguyên cắt miếng mềm (140g)'),
          foodEntry('ca_chua', 100, 'Cà chua nấu canh thanh mát (100g)'),
          foodEntry('hanh_la', 12, 'Hành lá thả canh thơm (12g)'),
          foodEntry('khoai_tay', 170, 'Khoai tây hấp rồi nướng NCKD mềm béo (170g)'),
          foodEntry('mayo', 10, 'Xốt mayonnaise dịu ngọt chấm khoai (10g)'),
          foodEntry('dua_leo', 100, 'Dưa leo ăn kèm giải ngán (100g)')
        ]
      }
    ]
  },
  {
    id: 'T6', label: 'Thứ 6', short: 'T6', tag: 'Cá biển & Canh thanh nhẹ',
    meals: [
      {
        type: 'Sáng', title: 'Trứng luộc lòng đào, khoai lang mật & sữa chua', method: 'Luộc + Ăn liền', imgKey: 'yogurt_snack',
        items: [
          foodEntry('trung', 3, 'Trứng gà luộc lòng đào chấm nước tương (3 quả)'),
          foodEntry('nuoc_tuong', 10, 'Nước tương Nhị Ca tiêu chanh (10ml)'),
          foodEntry('khoai_lang', 120, 'Khoai lang mật hấp mềm (120g)'),
          foodEntry('sua_chua', 100, 'Sữa chua không đường Vinamilk (1 hộp 100g)'),
          foodEntry('oi', 140, 'Ổi tươi giàu Vitamin C (140g phần ăn)')
        ]
      },
      {
        type: 'Trưa', title: 'Ức gà xào dầu hào súp lơ xanh & cơm ST25', method: 'Xào nhanh, mang cơm hộp', imgKey: 'chicken',
        items: [
          foodEntry('uc_ga', 125, 'Ức gà không da thái lát xào dầu hào (125g)'),
          foodEntry('sup_lo', 125, 'Súp lơ xanh xào giòn ngọt (125g)'),
          foodEntry('dau_hao', 12, 'Dầu hào Maggi (12g)'),
          foodEntry('dau_oliu', 3, 'Dầu oliu Olivolà (3ml)'),
          foodEntry('hanh_la', 6, 'Hành lá thơm (6g)'),
          foodEntry('com_st25', 90, 'Cơm trắng ST25 (90g chín)')
        ]
      },
      CACAO_OFFICE_SNACK,
      {
        type: 'Tối', title: 'Cá saba áp chảo tương ớt dầu mè & canh cá basa đậu hũ', method: 'Áp chảo + Canh nóng', imgKey: 'basa',
        items: [
          foodEntry('ca_saba', 125, 'Cá saba Na Uy áp chảo lót giấy nến (125g)'),
          foodEntry('tuong_ot', 8, 'Tương ớt Nam Dương phết sốt (8g)'),
          foodEntry('dau_me', 2, 'Dầu mè Meizan thơm béo (2ml)'),
          foodEntry('ca_basa', 150, 'Cá basa phi lê nấu canh nóng (150g)'),
          foodEntry('dau_hu', 140, 'Đậu hũ ta Vị Nguyên nấu canh mềm (140g)'),
          foodEntry('cai_thia', 150, 'Cải thìa nấu canh (150g)'),
          foodEntry('hanh_la', 6, 'Hành lá rắc canh (6g)'),
          foodEntry('com_st25', 50, 'Cơm trắng ST25 ăn kèm canh (50g chín)')
        ]
      }
    ]
  },
  {
    id: 'T7', label: 'Thứ 7', short: 'T7', tag: 'Bún bò xào Nam Bộ cuối tuần',
    meals: [
      {
        type: 'Sáng', title: 'Trứng chiên cà chua hành lá & khoai tây áp chảo', method: 'Chảo mềm 10\'', imgKey: 'potato',
        items: [
          foodEntry('trung', 3, 'Trứng gà chiên mềm cùng cà chua hành lá (3 quả)'),
          foodEntry('ca_chua', 100, 'Cà chua xào chín ngọt (100g)'),
          foodEntry('hanh_la', 12, 'Hành lá thái nhỏ (12g)'),
          foodEntry('dau_oliu', 3, 'Dầu oliu Olivolà tráng chảo (3ml)'),
          foodEntry('khoai_tay', 170, 'Khoai tây hấp áp chảo nhẹ (170g)'),
          foodEntry('oi', 140, 'Ổi tươi tráng miệng (140g phần ăn)')
        ]
      },
      {
        type: 'Trưa', title: 'Bún bò xào Nam Bộ rau sống & mắm chua ngọt', method: 'Xào nhanh + Trộn bún', imgKey: 'beef',
        items: [
          foodEntry('dui_bo', 200, 'Thịt đùi bò nạc ướp dầu hào xào sả tỏi (200g)'),
          foodEntry('dau_hao', 10, 'Dầu hào Maggi ướp bò (10g)'),
          foodEntry('dau_oliu', 4, 'Dầu oliu Olivolà xào lửa lớn (4ml)'),
          foodEntry('bun_tuoi', 130, 'Bún tươi sợi nhỏ Ba Khánh (130g)'),
          foodEntry('xa_lach', 75, 'Rau xà lách cắt nhỏ (75g)'),
          foodEntry('dua_leo', 100, 'Dưa leo thái sợi giòn (100g)'),
          foodEntry('mam_chua_ngot', 25, 'Nước mắm chua ngọt chan bún (25ml)')
        ]
      },
      {
        type: 'Phụ', title: 'Sữa chua không đường & hạt bí xanh', method: 'Ăn liền', imgKey: 'yogurt_snack',
        items: [
          foodEntry('sua_chua', 100, 'Sữa chua không đường Vinamilk (1 hộp 100g)'),
          foodEntry('hat_bi', 15, 'Hạt bí xanh rang giòn bùi (15g)')
        ]
      },
      {
        type: 'Tối', title: 'Má đùi gà áp chảo dầu mè, tôm hấp tỏi & canh cải thảo', method: 'Áp chảo + Hấp + Canh', imgKey: 'chicken_thigh',
        items: [
          foodEntry('ma_dui_ga', 165, 'Má đùi gà bỏ da áp chảo sốt dầu hào (165g)'),
          foodEntry('tom_the', 140, 'Tôm thẻ tươi hấp tỏi gừng ngọt thịt (140g thịt ~ 200g vỏ)'),
          foodEntry('rau_cu_3', 150, 'Rau củ 3 loại tổng hợp xào nhẹ (150g)'),
          foodEntry('cai_thao', 125, 'Cải thảo nấu canh thanh mát (125g)'),
          foodEntry('dau_hao', 12, 'Dầu hào Maggi (12g)'),
          foodEntry('dau_me', 3, 'Dầu mè Meizan thơm béo (3ml)'),
          foodEntry('khoai_tay', 160, 'Khoai tây hấp mềm (160g)')
        ]
      }
    ]
  },
  {
    id: 'CN', label: 'Chủ nhật', short: 'CN', tag: 'Bún gà xé & Sườn cuốn bánh tráng',
    meals: [
      {
        type: 'Sáng', title: 'Bún ức gà xé cải thảo hành lá & trứng chần', method: 'Nấu nước dùng 12\'', imgKey: 'chicken',
        items: [
          foodEntry('bun_tuoi', 90, 'Bún tươi sợi nhỏ Ba Khánh (90g)'),
          foodEntry('uc_ga', 125, 'Ức gà luộc xé sợi mềm không khô (125g)'),
          foodEntry('trung', 3, 'Trứng gà chần nước dùng (3 quả)'),
          foodEntry('cai_thao', 125, 'Cải thảo nấu ngọt nước dùng (125g)'),
          foodEntry('hanh_la', 10, 'Hành lá thả tô bún nóng (10g)'),
          foodEntry('nuoc_tuong', 10, 'Nước tương Nhị Ca nêm (10ml)'),
          foodEntry('sua_chua', 100, 'Sữa chua không đường Vinamilk (1 hộp 100g)')
        ]
      },
      {
        type: 'Trưa', title: 'Sườn cốt lết nướng cuốn bánh tráng mè đen chấm mắm', method: 'NCKD / Áp chảo + Cuốn', imgKey: 'pork',
        items: [
          foodEntry('suon_cot_let', 150, 'Sườn cốt lết nướng sốt tương ớt dầu hào cắt lát (150g)'),
          foodEntry('dau_hao', 10, 'Dầu hào Maggi ướp sườn (10g)'),
          foodEntry('tuong_ot', 8, 'Tương ớt Nam Dương phết nướng (8g)'),
          foodEntry('banh_trang', 35, 'Bánh tráng cuốn mè đen Phương Nguyên (35g)'),
          foodEntry('bun_tuoi', 80, 'Bún tươi sợi nhỏ Ba Khánh cuốn kèm (80g)'),
          foodEntry('xa_lach', 75, 'Rau xà lách tươi (75g)'),
          foodEntry('dua_leo', 100, 'Dưa leo thái thanh (100g)'),
          foodEntry('mam_chua_ngot', 25, 'Nước mắm chua ngọt chấm cuốn (25ml)')
        ]
      },
      {
        type: 'Phụ', title: 'Ổi tươi & hạt bí xanh rang', method: 'Ăn liền', imgKey: 'yogurt_snack',
        items: [
          foodEntry('oi', 140, 'Ổi tươi giòn ngọt (140g phần ăn)'),
          foodEntry('hat_bi', 15, 'Hạt bí xanh rang không muối (15g)')
        ]
      },
      {
        type: 'Tối', title: 'Má đùi gà rim tiêu, rau củ 3 loại & súp lơ đậu que', method: 'Rim chảo + Luộc', imgKey: 'chicken_thigh',
        items: [
          foodEntry('ma_dui_ga', 165, 'Má đùi gà bỏ da rim tiêu dầu hào (165g)'),
          foodEntry('dau_hao', 12, 'Dầu hào Maggi rim sánh (12g)'),
          foodEntry('dau_oliu', 3, 'Dầu oliu Olivolà (3ml)'),
          foodEntry('rau_cu_3', 150, 'Rau củ 3 loại xào nhẹ nước lọc (150g)'),
          foodEntry('sup_lo', 125, 'Súp lơ xanh luộc chấm nước rim (125g)'),
          foodEntry('dau_que', 125, 'Đậu que luộc giòn (125g)'),
          foodEntry('com_st25', 70, 'Cơm trắng ST25 (70g chín)')
        ]
      }
    ]
  }
];

const PREP_STEPS = [
  {
    id: 's1', time: 'Phút 0–15', title: 'Đi chợ gọn theo 2 đợt khớp nguyên pack siêu thị',
    bullets: [
      'Đợt 1 (T2–T4): mua trọn các khay thịt/cá dùng cả tuần (ức gà 500g, má đùi 500g, thăn lợn 400g, cá saba 250g, cá basa 300g), 1 khay bò 200g, 200g tôm chợ, 1 vỉ trứng, 1 gói bún 300g, rau xanh, sữa chua lốc 4 hộp & 3 bịch sữa socola.',
      'Đợt 2 (T5–CN): hệ thống tự trừ toàn bộ phần dư từ Đợt 1 — chỉ cần mua thêm sườn cốt lết 300g, 1 hộp đậu hũ, khoai tây 500g, rau củ 3 loại, bò 200g, tôm chợ 400g, 1 vỉ trứng, 1 gói bún 300g, đậu que, ổi & 2 bịch sữa socola.',
      'Nếu thực tế siêu thị thiếu/khác định lượng, nhấn nút bút chì Edit trên từng món để nhập đúng số lượng đã mua — tồn kho đợt sau sẽ tự tính lại.'
    ],
    tip: 'Kiểm tra tủ gia vị Việt (dầu hào Maggi, nước tương Nhị Ca, dầu mè Meizan, tương ớt Nam Dương, mắm chua ngọt, bánh tráng mè đen) trong mục Kho & Giá.'
  },
  {
    id: 's2', time: 'Phút 15–30', title: 'Sơ chế & ướp sẵn đạm kiểu Việt cho mềm ngọt',
    bullets: [
      'Ức gà cắt lát mỏng vừa ăn, ướp nhẹ dầu hào + tiêu + tỏi băm (chia 4 túi zip × 125g) — khi xào lửa nhanh sẽ mọng nước, hoàn toàn không khô.',
      'Má đùi gà chia 3 phần (170g, 165g, 165g) ướp dầu hào + xíu dầu mè; thịt thăn lợn cắt 100g bằm sẵn nấu bún sáng T4, 200g để nguyên khối luộc tối T4.',
      'Cá saba chia 2 phần × 125g: phần T3 hạ ngăn mát tối T2; phần T6 giữ ngăn đông, rã đông ngăn mát tối T5.'
    ],
    tip: 'Băm tỏi trước rồi để nghỉ 10 phút giúp kích hoạt hoạt chất allicin kháng viêm và dậy mùi thơm khi phi.'
  },
  {
    id: 's3', time: 'Phút 30–45', title: 'Rửa rau sống & chuẩn bị rau nấu canh/xào',
    bullets: [
      'Xà lách, dưa leo rửa sạch ngâm nước muối loãng, quay thật ráo rồi cất hộp lót khăn giấy ăn — giữ giòn 4–5 ngày cho món cuốn bánh tráng & bún bò.',
      'Súp lơ xanh cắt miếng vừa ăn; cải thìa, cải thảo tách lá; đậu que tước xơ; hành lá cắt khúc cất hộp riêng.',
      'Cà chua & ổi rửa sạch để ráo ngăn mát.'
    ],
    tip: 'Súp lơ xanh cắt xong nghỉ 10–15 phút rồi chần nhanh trước khi xào dầu hào sẽ giữ màu xanh mướt và bảo toàn Sulforaphane.'
  },
  {
    id: 's4', time: 'Phút 45–60', title: 'Hấp khoai, nấu cơm ST25 & xếp sữa mang đi làm',
    bullets: [
      'Hấp sẵn 500g khoai lang mật ở Đợt 1 (và 500g khoai tây ở Đợt 2), để nguội rồi chia hộp ngăn mát — sáng chỉ cần quay vi sóng 60–90 giây là mềm ấm.',
      'Nấu cơm trắng ST25 chia sẵn hộp cho bữa trưa T2–T6 (80–120g chín/hộp) để sáng đi làm chỉ cần đóng hộp món mặn vừa nấu hoặc nấu từ tối hôm trước.',
      'Xếp sẵn 5 bịch sữa socola 220ml cùng hũ cacao 10g/ngày mang lên công ty (uống trước 15h).'
    ],
    tip: 'Khoai & cơm nấu chín để nguội rồi hâm lại giúp tạo tinh bột kháng (resistant starch) tốt cho hệ vi sinh ruột và êm bụng hơn.'
  }
];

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
      'Tỷ lệ chuẩn 1.00× theo thực đơn Việt 7 ngày (TB ~1.760 kcal / 144,6g P / 59,1g F).',
      'Bỏ hoàn toàn sữa đậu nành, giảm đậu hũ còn 1 hộp/tuần giúp nhẹ bụng dễ tiêu, ưu tiên cá saba, thịt nạc, tôm tươi, trứng & rau xanh.',
      'Kết hợp tập kháng lực 3–4 buổi/tuần và ngủ đủ 7–8 tiếng.'
    ]
  },
  {
    id: 'female_tone',
    name: 'Nữ — Săn chắc & dưỡng da',
    short: 'Nữ (0.82×)',
    scale: 0.82,
    kcal: 1450,
    protein: '105–120g',
    water: '1,9–2,3L',
    badge: '×0.82 khẩu phần',
    notes: [
      'Giảm cơm/bún/khoai & khẩu phần thịt xuống ~80% nhưng giữ đủ rau xanh, ổi và cà chua chín.',
      'Ưu tiên Sắt heme (bò) + Vitamin C (ổi/súp lơ) và không cắt chất béo dưới 40–45g/ngày.'
    ]
  },
  {
    id: 'active_bulk',
    name: 'Vận động nhiều — Tăng cơ',
    short: 'Tăng cơ (1.26×)',
    scale: 1.26,
    kcal: 2200,
    protein: '150–170g',
    water: '2,8–3,5L',
    badge: '×1.26 khẩu phần',
    notes: [
      'Tăng chủ yếu cơm ST25, bún tươi, khoai lang/khoai tây quanh buổi tập để hồi phục glycogen.',
      'Giữ bữa chính 30–45g đạm sau tập và có thể cân nhắc Creatine 3–5g/ngày.'
    ]
  },
  {
    id: 'senior_50',
    name: 'Trung niên / Cao tuổi (50+)',
    short: '50+ (0.91×)',
    scale: 0.91,
    kcal: 1600,
    protein: '115–130g',
    water: '1,8–2,2L',
    badge: '×0.91 khẩu phần',
    notes: [
      'Chia đều đạm 25–30g mỗi bữa để chống mất cơ; ưu tiên món canh nóng, cá, trứng lòng đào & sữa chua.',
      'Giảm lượng dầu hào/nước mắm nếu cần kiểm soát huyết áp.'
    ]
  },
  {
    id: 'teen_growth',
    name: 'Thanh thiếu niên (13–18T)',
    short: 'Tuổi teen (1.11×)',
    scale: 1.11,
    kcal: 1950,
    protein: '100–120g',
    water: '2,2–2,6L',
    badge: '×1.11 khẩu phần',
    notes: [
      'Không ăn kiêng ép cân trong giai đoạn tăng trưởng; tăng thêm cơm, sữa chua, cá biển & rau củ đa màu.'
    ]
  }
];

const LIFESTYLE_HABITS = [
  { id: 'h1', title: 'Nắng sáng 10–15\' + 300ml nước sau thức dậy', desc: 'Đồng bộ nhịp sinh học & khóa giấc ngủ đêm.' },
  { id: 'h2', title: 'Uống đủ 30–35ml nước/kg cân nặng', desc: 'Hỗ trợ thận, tiêu hóa chất xơ & giảm khô miệng.' },
  { id: 'h3', title: 'Đi bộ nhẹ 10–15\' sau bữa trưa / tối', desc: 'Hạ đỉnh đường huyết & giảm buồn ngủ văn phòng.' },
  { id: 'h4', title: 'Đứng dậy vươn vai mỗi 45–60\' ngồi máy tính', desc: 'Cắt đứt tác hại của ngồi tĩnh tại kéo dài.' },
  { id: 'h5', title: 'Kháng lực 3–4 buổi/tuần hoặc Zone 2 đủ 150\'/tuần', desc: 'Giữ khối cơ, tăng nhạy insulin & bảo vệ tim mạch.' },
  { id: 'h6', title: 'Ngưng caffeine/cacao sau 15h & ăn tối trước ngủ ≥2,5h', desc: 'Bảo vệ giấc ngủ sâu & quá trình phục hồi.' }
];

const NUTRITION_ARTICLES = [
  {
    id: 'omega3',
    category: 'Chất béo thiết yếu',
    tone: 'sky',
    title: 'Omega-3 (EPA & DHA) — Dưỡng chất cho tim, não và màng tế bào',
    lead: 'Cơ thể không tự tổng hợp đủ EPA và DHA nên cần bổ sung đều từ cá biển béo mỗi tuần. Hai axit béo này giúp giữ màng tế bào mềm dẻo, hỗ trợ trí nhớ, thị lực và làm dịu phản ứng viêm.',
    img: MEAL_IMAGES.basa,
    benefits: ['Bảo vệ sức khỏe tim mạch & mạch máu', 'Hỗ trợ khả năng tập trung, giấc ngủ và thị lực', 'Giảm viêm nhẹ sau vận động cường độ cao'],
    sources: ['Cá saba Na Uy', 'Cá biển béo', 'Hạt bí xanh'],
    tip: 'Áp chảo lót giấy nến ở nhiệt vừa hoặc sốt cà chua hành lá giúp giữ trọn Omega-3 mà cực kỳ đậm vị kiểu Việt.'
  },
  {
    id: 'protein',
    category: 'Nền tảng cơ bắp',
    tone: 'amber',
    title: 'Đạm hoàn chỉnh & Cách nấu ức gà, thịt nạc không bị khô',
    lead: 'Đạm là vật liệu xây dựng cơ bắp, enzyme tiêu hóa và miễn dịch. Thay vì nướng khô khó nuốt, thái lát mỏng xào nhanh với chút dầu hào, làm món cuốn bánh tráng hoặc nấu bún nước dùng giúp đạm nạc mềm ngọt dễ ăn hơn rất nhiều.',
    img: MEAL_IMAGES.chicken,
    benefits: ['Tái tạo mô cơ và duy trì trao đổi chất khỏe mạnh', 'Tạo cảm giác no lâu mà vẫn êm bụng, dễ tiêu', 'Hấp thu hiệu quả khi chia đều 30–45g đạm mỗi bữa chính'],
    sources: ['Ức & má đùi gà', 'Thịt thăn lợn & sườn cốt lết', 'Bò nạc & tôm tươi', 'Trứng gà'],
    tip: 'Ướp ức gà thái lát với 1 muỗng dầu hào + tiêu tỏi trước 10 phút rồi xào lửa lớn 2–3 phút sẽ mềm bóng không hề bở khô.'
  },
  {
    id: 'minerals',
    category: 'Khoáng chất vi lượng',
    tone: 'rose',
    title: 'Kẽm, Sắt Heme, Selen & Magie từ bữa cơm Việt',
    lead: 'Bộ tứ khoáng chất giữ vai trò then chốt trong vận chuyển oxy, miễn dịch, phục hồi thể lực và chất lượng giấc ngủ sâu — đều có dồi dào trong thịt bò xào, tôm tươi, cá saba và hạt bí xanh.',
    img: MEAL_IMAGES.beef,
    benefits: ['Tái tạo tế bào máu khỏe mạnh, giảm mệt mỏi văn phòng', 'Hỗ trợ phục hồi tế bào và sức khỏe sinh lý tự nhiên', 'Thư giãn cơ bắp, cải thiện chất lượng giấc ngủ'],
    sources: ['Thịt đùi bò nạc', 'Tôm thẻ tươi', 'Hạt bí xanh rang', 'Bột cacao nguyên chất'],
    tip: 'Kết hợp bò/tôm cùng ổi hoặc súp lơ xanh giàu Vitamin C giúp tăng khả năng hấp thu sắt hiệu quả.'
  },
  {
    id: 'antioxidants',
    category: 'Chống oxy hóa',
    tone: 'emerald',
    title: 'Vitamin C, Lycopene & Sulforaphane trong rau củ quen thuộc',
    lead: 'Cà chua nấu sốt/canh, súp lơ xanh xào giòn, cải thảo, cải thìa và ổi tươi cung cấp nguồn chất chống oxy hóa bền bỉ mỗi ngày với chi phí siêu thị rất hợp lý.',
    img: MEAL_IMAGES.potato,
    benefits: ['Hỗ trợ tổng hợp collagen & làn da khỏe mạnh', 'Kích hoạt enzyme bảo vệ tế bào trước stress oxy hóa', 'Tăng sức đề kháng tự nhiên hằng ngày'],
    sources: ['Ổi tươi', 'Súp lơ xanh', 'Cà chua chín', 'Cải thìa & Cải thảo'],
    tip: 'Nấu chín cà chua với dầu oliu (như sốt cá saba, bún tôm cà chua) giúp tăng hấp thu Lycopene 2–4 lần.'
  },
  {
    id: 'gut',
    category: 'Hệ tiêu hóa nhẹ bụng',
    tone: 'purple',
    title: 'Lợi khuẩn, Chất xơ tươi & Mẹo chọn đạm dễ tiêu',
    lead: 'Giảm các thực phẩm dễ gây đầy hơi (như sữa đậu nành hay ăn quá nhiều đậu hũ), thay bằng sữa chua không đường, canh rau nóng, rau sống cuốn bánh tráng và khoai hấp để nguội giúp bụng nhẹ nhàng cả ngày.',
    img: MEAL_IMAGES.yogurt_snack,
    benefits: ['Duy trì hệ vi sinh ruột khỏe mạnh & tiêu hóa êm ái', 'Giảm cảm giác nặng bụng, buồn ngủ sau bữa trưa công sở', 'Ổn định đường huyết nhờ ăn rau/canh trước tinh bột'],
    sources: ['Sữa chua không đường', 'Khoai lang & khoai tây hấp', 'Rau xà lách & Dưa leo', 'Đậu que & Cải thảo'],
    tip: 'Ăn rau hoặc húp canh trước rồi mới ăn thịt và cơm/bún giúp giảm đỉnh đường huyết sau ăn 20–40%.'
  },
  {
    id: 'neuro_bone',
    category: 'Năng lượng & Tỉnh táo',
    tone: 'orange',
    title: 'Choline, Flavanol & Nhịp sinh học dân văn phòng',
    lead: 'Trứng lòng đào giàu Choline cho trí nhớ, kết hợp ly sữa socola pha 10g bột cacao nguyên chất trước 15h chiều giúp giữ sự tỉnh táo tự nhiên mà không phá vỡ giấc ngủ đêm.',
    img: MEAL_IMAGES.cacao,
    benefits: ['Hỗ trợ dẫn truyền thần kinh và tập trung làm việc', 'Thúc đẩy tuần hoàn máu nhờ hợp chất Flavanol từ cacao', 'Bảo vệ giấc ngủ sâu nhờ cắt caffeine/cacao sau 15h'],
    sources: ['Lòng đỏ trứng gà', 'Bột cacao nguyên chất', 'Sữa tươi Vinamilk', 'Cá saba Na Uy'],
    tip: 'Dùng bữa phụ sữa cacao trước 15h chiều và kết thúc bữa tối trước giờ ngủ ít nhất 2,5 tiếng.'
  }
];

const SUPPLEMENT_ROWS = [
  { name: 'Vitamin D3', verdict: 'Nên cân nhắc', tone: 'emerald', note: 'Dân văn phòng ít nắng khó đủ từ thức ăn. Gợi ý 1.000–2.000 IU/ngày (nên xét nghiệm 25(OH)D trước).' },
  { name: 'Creatine Mono', verdict: 'Đáng nếu tập gym', tone: 'emerald', note: '3–5g/ngày kinh tế, bằng chứng tăng cơ & sức bền rõ ràng nhất.' },
  { name: 'Omega-3 viên', verdict: 'Tùy chọn', tone: 'sky', note: 'Đã có cá saba 250g/tuần làm nền. Chỉ cần uống thêm nếu tuần đó bỏ cá.' },
  { name: 'Magiê Glycinate', verdict: 'Tùy chọn', tone: 'sky', note: '200–300mg trước ngủ nếu khó ngủ sâu, hay chuột rút hoặc tập nặng.' }
];
