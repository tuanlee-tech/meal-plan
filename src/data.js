/* Structured Nutrition, Grocery Pack & Cellular Ecosystem Dataset (v6 PWA) */
const TARGETS = { kcal: 1750, p: 150, c: 150, f: 60 };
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
  p9: "../assets/images/items/shop_saba_fillet.webp",
  p4: "../assets/images/items/shop_basa_fillet.webp",
  p5: "../assets/images/items/shop_beef_round.webp",
  p6: "../assets/images/items/shop_shrimp_raw.webp",
  p7: "../assets/images/items/shop_eggs.webp",
  p8: "../assets/images/items/shop_tofu.webp",
  c1: "../assets/images/items/shop_sandwich_momiji.webp",
  c2: "../assets/images/items/shop_sweet_potato.webp",
  c3: "../assets/images/items/shop_baby_potato.webp",
  v1: "../assets/images/items/shop_broccoli.webp",
  v2: "../assets/images/items/shop_bok_choy.webp",
  v3: "../assets/images/items/shop_green_beans.webp",
  v4: "../assets/images/items/shop_beef_tomato.webp",
  v5: "../assets/images/items/shop_guava.webp",
  v6: "../assets/images/items/shop_scallion.webp",
  d1: "../assets/images/items/shop_fami_1l.webp",
  d2: "../assets/images/items/shop_fami_pouch_200ml.webp",
  d3: "../assets/images/items/shop_vinamilk_choco_220ml.webp",
  d4: "../assets/images/items/shop_plain_yogurt.webp"
};

const PANTRY_ITEMS = [
  {
    name: 'Hạt bí xanh rang sấy chín Hoàng Nguyên',
    detail: '145.000đ / túi 500g, mỗi lần dùng khoảng 15g (~4.350đ/lần)',
    img: "../assets/images/items/shop_pumpkin_seeds.webp"
  },
  {
    name: 'Bột cacao nguyên chất không đường',
    detail: 'Pha 10g/ngày T2–T6 trước 15h, giàu Flavanol hỗ trợ tuần hoàn',
    img: "../assets/images/items/shop_cacao_powder.webp"
  },
  {
    name: 'Gạo trắng hoặc gạo lứt & dầu ô liu extra virgin',
    detail: 'Gia vị cơ bản tại bếp cùng muối, tiêu, tỏi, chanh',
    img: "../assets/images/items/shop_pantry_staples.webp"
  }
];

const STORE_META = {
  all: { label: 'Tất cả nơi mua', short: 'Tất cả', tone: 'neutral' },
  kfm: { label: 'Kingfoodmart', short: 'Kingfoodmart', tone: 'orange' },
  supermarket: { label: 'Siêu thị', short: 'Siêu thị', tone: 'emerald' },
  market: { label: 'Chợ', short: 'Chợ', tone: 'sky' }
};

