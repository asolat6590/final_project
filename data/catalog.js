// Стартовый каталог для scripts/seed.js: 6 категорий × 8 товаров = 48 товаров.
// Цены — в сумах, ориентир: ташкентский супермаркет, 2026 год.
// Полка (shelf) и место (slot) вычисляются в seed.js по порядку товаров в категории.

export const categories = [
  { slug: "produce", name: "Овощи и фрукты", aisle: 1, color: "#7f9a6b" },
  { slug: "dairy", name: "Молочные продукты", aisle: 2, color: "#d9b98a" },
  { slug: "meat", name: "Мясные продукты", aisle: 2, color: "#c8623e" },
  { slug: "grocery", name: "Бакалея", aisle: 3, color: "#df8a3c" },
  { slug: "drinks", name: "Напитки", aisle: 4, color: "#8fae8b" },
  { slug: "sweets", name: "Сладости и снэки", aisle: 4, color: "#b56b5a" },
];

export const products = [
  // ── Овощи и фрукты ──────────────────────────────────────────────
  {
    category: "produce", name: "Картофель", brand: "Самарканд", price: 6000, unit: "кг", stock: 320,
    description: "Молодой самаркандский картофель, хорошо подходит для жарки и плова.",
    composition: "Картофель", tags: ["веган", "без глютена", "местное"],
  },
  {
    category: "produce", name: "Помидоры тепличные", brand: "Ташкентская обл.", price: 18000, unit: "кг", stock: 140,
    description: "Красные тепличные помидоры, сладкие и мясистые — для салата ачичук.",
    composition: "Помидоры", tags: ["веган", "без глютена", "местное"],
  },
  {
    category: "produce", name: "Огурцы", brand: "Ташкентская обл.", price: 16000, unit: "кг", stock: 120,
    description: "Хрустящие гладкие огурцы из местных теплиц.",
    composition: "Огурцы", tags: ["веган", "без глютена", "местное"],
  },
  {
    category: "produce", name: "Лук репчатый", brand: "Фергана", price: 5000, unit: "кг", stock: 280,
    description: "Ферганский лук — основа плова, шурпы и самсы.",
    composition: "Лук репчатый", tags: ["веган", "без глютена", "местное"],
  },
  {
    category: "produce", name: "Морковь жёлтая для плова", brand: "Самарканд", price: 7000, unit: "кг", stock: 200,
    description: "Жёлтая морковь, которую нарезают соломкой для настоящего плова.",
    composition: "Морковь", tags: ["веган", "без глютена", "местное"],
  },
  {
    category: "produce", name: "Яблоки", brand: "Наманган", price: 14000, unit: "кг", stock: 180,
    description: "Сочные сладко-кислые яблоки из наманганских садов.",
    composition: "Яблоки", tags: ["веган", "без глютена", "местное", "детское"],
  },
  {
    category: "produce", name: "Бананы", brand: "Эквадор", price: 24000, unit: "кг", stock: 150,
    description: "Спелые импортные бананы.",
    composition: "Бананы", tags: ["веган", "без глютена", "детское"],
  },
  {
    category: "produce", name: "Гранаты", brand: "Сурхандарья", price: 22000, unit: "кг", stock: 90,
    description: "Крупные гранаты с тёмно-красными зёрнами, сезон — осень и зима.",
    composition: "Гранаты", tags: ["веган", "без глютена", "местное"],
  },

  // ── Молочные продукты ───────────────────────────────────────────
  {
    category: "dairy", name: "Молоко 3,2%, 1 л", brand: "Nestlé", price: 15000, unit: "л", stock: 120,
    description: "Пастеризованное коровье молоко.",
    composition: "Молоко нормализованное", tags: ["вегетарианское", "без глютена"],
  },
  {
    category: "dairy", name: "Кефир 2,5%, 1 л", brand: "Musaffo", price: 14000, unit: "л", stock: 90,
    description: "Классический кефир на живой закваске.",
    composition: "Молоко нормализованное, кефирная закваска", tags: ["вегетарианское", "без глютена"],
  },
  {
    category: "dairy", name: "Катык, 900 г", brand: "Lazzat", price: 12000, unit: "шт", stock: 80,
    description: "Густой узбекский катык — к плову, супу и как самостоятельный напиток.",
    composition: "Молоко, закваска", tags: ["вегетарианское", "без глютена", "местное"],
  },
  {
    category: "dairy", name: "Сметана 20%, 400 г", brand: "Musaffo", price: 17000, unit: "шт", stock: 70,
    description: "Густая сметана для блинов, салатов и манты.",
    composition: "Сливки нормализованные, закваска", tags: ["вегетарианское", "без глютена"],
  },
  {
    category: "dairy", name: "Масло сливочное 82,5%, 200 г", brand: "President", price: 34000, unit: "шт", stock: 60,
    description: "Сливочное масло высшего сорта.",
    composition: "Сливки пастеризованные", tags: ["вегетарианское", "без глютена"],
  },
  {
    category: "dairy", name: "Сыр Гауда, 300 г", brand: "Hochland", price: 52000, unit: "шт", stock: 45,
    description: "Полутвёрдый сыр с мягким сливочным вкусом, нарезка.",
    composition: "Молоко, соль, молокосвёртывающий фермент, краситель аннато", tags: ["вегетарианское", "без глютена"],
  },
  {
    category: "dairy", name: "Творог 9%, 400 г", brand: "Lazzat", price: 22000, unit: "шт", stock: 55,
    description: "Рассыпчатый творог для сырников и запеканок.",
    composition: "Молоко нормализованное, закваска", tags: ["вегетарианское", "без глютена", "детское"],
  },
  {
    category: "dairy", name: "Йогурт детский клубничный, 90 г", brand: "Агуша", price: 6000, unit: "шт", stock: 100,
    description: "Питьевой йогурт для детей от 8 месяцев.",
    composition: "Молоко, пюре клубничное, сахар, закваска", tags: ["вегетарианское", "детское"],
  },

  // ── Мясные продукты ─────────────────────────────────────────────
  {
    category: "meat", name: "Говядина мякоть", brand: "Местная ферма", price: 135000, unit: "кг", stock: 40,
    description: "Охлаждённая говяжья мякоть без кости — для плова и шашлыка.",
    composition: "Говядина", tags: ["халяль", "без глютена", "местное"],
  },
  {
    category: "meat", name: "Баранина на кости", brand: "Местная ферма", price: 125000, unit: "кг", stock: 35,
    description: "Свежая баранина на кости — для шурпы и казан-кебаба.",
    composition: "Баранина", tags: ["халяль", "без глютена", "местное"],
  },
  {
    category: "meat", name: "Курица целая", brand: "Bek Broiler", price: 42000, unit: "кг", stock: 60,
    description: "Охлаждённая тушка цыплёнка-бройлера.",
    composition: "Мясо цыплёнка-бройлера", tags: ["халяль", "без глютена"],
  },
  {
    category: "meat", name: "Куриное филе", brand: "Bek Broiler", price: 62000, unit: "кг", stock: 50,
    description: "Охлаждённое филе грудки без кожи.",
    composition: "Филе цыплёнка-бройлера", tags: ["халяль", "без глютена"],
  },
  {
    category: "meat", name: "Фарш говяжий", brand: "Местная ферма", price: 115000, unit: "кг", stock: 30,
    description: "Свежий фарш для манты, чучвары и котлет.",
    composition: "Говядина", tags: ["халяль", "без глютена"],
  },
  {
    category: "meat", name: "Казы", brand: "Qazi Ota", price: 210000, unit: "кг", stock: 15,
    description: "Традиционная колбаса из конины, варёно-копчёная.",
    composition: "Конина, жир конский, соль, специи", tags: ["халяль", "без глютена", "местное"],
  },
  {
    category: "meat", name: "Колбаса докторская, 500 г", brand: "Halol Go'sht", price: 38000, unit: "шт", stock: 45,
    description: "Варёная колбаса из говядины и курицы.",
    composition: "Говядина, мясо птицы, молоко сухое, яйцо, соль, специи", tags: ["халяль"],
  },
  {
    category: "meat", name: "Сосиски куриные, 450 г", brand: "Halol Go'sht", price: 28000, unit: "шт", stock: 60,
    description: "Нежные куриные сосиски.",
    composition: "Мясо птицы, вода, крахмал, соль, специи", tags: ["халяль", "детское"],
  },

  // ── Бакалея ─────────────────────────────────────────────────────
  {
    category: "grocery", name: "Рис девзира", brand: "Фергана", price: 32000, unit: "кг", stock: 150,
    description: "Красный ферганский рис девзира — лучший выбор для плова.",
    composition: "Рис девзира", tags: ["веган", "без глютена", "местное"],
  },
  {
    category: "grocery", name: "Мука пшеничная высший сорт, 2 кг", brand: "Makfa", price: 15000, unit: "шт", stock: 110,
    description: "Мука для лепёшек, самсы и выпечки.",
    composition: "Мука пшеничная хлебопекарная высшего сорта", tags: ["веган"],
  },
  {
    category: "grocery", name: "Масло подсолнечное рафинированное, 1 л", brand: "Олейна", price: 26000, unit: "л", stock: 130,
    description: "Рафинированное дезодорированное масло для жарки.",
    composition: "Масло подсолнечное рафинированное", tags: ["веган", "без глютена"],
  },
  {
    category: "grocery", name: "Сахар-песок", brand: "Хоразм Шакар", price: 13000, unit: "кг", stock: 200,
    description: "Белый кристаллический сахар.",
    composition: "Сахар", tags: ["веган", "без глютена", "местное"],
  },
  {
    category: "grocery", name: "Макароны спагетти, 450 г", brand: "Makfa", price: 11000, unit: "шт", stock: 140,
    description: "Спагетти из твёрдых сортов пшеницы.",
    composition: "Мука из твёрдой пшеницы, вода", tags: ["веган"],
  },
  {
    category: "grocery", name: "Гречка, 900 г", brand: "Увелка", price: 19000, unit: "шт", stock: 90,
    description: "Ядрица гречневая, пропаренная.",
    composition: "Крупа гречневая", tags: ["веган", "без глютена", "детское"],
  },
  {
    category: "grocery", name: "Нут", brand: "Джизак", price: 20000, unit: "кг", stock: 85,
    description: "Крупный нут для плова, хумуса и супов.",
    composition: "Нут", tags: ["веган", "без глютена", "местное"],
  },
  {
    category: "grocery", name: "Чай зелёный №95, 100 г", brand: "Choy 95", price: 15000, unit: "шт", stock: 120,
    description: "Классический узбекский зелёный чай.",
    composition: "Чай зелёный байховый", tags: ["веган", "без глютена"],
  },

  // ── Напитки ─────────────────────────────────────────────────────
  {
    category: "drinks", name: "Вода питьевая негазированная, 1,5 л", brand: "Hydrolife", price: 4500, unit: "шт", stock: 300,
    description: "Очищенная питьевая вода.",
    composition: "Вода питьевая", tags: ["веган", "без глютена", "без сахара", "детское", "местное"],
  },
  {
    category: "drinks", name: "Минеральная вода, 0,5 л", brand: "Chortoq", price: 6000, unit: "шт", stock: 200,
    description: "Лечебно-столовая минеральная вода из Наманганской области.",
    composition: "Вода минеральная природная", tags: ["веган", "без глютена", "без сахара", "местное"],
  },
  {
    category: "drinks", name: "Coca-Cola, 1,5 л", brand: "Coca-Cola", price: 14000, unit: "шт", stock: 180,
    description: "Газированный безалкогольный напиток.",
    composition: "Вода, сахар, углекислый газ, краситель сахарный колер, кислота ортофосфорная, кофеин, ароматизаторы",
    tags: ["веган"],
  },
  {
    category: "drinks", name: "Coca-Cola Zero, 1,5 л", brand: "Coca-Cola", price: 14000, unit: "шт", stock: 90,
    description: "Газированный напиток без сахара.",
    composition: "Вода, углекислый газ, краситель сахарный колер, подсластители, кислота ортофосфорная, кофеин, ароматизаторы",
    tags: ["веган", "без сахара"],
  },
  {
    category: "drinks", name: "Сок яблочный, 1 л", brand: "Bliss", price: 18000, unit: "л", stock: 100,
    description: "100% яблочный сок прямого отжима.",
    composition: "Сок яблочный", tags: ["веган", "без глютена", "детское", "местное"],
  },
  {
    category: "drinks", name: "Холодный чай лимон, 1 л", brand: "Fuse Tea", price: 12000, unit: "шт", stock: 110,
    description: "Негазированный холодный чёрный чай со вкусом лимона.",
    composition: "Вода, сахар, экстракт чёрного чая, сок лимона, ароматизатор", tags: ["веган"],
  },
  {
    category: "drinks", name: "Айран, 0,5 л", brand: "Musaffo", price: 8000, unit: "шт", stock: 70,
    description: "Освежающий кисломолочный напиток с солью.",
    composition: "Молоко, вода, закваска, соль", tags: ["вегетарианское", "без глютена"],
  },
  {
    category: "drinks", name: "Сок детский яблоко, 200 мл", brand: "Агуша", price: 5000, unit: "шт", stock: 140,
    description: "Осветлённый яблочный сок для детей с 4 месяцев.",
    composition: "Сок яблочный", tags: ["веган", "без глютена", "детское", "без сахара"],
  },

  // ── Сладости и снэки ────────────────────────────────────────────
  {
    category: "sweets", name: "Шоколад молочный, 90 г", brand: "Milka", price: 22000, unit: "шт", stock: 120,
    description: "Молочный шоколад из альпийского молока.",
    composition: "Сахар, какао-масло, молоко сухое, какао тёртое, эмульгатор, ароматизатор", tags: ["вегетарианское"],
  },
  {
    category: "sweets", name: "Kinder Chocolate, 100 г", brand: "Kinder", price: 32000, unit: "шт", stock: 80,
    description: "Шоколадные батончики с молочной начинкой.",
    composition: "Молочный шоколад, сахар, молоко сухое, растительный жир, эмульгатор", tags: ["вегетарианское", "детское"],
  },
  {
    category: "sweets", name: "Snickers, 50 г", brand: "Snickers", price: 9000, unit: "шт", stock: 200,
    description: "Шоколадный батончик с арахисом, карамелью и нугой.",
    composition: "Молочный шоколад, арахис, сахар, глюкозный сироп, молоко сухое, жир", tags: ["вегетарианское"],
  },
  {
    category: "sweets", name: "Чипсы сметана и лук, 140 г", brand: "Lay's", price: 19000, unit: "шт", stock: 150,
    description: "Картофельные чипсы со вкусом сметаны и зелёного лука.",
    composition: "Картофель, масло растительное, приправа (сыворотка сухая, лук, соль, ароматизаторы)", tags: ["вегетарианское"],
  },
  {
    category: "sweets", name: "Халва подсолнечная, 350 г", brand: "Ozbek Shirinliklari", price: 16000, unit: "шт", stock: 60,
    description: "Классическая подсолнечная халва.",
    composition: "Ядро семян подсолнечника, сахар, патока, корень солодки", tags: ["веган", "без глютена"],
  },
  {
    category: "sweets", name: "Парварда", brand: "Ozbek Shirinliklari", price: 45000, unit: "кг", stock: 25,
    description: "Узбекская тянучая карамель — традиционное угощение к чаю.",
    composition: "Сахар, вода, мука, лимонная кислота", tags: ["веган", "местное"],
  },
  {
    category: "sweets", name: "Изюм кишмиш", brand: "Самарканд", price: 48000, unit: "кг", stock: 40,
    description: "Золотистый изюм без косточек из винограда кишмиш.",
    composition: "Изюм", tags: ["веган", "без глютена", "местное", "детское"],
  },
  {
    category: "sweets", name: "Курага", brand: "Фергана", price: 65000, unit: "кг", stock: 35,
    description: "Сушёные абрикосы без косточки, без сахара.",
    composition: "Абрикосы сушёные", tags: ["веган", "без глютена", "местное", "без сахара"],
  },
];

// Скидки: 8 товаров, 10–30%. Даты задаются относительно момента запуска seed.
export const discounts = [
  { product: "Помидоры тепличные", percent: 20, title: "Овощи недели" },
  { product: "Бананы", percent: 10, title: "Фрукты недели" },
  { product: "Кефир 2,5%, 1 л", percent: 15, title: "Молочная пятница" },
  { product: "Куриное филе", percent: 10, title: "Мясо по акции" },
  { product: "Макароны спагетти, 450 г", percent: 25, title: "Выгодная бакалея" },
  { product: "Coca-Cola, 1,5 л", percent: 15, title: "Зимняя распродажа" },
  { product: "Шоколад молочный, 90 г", percent: 30, title: "Сладкий декабрь" },
  { product: "Чипсы сметана и лук, 140 г", percent: 20, title: "Снэки к фильму" },
];