const SHOPPING_ITEMS = [
  {
    id: 'p1', cat: 'Đạm & Trứng', store: 'kfm',
    name: 'Phi lê ức gà không da Japfa',
    img: ITEM_IMAGES.p1,
    week: { qty: '1 khay (500g)', price: 52000 },
    trip1: { qty: '250g (1/2 khay)', price: 26000 },
    trip2: { qty: '250g (1/2 khay)', price: 26000 },
    packSize: 500, packUnit: 'g', packLabel: '1 khay 500g', packPrice: 52000,
    dayUsage: { T2: 125, T3: 125, T7: 125, CN: 125 },
    days: ['T2', 'T3', 'T7', 'CN'],
    lines: ['Chia 4 phần × 125g (nhẹ bụng, không ngán)', 'Dùng cho: Trưa T2, Tối T3, Tối T7, Tối CN']
  },
  {
    id: 'p2', cat: 'Đạm & Trứng', store: 'kfm',
    name: 'Phi lê má đùi không da Japfa',
    img: ITEM_IMAGES.p2,
    week: { qty: '1 khay (500g)', price: 59500 },
    trip1: { qty: '165g (1/3 khay)', price: 19800 },
    trip2: { qty: '335g (2/3 khay)', price: 39700 },
    packSize: 500, packUnit: 'g', packLabel: '1 khay 500g', packPrice: 59500,
    dayUsage: { T4: 165, T5: 165, CN: 170 },
    days: ['T4', 'T5', 'CN'],
    lines: ['Thịt mềm dễ ăn, đã lọc sẵn da & xương', 'Dùng cho: Trưa T4, Trưa T5, Trưa CN (~165–170g/bữa)']
  },
  {
    id: 'p3', cat: 'Đạm & Trứng', store: 'kfm',
    name: 'Thăn chuột heo Vĩnh Tân',
    img: ITEM_IMAGES.p3,
    week: { qty: '1 khay (400g)', price: 69200 },
    trip1: { qty: '200g (1/2 khay)', price: 34600 },
    trip2: { qty: '200g (1/2 khay)', price: 34600 },
    packSize: 400, packUnit: 'g', packLabel: '1 khay 400g', packPrice: 69200,
    dayUsage: { T4: 200, T6: 200 },
    days: ['T4', 'T6'],
    lines: ['Nạc mềm, giàu Vitamin B1 & Kẽm', 'Dùng cho: Tối T4, Trưa T6']
  },
  {
    id: 'p9', cat: 'Đạm & Trứng', store: 'kfm',
    name: 'Cá saba Na Uy Fillet Ocean Gift',
    img: ITEM_IMAGES.p9,
    week: { qty: '1 gói (250g đông lạnh)', price: 79900 },
    trip1: { qty: '1 gói 250g (chia 2 phần)', price: 79900 },
    trip2: null,
    packSize: 250, packUnit: 'g', packLabel: '1 gói 250g', packPrice: 79900,
    dayUsage: { T3: 125, T6: 125 },
    days: ['T3', 'T6'],
    lines: ['Rút xương sẵn — giàu Omega-3 EPA/DHA, Vitamin D & Selen', 'Mua Đợt 1 tại Kingfoodmart; phần T6 rã đông ngăn mát tối T5']
  },
  {
    id: 'p4', cat: 'Đạm & Trứng', store: 'kfm',
    name: 'Cá basa phi lê VietGAP',
    img: ITEM_IMAGES.p4,
    week: { qty: '1 vỉ (300g)', price: 40000 },
    trip1: { qty: '150g (1/2 vỉ)', price: 20000 },
    trip2: { qty: '150g (1/2 vỉ)', price: 20000 },
    packSize: 300, packUnit: 'g', packLabel: '1 vỉ 300g', packPrice: 40000,
    dayUsage: { T3: 150, T6: 150 },
    days: ['T3', 'T6'],
    lines: ['Nấu canh cải thìa cà chua đi kèm cá saba nướng', 'Dùng cho: Trưa T3, Tối T6 (kéo đạm nạc giá rẻ)']
  },
  {
    id: 'p5', cat: 'Đạm & Trứng', store: 'supermarket',
    name: 'Đùi bò nạc',
    img: ITEM_IMAGES.p5,
    week: { qty: '300g (237,8k/kg)', price: 71300 },
    trip1: { qty: '150g (1 bữa)', price: 35700 },
    trip2: { qty: '150g (1 bữa)', price: 35600 },
    packSize: 300, packUnit: 'g', packLabel: '1 khay 300g', packPrice: 71300,
    dayUsage: { T2: 150, T7: 150 },
    days: ['T2', 'T7'],
    lines: ['Chia 2 phần × 150g — giàu Kẽm & Sắt heme', 'Dùng cho: Tối T2, Trưa T7']
  },
  {
    id: 'p6', cat: 'Đạm & Trứng', store: 'market',
    name: 'Tôm thẻ tươi (chưa lột vỏ)',
    img: ITEM_IMAGES.p6,
    week: { qty: '200g (~140g thịt)', price: 40000 },
    trip1: null,
    trip2: { qty: '200g (~140g thịt)', price: 40000 },
    packSize: 200, packUnit: 'g', packLabel: '1 túi 200g', packPrice: 40000,
    dayUsage: { T5: 200 },
    days: ['T5'],
    lines: ['Mua tươi tại chợ ngày T5 (20k/100g)', 'Giàu Selen & Kẽm — Dùng cho: Tối T5']
  },
  {
    id: 'p7', cat: 'Đạm & Trứng', store: 'supermarket',
    name: 'Trứng gà tươi',
    img: ITEM_IMAGES.p7,
    week: { qty: '2 vỉ (20 quả)', price: 56000 },
    trip1: { qty: '1 vỉ (10 quả)', price: 28000 },
    trip2: { qty: '1 vỉ (10 quả)', price: 28000 },
    packSize: 10, packUnit: 'quả', packLabel: '1 vỉ 10 quả', packPrice: 28000,
    dayUsage: { T2: 3, T3: 3, T4: 3, T5: 3, T6: 3, T7: 3, CN: 2 },
    days: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
    lines: ['T2–T7: 3 quả/sáng, CN: 2 quả (hết tròn 20 quả)', 'Đơn giá thực tế: 28.000đ/vỉ 10 quả — giàu Choline & Lutein']
  },
  {
    id: 'p8', cat: 'Đạm & Trứng', store: 'supermarket',
    name: 'Đậu hũ ta Vị Nguyên',
    img: ITEM_IMAGES.p8,
    week: { qty: '5 hộp (280g/hộp)', price: 67500 },
    trip1: { qty: '3 hộp (13,5k/hộp)', price: 40500 },
    trip2: { qty: '2 hộp (13,5k/hộp)', price: 27000 },
    packSize: 280, packUnit: 'g', packLabel: '1 hộp 280g', packPrice: 13500,
    dayUsage: { T2: 280, T3: 140, T4: 280, T5: 280, T7: 280, CN: 140 },
    days: ['T2', 'T3', 'T4', 'T5', 'T7', 'CN'],
    lines: ['Mỗi bữa dùng 140g (nửa hộp), phần còn lại giữ mát trong hộp kín', 'Bổ sung đạm thực vật nhẹ bụng và Canxi tự nhiên cho bữa chính']
  },

  {
    id: 'c1', cat: 'Tinh bột', store: 'kfm',
    name: 'Sandwich khoai tây gạo lứt Momiji',
    img: ITEM_IMAGES.c1,
    week: { qty: '1 gói (300g / 8 lát)', price: 25000 },
    trip1: { qty: '1 gói (dùng cả tuần)', price: 25000 },
    trip2: null,
    packSize: 8, packUnit: 'lát', packLabel: '1 gói 8 lát', packPrice: 25000,
    dayUsage: { T2: 2, T4: 2, T6: 2, CN: 2 },
    days: ['T2', 'T4', 'T6', 'CN'],
    lines: ['2 lát/sáng vào T2, T4, T6, CN (hết tròn 1 gói)', 'Mua 1 gói ở Đợt 1, kẹp kín miệng túi']
  },
  {
    id: 'c2', cat: 'Tinh bột', store: 'supermarket',
    name: 'Khoai lang mật',
    img: ITEM_IMAGES.c2,
    week: { qty: '~1 kg (24,2k/kg)', price: 24100 },
    trip1: { qty: '~500g (3 phần)', price: 12100 },
    trip2: { qty: '~500g (3 phần)', price: 12000 },
    packSize: 500, packUnit: 'g', packLabel: '1 túi ~500g', packPrice: 12050,
    dayUsage: { T2: 175, T3: 175, T5: 175, T6: 145, T7: 175, CN: 155 },
    days: ['T2', 'T3', 'T5', 'T6', 'T7', 'CN'],
    lines: ['Hấp sẵn theo đợt thành 6 phần (~145–175g sống/phần)', 'Dùng cho: Tối T2, Sáng T3, Sáng T5, Tối T6, Sáng T7, Tối CN']
  },
  {
    id: 'c3', cat: 'Tinh bột', store: 'supermarket',
    name: 'Khoai tây bi',
    img: ITEM_IMAGES.c3,
    week: { qty: '1 túi (500g)', price: 15300 },
    trip1: { qty: '1 túi 500g (dùng cả tuần)', price: 15300 },
    trip2: null,
    packSize: 500, packUnit: 'g', packLabel: '1 túi 500g', packPrice: 15300,
    dayUsage: { T4: 165, T7: 165, CN: 170 },
    days: ['T4', 'T7', 'CN'],
    lines: ['Chia 3 bữa (~165–170g sống, tương đương 150g chín)', 'Bảo quản nơi thoáng mát dùng trọn tuần']
  },

  {
    id: 'v1', cat: 'Rau củ & Trái cây', store: 'supermarket',
    name: 'Bông cải xanh',
    img: ITEM_IMAGES.v1,
    week: { qty: '~600g (37,1k/kg)', price: 22300 },
    trip1: { qty: '~250g (2 bữa)', price: 9300 },
    trip2: { qty: '~350g (3 bữa)', price: 13000 },
    packSize: 600, packUnit: 'g', packLabel: '1 bông ~600g', packPrice: 22300,
    dayUsage: { T2: 120, T3: 120, T5: 120, T7: 120, CN: 120 },
    days: ['T2', 'T3', 'T5', 'T7', 'CN'],
    lines: ['Chia 5 bữa × 120g (T2, T3, T5, T7, CN)', 'Hấp/vi sóng giữ Vitamin C & Sulforaphane']
  },
  {
    id: 'v2', cat: 'Rau củ & Trái cây', store: 'kfm',
    name: 'Cải thìa VietGAP',
    img: ITEM_IMAGES.v2,
    week: { qty: '2 gói (300g/gói)', price: 36000 },
    trip1: { qty: '1 gói 300g (2 bữa)', price: 18000 },
    trip2: { qty: '1 gói 300g (3 bữa)', price: 18000 },
    packSize: 300, packUnit: 'g', packLabel: '1 gói 300g', packPrice: 18000,
    dayUsage: { T3: 120, T4: 120, T5: 120, T6: 120, CN: 120 },
    days: ['T3', 'T4', 'T5', 'T6', 'CN'],
    lines: ['18.000đ/gói 300g tại Kingfoodmart', 'Dùng cho: T3, T4, T5, T6, Tối CN']
  },
  {
    id: 'v3', cat: 'Rau củ & Trái cây', store: 'supermarket',
    name: 'Đậu cove',
    img: ITEM_IMAGES.v3,
    week: { qty: '2 túi (250g/túi)', price: 17200 },
    trip1: { qty: '1 túi 250g (2 bữa)', price: 8600 },
    trip2: { qty: '1 túi 250g (2 bữa)', price: 8600 },
    packSize: 250, packUnit: 'g', packLabel: '1 túi 250g', packPrice: 8600,
    dayUsage: { T2: 125, T4: 125, T6: 125, T7: 125 },
    days: ['T2', 'T4', 'T6', 'T7'],
    lines: ['Chia đều 4 bữa × 125g cho Tối T2, Trưa T4, Trưa T6, Trưa T7', 'Giàu chất xơ hòa tan, giữ giòn ngọt khi hấp chín tới']
  },
  {
    id: 'v4', cat: 'Rau củ & Trái cây', store: 'supermarket',
    name: 'Cà chua beef',
    img: ITEM_IMAGES.v4,
    week: { qty: '~500g (36,5k/kg)', price: 18300 },
    trip1: { qty: '~300g (3 bữa)', price: 11000 },
    trip2: { qty: '~200g (2 bữa)', price: 7300 },
    packSize: 500, packUnit: 'g', packLabel: '1 khay ~500g', packPrice: 18300,
    dayUsage: { T2: 100, T3: 100, T4: 100, T5: 100, T6: 100 },
    days: ['T2', 'T3', 'T4', 'T5', 'T6'],
    lines: ['Nấu chín 5 bữa × 100g — giàu Lycopene chống oxy hóa', 'Dùng cho: T2, T3, T4, T5, T6']
  },
  {
    id: 'v5', cat: 'Rau củ & Trái cây', store: 'supermarket',
    name: 'Ổi Đài Loan',
    img: ITEM_IMAGES.v5,
    week: { qty: '~1 kg (13k/kg)', price: 13000 },
    trip1: { qty: '~500g', price: 6500 },
    trip2: { qty: '~500g', price: 6500 },
    packSize: 500, packUnit: 'g', packLabel: '1 túi ~500g', packPrice: 6500,
    dayUsage: { T3: 165, T5: 165, T7: 335, CN: 335 },
    days: ['T3', 'T5', 'T7', 'CN'],
    lines: ['6 lần × 140g thịt (~165g cả hạt/lần; T7 & CN 2 lần/ngày)', 'Giàu Vitamin C tự nhiên gấp 4 lần cam, hỗ trợ đề kháng & tổng hợp collagen']
  },
  {
    id: 'v6', cat: 'Rau củ & Trái cây', store: 'supermarket',
    name: 'Hành lá',
    img: ITEM_IMAGES.v6,
    week: { qty: '1 gói (100g)', price: 7200 },
    trip1: { qty: '1 gói 100g', price: 7200 },
    trip2: null,
    packSize: 100, packUnit: 'g', packLabel: '1 gói 100g', packPrice: 7200,
    dayUsage: { T2: 15, T3: 15, T4: 15, T5: 15, T6: 15, T7: 15, CN: 10 },
    days: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
    lines: ['Cắt khúc trữ hộp lót giấy ăn để tươi trọn tuần', 'Tăng hương vị tự nhiên cho các món canh và trứng mỗi ngày']
  },

  {
    id: 'd1', cat: 'Sữa & Đồ uống', store: 'supermarket',
    name: 'Sữa đậu nành Fami Canxi hộp 1L',
    img: ITEM_IMAGES.d1,
    week: { qty: '2 hộp 1L', price: 44000 },
    trip1: { qty: '1 hộp 1L', price: 22000 },
    trip2: { qty: '1 hộp 1L', price: 22000 },
    packSize: 1000, packUnit: 'ml', packLabel: '1 hộp 1L', packPrice: 22000,
    dayUsage: { T2: 200, T3: 200, T4: 200, T5: 200, T6: 200, T7: 400, CN: 600 },
    days: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
    lines: ['Dùng tròn 10 ly: 7 sáng, 2 phụ cuối tuần và 1 tối CN', 'Mỗi hộp 1L rót được 5 ly × 200ml, bảo quản lạnh sau khi mở nắp']
  },
  {
    id: 'd2', cat: 'Sữa & Đồ uống', store: 'supermarket',
    name: 'Sữa đậu nành Fami ít đường bịch 200ml',
    img: ITEM_IMAGES.d2,
    week: { qty: '5 bịch (200ml)', price: 20000 },
    trip1: { qty: '3 bịch (T2–T4)', price: 12000 },
    trip2: { qty: '2 bịch (T5–T6)', price: 8000 },
    packSize: 1, packUnit: 'bịch', packLabel: '1 bịch 200ml', packPrice: 4000,
    dayUsage: { T2: 1, T3: 1, T4: 1, T5: 1, T6: 1 },
    days: ['T2', 'T3', 'T4', 'T5', 'T6'],
    lines: ['Tiện mang theo đi làm hoặc đi học, không cần tủ lạnh', 'Bổ sung đạm thực vật nhẹ bụng cho bữa phụ buổi chiều']
  },
  {
    id: 'd3', cat: 'Sữa & Đồ uống', store: 'supermarket',
    name: 'Sữa tươi Vinamilk socola bịch 220ml',
    img: ITEM_IMAGES.d3,
    week: { qty: '5 bịch (220ml)', price: 42000 },
    trip1: { qty: '3 bịch (T2–T4)', price: 25200 },
    trip2: { qty: '2 bịch (T5–T6)', price: 16800 },
    packSize: 1, packUnit: 'bịch', packLabel: '1 bịch 220ml', packPrice: 8400,
    dayUsage: { T2: 1, T3: 1, T4: 1, T5: 1, T6: 1 },
    days: ['T2', 'T3', 'T4', 'T5', 'T6'],
    lines: ['Dùng cho bữa phụ chiều T2–T6 pha cùng 10g bột cacao (trước 15h)', 'Có thể đổi sang sữa tươi không đường nếu muốn giảm đường tự do']
  },
  {
    id: 'd4', cat: 'Sữa & Đồ uống', store: 'supermarket',
    name: 'Sữa chua không đường Vinamilk',
    img: ITEM_IMAGES.d4,
    week: { qty: '1 lốc (4 hộp 100g)', price: 27000 },
    trip1: null,
    trip2: { qty: '1 lốc (4 hộp 100g)', price: 27000 },
    packSize: 4, packUnit: 'hộp', packLabel: '1 lốc 4 hộp', packPrice: 27000,
    dayUsage: { T6: 1, T7: 1, CN: 2 },
    days: ['T6', 'T7', 'CN'],
    lines: ['Dùng cho: Tối T6, Phụ T7, Trưa & Phụ CN (hết tròn 1 lốc)', 'Đơn giá thực tế: 27.000đ/lốc 4 hộp (100g/hộp)']
  }
];

const CACAO_OFFICE_SNACK = {
  type: 'Phụ',
  title: 'Sữa cacao & sữa đậu nành buổi chiều',
  method: 'Trước 15h, bịch tiện lợi',
  imgKey: 'cacao',
  items: [
    { name: 'Sữa socola (bịch 220ml) + 10g bột cacao nguyên chất (trước 15h)', kcal: 189, p: 8.8, c: 27.8, f: 7.1 },
    { name: '1 bịch sữa đậu nành Fami ít đường (200ml)', kcal: 96, p: 6.2, c: 10.6, f: 3.2 }
  ]
};

const TOAST_BREAKFAST = {
  type: 'Sáng',
  title: 'Trứng ốp la, sandwich gạo lứt & Fami',
  method: 'Chảo không dầu',
  imgKey: 'toast',
  items: [
    { name: '3 quả trứng gà ốp la (chảo không dầu)', kcal: 215, p: 18.9, c: 1.8, f: 14.3 },
    { name: '2 lát sandwich khoai tây gạo lứt Momiji (~75g)', kcal: 165, p: 5.5, c: 31.0, f: 2.0 },
    { name: '200ml sữa đậu nành Fami hộp 1L', kcal: 96, p: 6.2, c: 10.6, f: 3.2 }
  ]
};

const POTATO_BREAKFAST = {
  type: 'Sáng',
  title: 'Trứng luộc, khoai lang mật & ổi',
  method: 'Vi sóng + Luộc',
  imgKey: 'potato',
  items: [
    { name: '3 quả trứng gà luộc', kcal: 215, p: 18.9, c: 1.8, f: 14.3 },
    { name: 'Khoai lang mật hấp quay vi sóng (150g chín)', kcal: 129, p: 2.4, c: 30.0, f: 0.2 },
    { name: '1/2 trái ổi Đài Loan (~140g)', kcal: 88, p: 3.2, c: 18.5, f: 1.0 },
    { name: '200ml sữa đậu nành Fami hộp 1L', kcal: 96, p: 6.2, c: 10.6, f: 3.2 }
  ]
};

const WEEKEND_SNACK = {
  type: 'Phụ',
  title: 'Sữa chua không đường, ổi & Fami',
  method: 'Ăn liền',
  imgKey: 'yogurt_snack',
  items: [
    { name: '1 hộp sữa chua không đường (100g)', kcal: 62, p: 3.8, c: 4.5, f: 3.2 },
    { name: '1/2 trái ổi Đài Loan (~140g)', kcal: 88, p: 3.2, c: 18.5, f: 1.0 },
    { name: '200ml sữa đậu nành Fami hộp 1L', kcal: 96, p: 6.2, c: 10.6, f: 3.2 }
  ]
};

const MEAL_PLAN = [
  {
    id: 'T2', label: 'Thứ 2', short: 'T2', tag: 'Khởi động tuần mới',
    meals: [
      TOAST_BREAKFAST,
      {
        type: 'Trưa', title: 'Ức gà & đậu hũ nướng NCKD', method: 'NCKD + Hấp', imgKey: 'chicken',
        items: [
          { name: 'Phi lê ức gà Japfa nướng NCKD (125g sống)', kcal: 150, p: 29.0, c: 0.0, f: 3.2 },
          { name: 'Đậu hũ ta Vị Nguyên nướng NCKD (140g)', kcal: 118, p: 12.6, c: 2.8, f: 6.7 },
          { name: 'Cơm trắng hoặc gạo lứt (100g chín)', kcal: 130, p: 2.7, c: 28.0, f: 0.3 },
          { name: 'Bông cải xanh hấp / vi sóng (120g)', kcal: 41, p: 3.4, c: 8.0, f: 0.4 },
          { name: 'Dầu ô liu xịt nướng (5ml)', kcal: 45, p: 0.0, c: 0.0, f: 5.0 }
        ]
      },
      CACAO_OFFICE_SNACK,
      {
        type: 'Tối', title: 'Đùi bò áp chảo đậu cove cà chua & đậu hũ', method: 'Chảo không dầu + Hấp', imgKey: 'beef',
        items: [
          { name: 'Đùi bò nạc áp chảo không dầu (150g sống)', kcal: 215, p: 33.0, c: 0.0, f: 8.5 },
          { name: 'Đậu hũ ta Vị Nguyên hấp (140g)', kcal: 118, p: 12.6, c: 2.8, f: 6.7 },
          { name: 'Khoai lang mật hấp (150g chín)', kcal: 129, p: 2.4, c: 30.0, f: 0.2 },
          { name: 'Đậu cove hấp / áp chảo (125g)', kcal: 39, p: 2.3, c: 8.8, f: 0.3 },
          { name: 'Cà chua beef nấu chín (100g)', kcal: 18, p: 0.9, c: 3.9, f: 0.2 }
        ]
      }
    ]
  },
  {
    id: 'T3', label: 'Thứ 3', short: 'T3', tag: 'Giàu Omega-3 biển',
    meals: [
      POTATO_BREAKFAST,
      {
        type: 'Trưa', title: 'Cá saba Na Uy nướng NCKD & canh cá basa cải thìa', method: 'NCKD 175°C + Canh nhanh', imgKey: 'basa',
        items: [
          { name: 'Cá saba Na Uy Ocean Gift nướng NCKD (125g sống)', kcal: 256, p: 23.3, c: 0.0, f: 17.4 },
          { name: 'Cá basa phi lê KFM nấu canh cải thìa cà chua (150g sống)', kcal: 143, p: 24.8, c: 0.0, f: 4.5 },
          { name: 'Cơm trắng hoặc gạo lứt (80g chín)', kcal: 104, p: 2.2, c: 22.4, f: 0.2 },
          { name: 'Cải thìa nấu canh (120g)', kcal: 16, p: 1.8, c: 2.6, f: 0.2 },
          { name: 'Cà chua beef nấu chín (100g)', kcal: 18, p: 0.9, c: 3.9, f: 0.2 }
        ]
      },
      CACAO_OFFICE_SNACK,
      {
        type: 'Tối', title: 'Ức gà & đậu hũ nướng NCKD', method: 'NCKD + Hấp', imgKey: 'chicken',
        items: [
          { name: 'Phi lê ức gà Japfa nướng NCKD (125g sống)', kcal: 150, p: 29.0, c: 0.0, f: 3.2 },
          { name: 'Đậu hũ ta Vị Nguyên nướng NCKD (140g)', kcal: 118, p: 12.6, c: 2.8, f: 6.7 },
          { name: 'Cơm trắng hoặc gạo lứt (80g chín)', kcal: 104, p: 2.2, c: 22.4, f: 0.2 },
          { name: 'Bông cải xanh hấp (120g)', kcal: 41, p: 3.4, c: 8.0, f: 0.4 }
        ]
      }
    ]
  },
  {
    id: 'T4', label: 'Thứ 4', short: 'T4', tag: 'Đạm nạc cân bằng',
    meals: [
      TOAST_BREAKFAST,
      {
        type: 'Trưa', title: 'Má đùi gà bỏ da, đậu hũ & khoai tây bi nướng NCKD', method: 'NCKD + Hấp', imgKey: 'chicken_thigh',
        items: [
          { name: 'Phi lê má đùi Japfa nướng NCKD (165g sống)', kcal: 205, p: 32.5, c: 0.0, f: 7.5 },
          { name: 'Đậu hũ ta Vị Nguyên nướng NCKD (140g)', kcal: 118, p: 12.6, c: 2.8, f: 6.7 },
          { name: 'Khoai tây bi hấp / nướng (150g chín)', kcal: 116, p: 3.0, c: 26.0, f: 0.2 },
          { name: 'Đậu cove hấp (125g)', kcal: 39, p: 2.3, c: 8.8, f: 0.3 }
        ]
      },
      CACAO_OFFICE_SNACK,
      {
        type: 'Tối', title: 'Thăn chuột heo nướng NCKD & cải thìa cà chua', method: 'NCKD + Hấp', imgKey: 'pork',
        items: [
          { name: 'Thăn chuột heo Vĩnh Tân nướng NCKD (200g sống)', kcal: 240, p: 42.0, c: 0.0, f: 7.0 },
          { name: 'Đậu hũ ta Vị Nguyên hấp (140g)', kcal: 118, p: 12.6, c: 2.8, f: 6.7 },
          { name: 'Cơm trắng hoặc gạo lứt (100g chín)', kcal: 130, p: 2.7, c: 28.0, f: 0.3 },
          { name: 'Cải thìa hấp (120g)', kcal: 16, p: 1.8, c: 2.6, f: 0.2 },
          { name: 'Cà chua beef nấu chín (100g)', kcal: 18, p: 0.9, c: 3.9, f: 0.2 }
        ]
      }
    ]
  },
  {
    id: 'T5', label: 'Thứ 5', short: 'T5', tag: 'Hải sản tươi nhẹ bụng',
    meals: [
      POTATO_BREAKFAST,
      {
        type: 'Trưa', title: 'Má đùi gà bỏ da & đậu hũ nướng NCKD', method: 'NCKD + Hấp', imgKey: 'chicken_thigh',
        items: [
          { name: 'Phi lê má đùi Japfa nướng NCKD (165g sống)', kcal: 205, p: 32.5, c: 0.0, f: 7.5 },
          { name: 'Đậu hũ ta Vị Nguyên nướng NCKD (140g)', kcal: 118, p: 12.6, c: 2.8, f: 6.7 },
          { name: 'Cơm trắng hoặc gạo lứt (80g chín)', kcal: 104, p: 2.2, c: 22.4, f: 0.2 },
          { name: 'Bông cải xanh hấp (120g)', kcal: 41, p: 3.4, c: 8.0, f: 0.4 }
        ]
      },
      CACAO_OFFICE_SNACK,
      {
        type: 'Tối', title: 'Tôm thẻ nướng tỏi & canh đậu hũ cà chua', method: 'NCKD + Nấu nhanh', imgKey: 'shrimp',
        items: [
          { name: 'Tôm thẻ tươi nướng NCKD (200g cả vỏ ~140g thịt)', kcal: 139, p: 30.0, c: 0.3, f: 1.5 },
          { name: 'Đậu hũ ta nấu canh cà chua (140g)', kcal: 118, p: 12.6, c: 2.8, f: 6.7 },
          { name: 'Cơm trắng hoặc gạo lứt (100g chín)', kcal: 130, p: 2.7, c: 28.0, f: 0.3 },
          { name: 'Cải thìa nấu canh (120g)', kcal: 16, p: 1.8, c: 2.6, f: 0.2 },
          { name: 'Cà chua beef nấu chín (100g)', kcal: 18, p: 0.9, c: 3.9, f: 0.2 },
          { name: 'Dầu ô liu xịt tôm (5ml)', kcal: 45, p: 0.0, c: 0.0, f: 5.0 }
        ]
      }
    ]
  },
  {
    id: 'T6', label: 'Thứ 6', short: 'T6', tag: 'Cá biển & Lợi khuẩn',
    meals: [
      TOAST_BREAKFAST,
      {
        type: 'Trưa', title: 'Thăn chuột heo nướng NCKD & đậu cove', method: 'NCKD 180°C + Hấp', imgKey: 'pork',
        items: [
          { name: 'Thăn chuột heo Vĩnh Tân nướng NCKD (200g sống)', kcal: 240, p: 42.0, c: 0.0, f: 7.0 },
          { name: 'Cơm trắng hoặc gạo lứt (90g chín)', kcal: 117, p: 2.4, c: 25.2, f: 0.3 },
          { name: 'Đậu cove hấp (125g)', kcal: 39, p: 2.3, c: 8.8, f: 0.3 }
        ]
      },
      CACAO_OFFICE_SNACK,
      {
        type: 'Tối', title: 'Cá saba Na Uy nướng NCKD, canh cá basa & sữa chua', method: 'NCKD 175°C + Canh nhanh', imgKey: 'basa',
        items: [
          { name: 'Cá saba Na Uy Ocean Gift nướng NCKD (125g sống)', kcal: 256, p: 23.3, c: 0.0, f: 17.4 },
          { name: 'Cá basa phi lê KFM nấu canh cải thìa cà chua (150g sống)', kcal: 143, p: 24.8, c: 0.0, f: 4.5 },
          { name: 'Khoai lang mật hấp (120g chín)', kcal: 103, p: 1.9, c: 24.0, f: 0.1 },
          { name: 'Cải thìa nấu canh (120g)', kcal: 16, p: 1.8, c: 2.6, f: 0.2 },
          { name: 'Cà chua beef nấu chín (100g)', kcal: 18, p: 0.9, c: 3.9, f: 0.2 },
          { name: '1 hộp sữa chua không đường (100g)', kcal: 62, p: 3.8, c: 4.5, f: 3.2 }
        ]
      }
    ]
  },
  {
    id: 'T7', label: 'Thứ 7', short: 'T7', tag: 'Năng lượng cuối tuần',
    meals: [
      POTATO_BREAKFAST,
      {
        type: 'Trưa', title: 'Đùi bò áp chảo đậu cove & đậu hũ', method: 'Chảo không dầu + Hấp', imgKey: 'beef',
        items: [
          { name: 'Đùi bò nạc áp chảo không dầu (150g sống)', kcal: 215, p: 33.0, c: 0.0, f: 8.5 },
          { name: 'Đậu hũ ta Vị Nguyên hấp (140g)', kcal: 118, p: 12.6, c: 2.8, f: 6.7 },
          { name: 'Cơm trắng hoặc gạo lứt (100g chín)', kcal: 130, p: 2.7, c: 28.0, f: 0.3 },
          { name: 'Đậu cove hấp (125g)', kcal: 39, p: 2.3, c: 8.8, f: 0.3 }
        ]
      },
      WEEKEND_SNACK,
      {
        type: 'Tối', title: 'Ức gà, đậu hũ & khoai tây bi nướng NCKD', method: 'NCKD + Hấp', imgKey: 'chicken',
        items: [
          { name: 'Phi lê ức gà Japfa nướng NCKD (125g sống)', kcal: 150, p: 29.0, c: 0.0, f: 3.2 },
          { name: 'Đậu hũ ta Vị Nguyên nướng NCKD (140g)', kcal: 118, p: 12.6, c: 2.8, f: 6.7 },
          { name: 'Khoai tây bi hấp / nướng (150g chín)', kcal: 116, p: 3.0, c: 26.0, f: 0.2 },
          { name: 'Bông cải xanh hấp (120g)', kcal: 41, p: 3.4, c: 8.0, f: 0.4 },
          { name: 'Dầu ô liu xịt nướng (5ml)', kcal: 45, p: 0.0, c: 0.0, f: 5.0 }
        ]
      }
    ]
  },
  {
    id: 'CN', label: 'Chủ nhật', short: 'CN', tag: 'Phục hồi trọn vẹn',
    meals: [
      {
        type: 'Sáng', title: 'Trứng ốp la, sandwich gạo lứt & ổi', method: 'Chảo không dầu', imgKey: 'toast',
        items: [
          { name: '2 quả trứng gà ốp la (chảo không dầu)', kcal: 143, p: 12.6, c: 1.2, f: 9.5 },
          { name: '2 lát sandwich khoai tây gạo lứt Momiji (~75g)', kcal: 165, p: 5.5, c: 31.0, f: 2.0 },
          { name: '1/2 trái ổi Đài Loan (~140g)', kcal: 88, p: 3.2, c: 18.5, f: 1.0 },
          { name: '200ml sữa đậu nành Fami hộp 1L', kcal: 96, p: 6.2, c: 10.6, f: 3.2 }
        ]
      },
      {
        type: 'Trưa', title: 'Má đùi gà nướng NCKD, khoai tây bi & bông cải', method: 'NCKD + Hấp', imgKey: 'chicken_thigh',
        items: [
          { name: 'Phi lê má đùi Japfa nướng NCKD (165g sống)', kcal: 205, p: 32.5, c: 0.0, f: 7.5 },
          { name: 'Khoai tây bi nướng NCKD (150g chín)', kcal: 116, p: 3.0, c: 26.0, f: 0.2 },
          { name: 'Bông cải xanh hấp (120g)', kcal: 41, p: 3.4, c: 8.0, f: 0.4 },
          { name: '1 hộp sữa chua không đường (100g)', kcal: 62, p: 3.8, c: 4.5, f: 3.2 }
        ]
      },
      WEEKEND_SNACK,
      {
        type: 'Tối', title: 'Ức gà, đậu hũ, hạt bí xanh & Fami', method: 'NCKD + Hấp', imgKey: 'chicken',
        items: [
          { name: 'Phi lê ức gà Japfa nướng NCKD (125g sống)', kcal: 150, p: 29.0, c: 0.0, f: 3.2 },
          { name: 'Đậu hũ ta Vị Nguyên nướng NCKD (140g)', kcal: 118, p: 12.6, c: 2.8, f: 6.7 },
          { name: 'Khoai lang mật hấp (100g chín)', kcal: 86, p: 1.6, c: 20.0, f: 0.1 },
          { name: 'Cải thìa hấp (120g)', kcal: 16, p: 1.8, c: 2.6, f: 0.2 },
          { name: 'Dầu ô liu xịt nướng (5ml)', kcal: 45, p: 0.0, c: 0.0, f: 5.0 },
          { name: '200ml sữa đậu nành Fami Canxi hộp 1L', kcal: 96, p: 6.2, c: 10.6, f: 3.2 },
          { name: 'Hạt bí xanh rang (15g)', kcal: 84, p: 4.5, c: 1.6, f: 7.4 }
        ]
      }
    ]
  }
];

const PREP_STEPS = [
  {
    id: 's1', time: 'Phút 0–15', title: 'Mua sắm gọn theo 2 đợt trong tuần',
    bullets: [
      'Siêu thị: gom rau củ, 5 hộp đậu hũ, trứng, khoai, ổi, sữa Fami 1L và các bịch sữa phụ.',
      'Kingfoodmart: mua thịt gà, heo, cá basa theo 2 đợt (T2–T4, T5–CN). Riêng gói cá saba Na Uy Ocean Gift 250g đông lạnh mua 1 lần Đợt 1.',
      'Chợ: mua 200g tôm thẻ tươi chiều T5 cho bữa tối.'
    ],
    tip: 'Cá saba chia 2 phần × 125g: phần T3 hạ ngăn mát tối T2; phần T6 giữ ngăn đông, rã đông ngăn mát tối T5 hoặc ngâm nguyên túi nước lạnh 15–20\'.'
  },
  {
    id: 's2', time: 'Phút 15–30', title: 'Hấp khoai & để nguội tạo tinh bột kháng',
    bullets: [
      'Đợt 1: rửa sạch ~500g khoai lang mật + 500g khoai tây bi (giữ nguyên vỏ tăng xơ & kali). Đợt 2 lặp lại ~500g khoai lang mật.',
      'Hấp 20 phút, để nguội hoàn toàn rồi mới chia hộp ngăn mát.',
      'Khi ăn quay lò vi sóng 90 giây cho ấm vừa.'
    ],
    tip: 'Nấu chín rồi để nguội tạo tinh bột kháng (resistant starch) nuôi lợi khuẩn đường ruột sản sinh butyrate chống viêm.'
  },
  {
    id: 's3', time: 'Phút 30–45', title: 'Cắt bông cải & băm tỏi đúng khoa học',
    bullets: [
      'Bông cải xanh cắt miếng vừa ăn để nghỉ 10–15 phút trước khi hấp/vi sóng (kích hoạt enzyme tạo Sulforaphane).',
      'Đậu cove tước xơ, cải thìa tách bẹ, quay ráo nước rồi chia hộp lót khăn giấy ăn giữ giòn 3–4 ngày.',
      'Hành lá cắt khúc cất hộp riêng; cà chua & ổi rửa để ráo.'
    ],
    tip: 'Khi nấu: băm tỏi đầu tiên (nghỉ 10\' kích hoạt allicin). Rau cho tô + 2 muỗng nước, đậy nắp vi sóng 3–4\' là xanh giòn.'
  },
  {
    id: 's4', time: 'Phút 45–60', title: 'Chia khay thịt & xếp sữa mang đi làm',
    bullets: [
      'Ướp nhẹ thịt/cá Đợt 1 (tiêu, tỏi băm, ít muối). Cá saba nướng NCKD 175°C trong 10–12\' lót giấy nến (không cháy khét).',
      'Đậu hũ ta giữ nguyên hộp ngăn mát (cần dùng mới cắt đôi 140g).',
      'Xếp sẵn 5 bịch Fami và 5 bịch socola tiện mang theo; để riêng túi hạt bí xanh 500g và hũ cacao ở nơi khô ráo.'
    ],
    tip: 'Bữa sáng ở nhà & tối CN dùng hết tròn 10 ly từ 2 hộp Fami 1L; cacao pha 10g uống trước 15h để không ảnh hưởng giấc ngủ sâu.'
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
      'Tỷ lệ chuẩn 1.00× theo thực đơn 7 ngày (TB ~1.756 kcal / 145,9g P / 60,1g F).',
      'Chú trọng Omega-3 (cá saba), Kẽm/Selen (bò, tôm, hạt bí), Vitamin C (ổi), Lycopene (cà chua chín) và D3 cho sức khỏe tổng thể.',
      'Kết hợp tập kháng lực 3–4 buổi/tuần và theo dõi sức khỏe định kỳ.'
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
      'Giảm cơm/khoai & khẩu phần thịt xuống ~80% nhưng GIỮ GẦN ĐỦ lượng rau xanh, ổi và cà chua chín.',
      'Ưu tiên Sắt heme (bò) + Vitamin C (ổi/bông cải) để bù mất máu chu kỳ; tránh cắt chất béo dưới 40–45g/ngày (bảo vệ nội tiết).',
      'Uống nhiều nước, tránh trà/cà phê đặc sát bữa ăn giàu sắt.'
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
      'Tăng chủ yếu tinh bột tốt (cơm/khoai/trái cây) quanh buổi tập, không cần dồn đạm vượt quá 2,2g/kg cân nặng.',
      'Bổ sung 1 bữa phụ nhẹ tinh bột dễ tiêu trước tập 60–90 phút và bữa chính 30–45g đạm sau tập.',
      'Cân nhắc Creatine monohydrate 3–5g/ngày nếu tập kháng lực đều đặn.'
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
      'Chống mất cơ tuổi già (sarcopenia): chia đều đạm ≥25–30g mỗi bữa chính thay vì dồn hết vào tối.',
      'Ưu tiên món mềm dễ nhai & tiêu hóa: cá saba/basa canh, trứng luộc, đậu hũ, sữa chua không đường, khoai hấp.',
      'Theo dõi định kỳ Vitamin D3, B12, Canxi, mỡ máu & huyết áp; lưu ý bệnh nền (thận/gout/tiểu đường cần bác sĩ chỉnh).'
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
      'KHÔNG ăn kiêng ép cân khắt khe trong giai đoạn tăng trưởng chiều cao & phát triển não bộ.',
      'Tăng tinh bột phức, sữa/sữa chua (canxi cho xương), cá saba (DHA cho trí nhớ), trứng, bò & rau quả đa màu.',
      'Ưu tiên ngủ đủ 8–9 tiếng/đêm và vận động ngoài trời mỗi ngày.'
    ]
  }
];

const TIMING_STEPS = [
  { time: '0–30\' sau dậy', title: 'Khởi động đồng hồ sinh học', bullets: ['Uống 300–400ml nước lọc ngay khi thức dậy.', 'Ra nắng sáng nhẹ 10–15\' (không qua kính) để tối tiết melatonin ngủ sâu.'] },
  { time: 'Sáng (7h–8h30)', title: 'Mở đầu ổn định đường huyết', bullets: ['Nạp 25–35g đạm (trứng + Fami) + tinh bột chậm + ổi giàu Vitamin C.', 'Độ nhạy insulin cao nhất buổi sáng — giảm cơn thèm ngọt buổi chiều.'] },
  { time: 'Trưa (12h–13h30)', title: 'Thứ tự ăn chống buồn ngủ', bullets: ['Ăn theo thứ tự: Rau hoặc canh trước, rồi đến đạm, cuối cùng mới ăn tinh bột (giảm đỉnh đường huyết 20–40%).', 'Đi bộ nhẹ 10–15 phút sau bữa trưa giúp tiêu hóa & kiểm soát đường máu.'] },
  { time: 'Phụ (14h–15h)', title: 'Chốt caffeine / cacao trước 15h', bullets: ['Uống sữa + 10g cacao nguyên chất (hoặc hạt bí/ổi) trước 15h.', 'Sau 15h tránh cà phê/trà đặc/cacao để bảo vệ giấc ngủ sâu & phục hồi tế bào.'] },
  { time: 'Quanh buổi tập', title: 'Hồi phục cơ & glycogen', bullets: ['Trước tập 60–90\': 1/2 củ khoai/ổi/sandwich nhẹ bụng.', 'Sau tập 1–2h: bữa chính giàu 30–45g đạm + tinh bột phức.'] },
  { time: 'Tối (18h30–20h)', title: 'Nghỉ tiêu hóa 12–13h qua đêm', bullets: ['Ăn trước khi ngủ ít nhất 2,5–3 tiếng, ưu tiên cá saba/đạm nạc + rau.', 'Khoảng nghỉ 12–13h qua đêm giúp hạ đường huyết đêm & kích hoạt sửa chữa tế bào.'] }
];

const SYNERGY_CARDS = [
  { pair: 'Cà chua chín + Chất béo tốt', tag: 'Tăng Lycopene 2–4×', desc: 'Nhiệt nấu kết hợp dầu ô liu / cá saba / đậu hũ giúp hòa tan và hấp thu tối đa lycopene bảo vệ DNA & da.' },
  { pair: 'Ổi / Bông cải + Bò / Đậu hũ', tag: 'Tăng hấp thu Sắt', desc: 'Vitamin C chuyển sắt thực vật sang dạng dễ hấp thu. Tránh uống trà/cà phê đặc sát bữa ăn giàu sắt.' },
  { pair: 'Bông cải cắt nghỉ 10–15\' rồi hấp ngắn', tag: 'Giữ Sulforaphane', desc: 'Cho enzyme myrosinase kịp tạo sulforaphane (kích hoạt cơ chế giải độc gan Nrf2), không luộc quá nhừ.' },
  { pair: 'Tỏi băm nghỉ 10\' trước khi nấu', tag: 'Kích hoạt Allicin', desc: 'Băm tỏi đầu tiên trước khi ướp thịt/cá giúp tạo hợp chất lưu huỳnh kháng viêm, hỗ trợ mạch máu.' },
  { pair: 'Cá saba NCKD 170–180°C (10–12\')', tag: 'Tránh HCAs / PAHs', desc: 'Lót giấy nến, không nướng cháy khét >200°C để giữ nguyên Omega-3 EPA/DHA và giảm hợp chất gây viêm.' },
  { pair: 'Khoai / cơm nấu chín để nguội', tag: 'Tinh bột kháng', desc: 'Bảo quản mát tạo resistant starch nuôi lợi khuẩn sinh butyrate, bảo vệ niêm mạc ruột & đại tràng.' }
];

const CELLULAR_PILLARS = [
  { name: 'Omega-3 EPA + DHA', src: 'Cá saba Na Uy 250g/tuần', role: 'Mềm màng tế bào, hạ viêm mạn tính, hỗ trợ tim, não, da & tinh trùng.' },
  { name: 'Polyphenol & Flavanol', src: 'Cacao 10g, đậu nành, ổi, gia vị', role: 'Dập gốc tự do, tăng nitric oxide lưu thông máu ngoại vi.' },
  { name: 'Carotenoid (Lycopene, Lutein)', src: 'Cà chua chín, khoai lang, trứng', role: 'Chống oxy hóa bảo vệ DNA, thị lực, da & tuyến sinh dục.' },
  { name: 'Sulforaphane & Folate', src: 'Bông cải xanh, cải thìa', role: 'Kích hoạt enzyme giải độc pha II & hỗ trợ sửa chữa DNA.' },
  { name: 'Chất xơ & Prebiotic', src: 'Rau, ổi, khoai cả vỏ, hạt bí, tinh bột kháng', role: 'Nuôi hệ vi sinh ruột — trụ cột miễn dịch & giảm viêm hệ thống.' }
];

const WCRF_RULES = [
  'Duy trì cân nặng & vòng eo khỏe mạnh (giảm cytokine viêm từ mỡ nội tạng).',
  'Tránh thịt chế biến sẵn (xúc xích, thịt nguội, giăm bông); giữ thịt đỏ vừa phải (≤350–500g chín/tuần).',
  'Hạn chế đồ uống có đường & đồ chiên đi chiên lại (chống kháng insulin & glycation lão hóa da).',
  'Tránh thuốc lá tuyệt đối & hạn chế rượu bia; bảo vệ da bằng kem chống nắng SPF 30–50+.',
  'Xoay vòng theo mùa để đạt 25–30 loại thực vật/tuần (đổi chéo súp lơ/cải bó xôi/cà rốt/trái cây).',
  'Tiêm ngừa (HPV, Viêm gan B) & tầm soát định kỳ (mỡ máu, HbA1c, men gan, thận, 25(OH)D).',
  'Lưu ý khoa học: dinh dưỡng & lối sống giúp giảm nguy cơ bệnh mạn tính, không thay thế điều trị/tầm soát y khoa.'
];

const LIFESTYLE_HABITS = [
  { id: 'h1', title: 'Nắng sáng 10–15\' + 300ml nước sau thức dậy', desc: 'Đồng bộ nhịp sinh học & khóa giấc ngủ đêm.' },
  { id: 'h2', title: 'Uống đủ 30–35ml nước/kg cân nặng', desc: 'Hỗ trợ thận, tiêu hóa chất xơ & thể tích tinh dịch.' },
  { id: 'h3', title: 'Đi bộ nhẹ 10–15\' sau bữa trưa / tối', desc: 'Hạ đỉnh đường huyết & cải thiện tiêu hóa.' },
  { id: 'h4', title: 'Đứng dậy vươn vai mỗi 45–60\' ngồi máy tính', desc: 'Cắt đứt tác hại của ngồi tĩnh tại kéo dài.' },
  { id: 'h5', title: 'Kháng lực 3–4 buổi/tuần hoặc Zone 2 đủ 150\'/tuần', desc: 'Giữ khối cơ, tăng nhạy insulin & bảo vệ tim mạch.' },
  { id: 'h6', title: 'Ngưng caffeine/cacao sau 15h & ăn tối trước ngủ ≥2,5h', desc: 'Bảo vệ giấc ngủ sâu & quá trình sửa chữa tế bào.' },
  { id: 'h7', title: 'Ngủ 7–8 tiếng + 5\' thở chậm xả stress', desc: 'Thở hít 4s – thở 6–8s để hạ cortisol.' },
  { id: 'h8', title: 'Vệ sinh răng miệng (chỉ nha khoa) & giữ thoáng mát vùng kín', desc: 'Giảm viêm nha chu hệ thống; nam giới tránh mặc bó/laptop trên đùi.' }
];

const NUTRITION_ARTICLES = [
  {
    id: 'omega3',
    category: 'Chất béo thiết yếu',
    tone: 'sky',
    title: 'Omega-3 (EPA & DHA) — Dưỡng chất cho tim, não và màng tế bào',
    lead: 'Cơ thể không tự tổng hợp đủ EPA và DHA nên cần bổ sung đều từ cá biển béo mỗi tuần. Hai axit béo này giúp giữ màng tế bào mềm dẻo, hỗ trợ trí nhớ, thị lực và làm dịu các phản ứng viêm âm ỉ.',
    img: MEAL_IMAGES.basa,
    benefits: ['Bảo vệ sức khỏe tim mạch & mạch máu', 'Hỗ trợ khả năng tập trung, giấc ngủ và thị lực', 'Giảm viêm nhẹ sau vận động cường độ cao'],
    sources: ['Cá saba Na Uy', 'Cá biển béo', 'Hạt óc chó & hạt chia'],
    tip: 'Nướng hoặc hấp ở nhiệt vừa 170–175°C trong 10–12 phút (lót giấy nến) để bảo toàn tối đa axit béo không bão hòa.'
  },
  {
    id: 'protein',
    category: 'Nền tảng cơ bắp',
    tone: 'amber',
    title: 'Đạm hoàn chỉnh & Axit amin thiết yếu',
    lead: 'Đạm là vật liệu xây dựng nên cơ bắp, làn da, mái tóc, enzyme tiêu hóa và hệ miễn dịch. Kết hợp cả đạm động vật nạc lẫn đạm thực vật giúp cơ thể nhận đủ 9 axit amin thiết yếu mà vẫn nhẹ bụng.',
    img: MEAL_IMAGES.chicken,
    benefits: ['Tái tạo mô cơ và duy trì trao đổi chất khỏe mạnh', 'Tạo cảm giác no lâu, ổn định năng lượng giữa các bữa', 'Cung cấp nguyên liệu tổng hợp kháng thể & hormone'],
    sources: ['Ức & má đùi gà', 'Trứng gà', 'Cá phi lê', 'Đậu hũ & Sữa đậu nành'],
    tip: 'Chia đều khoảng 25–35g đạm ở mỗi bữa sáng, trưa, tối giúp cơ thể hấp thu và tổng hợp hiệu quả hơn so với dồn vào một bữa.'
  },
  {
    id: 'minerals',
    category: 'Khoáng chất vi lượng',
    tone: 'rose',
    title: 'Kẽm, Sắt Heme, Selen & Magie',
    lead: 'Bộ tứ khoáng chất dù chỉ cần một lượng nhỏ mỗi ngày nhưng giữ vai trò then chốt trong quá trình vận chuyển oxy, củng cố hàng rào miễn dịch, cân bằng tuyến giáp và thư giãn thần kinh.',
    img: MEAL_IMAGES.beef,
    benefits: ['Tái tạo tế bào máu khỏe mạnh, giảm mệt mỏi', 'Hỗ trợ phục hồi tế bào và đề kháng tự nhiên', 'Thư giãn cơ bắp, cải thiện chất lượng giấc ngủ sâu'],
    sources: ['Thịt bò nạc', 'Tôm tươi', 'Hạt bí xanh', 'Cacao nguyên chất'],
    tip: 'Ăn thực phẩm giàu sắt cùng trái cây giàu Vitamin C để tăng hấp thu sắt; tránh uống trà hoặc cà phê đặc sát giờ ăn.'
  },
  {
    id: 'antioxidants',
    category: 'Chống oxy hóa',
    tone: 'emerald',
    title: 'Vitamin C, Lycopene & Sulforaphane',
    lead: 'Rau củ và trái cây đa sắc màu chứa kho dưỡng chất thực vật (phytonutrients) giúp trung hòa gốc tự do hằng ngày, hỗ trợ tổng hợp collagen và kích hoạt cơ chế thanh lọc tự nhiên của cơ thể.',
    img: MEAL_IMAGES.potato,
    benefits: ['Hỗ trợ làn da sáng khỏe và độ đàn hồi tự nhiên', 'Kích hoạt enzyme bảo vệ tế bào trước stress oxy hóa', 'Tăng sức đề kháng trước thay đổi thời tiết'],
    sources: ['Ổi tươi', 'Bông cải xanh', 'Cà chua chín', 'Khoai lang mật'],
    tip: 'Nấu chín cà chua với chút dầu ô liu giúp tăng hấp thu Lycopene 2–4 lần; bông cải cắt xong nghỉ 10 phút rồi hấp nhanh 3–4 phút.'
  },
  {
    id: 'gut',
    category: 'Hệ vi sinh ruột',
    tone: 'purple',
    title: 'Chất xơ, Lợi khuẩn & Tinh bột kháng',
    lead: 'Đường ruột là nơi cư trú của hơn 70% tế bào miễn dịch. Nuôi dưỡng hệ vi sinh bằng chất xơ đa dạng, thực phẩm lên men tự nhiên và tinh bột kháng giúp tiêu hóa nhẹ nhàng và ổn định đường huyết.',
    img: MEAL_IMAGES.yogurt_snack,
    benefits: ['Duy trì nhu động ruột êm ái và hấp thu dinh dưỡng tốt', 'Hạn chế tăng vọt đường huyết và cảm giác buồn ngủ sau ăn', 'Sản sinh axit béo chuỗi ngắn nuôi niêm mạc đại tràng'],
    sources: ['Sữa chua không đường', 'Khoai hấp để nguội', 'Đậu cove & Cải thìa', 'Bánh mì gạo lứt'],
    tip: 'Khoai lang hoặc khoai tây hấp chín rồi để nguội tự nhiên giúp hình thành tinh bột kháng — nguồn thức ăn yêu thích của lợi khuẩn.'
  },
  {
    id: 'neuro_bone',
    category: 'Trí não & Xương khớp',
    tone: 'orange',
    title: 'Choline, Canxi, Vitamin D & Flavanol',
    lead: 'Bên cạnh năng lượng hằng ngày, não bộ và hệ xương cần nguồn dưỡng chất bền bỉ để duy trì sự minh mẫn, tuần hoàn máu ngoại vi và mật độ xương chắc khỏe theo năm tháng.',
    img: MEAL_IMAGES.toast,
    benefits: ['Hỗ trợ dẫn truyền thần kinh và trí nhớ linh hoạt', 'Củng cố cấu trúc xương, răng và khả năng co giãn cơ', 'Thúc đẩy tuần hoàn máu nhờ hợp chất Flavanol tự nhiên'],
    sources: ['Lòng đỏ trứng', 'Sữa giàu Canxi', 'Bột cacao không đường', 'Cá biển'],
    tip: 'Thưởng thức cacao nguyên chất trước 15h chiều để tận hưởng sự tỉnh táo tự nhiên mà không làm gián đoạn giấc ngủ tối.'
  }
];

const SUPPLEMENT_ROWS = [
  { name: 'Vitamin D3', verdict: 'Nên cân nhắc', tone: 'emerald', note: 'Dân văn phòng ít nắng khó đủ từ thức ăn. Gợi ý 1.000–2.000 IU/ngày (xét nghiệm 25(OH)D trước).' },
  { name: 'Creatine Mono', verdict: 'Đáng nếu tập gym', tone: 'emerald', note: '3–5g/ngày cực rẻ, bằng chứng tăng cơ & sức bền mạnh nhất (đồ ăn khó đạt 5g).' },
  { name: 'Omega-3 viên', verdict: 'Tùy chọn', tone: 'sky', note: 'Đã có cá saba 250g/tuần làm nền (~850mg EPA+DHA/ngày). Chỉ uống thêm loại đạt chuẩn (IFOS/rTG) nếu bỏ cá.' },
  { name: 'Magiê Glycinate', verdict: 'Tùy chọn', tone: 'sky', note: '200–300mg trước ngủ nếu khó ngủ sâu, hay chuột rút hoặc tập nặng.' },
  { name: 'Kẽm (Zinc)', verdict: 'Cẩn trọng liều', tone: 'amber', note: 'Bò + tôm + trứng + hạt bí đã ~10–13mg/ngày. Chỉ bổ sung ngắn hạn 10–15mg/ngày sau ăn; tránh >40mg (thiếu đồng).' },
  { name: 'Selen', verdict: 'Không cần mua', tone: 'rose', note: 'Cá saba + tôm + trứng đã dư nhu cầu 55 µg/ngày. Viên dễ quá liều (UL 400 µg/ngày).' },
  { name: 'Vit C / Lycopene', verdict: 'Ưu tiên đồ ăn', tone: 'rose', note: 'Ổi 13k/kg & cà chua chín rẻ hơn viên, lại kèm chất xơ & polyphenol.' },
  { name: 'CoQ10', verdict: 'Hỏi bác sĩ', tone: 'neutral', note: 'Khá đắt, chỉ dùng theo tư vấn bác sĩ Nam học / Tim mạch (không tự uống kéo dài).' }
];
