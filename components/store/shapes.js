// Как выглядит товар на полке: простая фигура (коробка, цилиндр, сфера) + размер и цвет.
// Форма — по единице измерения и категории; размер и цвет уточняются по названию.

const COLOR_BY_NAME = [
  [/чипс/i, "#f2c230"], // раньше «лука»: «Чипсы зелёный лук»
  [/(?<![а-яё])(картоф)/i, "#c9a46a"],
  [/(?<![а-яё])(помидор|томат)/i, "#d8452f"],
  [/(?<![а-яё])(огур)/i, "#5f8a3a"],
  [/(?<![а-яё])(лук)/i, "#d9a44f"],
  [/(?<![а-яё])(морков)/i, "#e9a23b"],
  [/(?<![а-яё])(яблок)/i, "#c8412f"],
  [/(?<![а-яё])(банан)/i, "#f1cf4b"],
  [/(?<![а-яё])(гранат)/i, "#9e2236"],
  [/(?<![а-яё])(груш)/i, "#b9c25a"],
  [/молоко|кефир|айран|катык/i, "#f6f1e6"],
  [/сметан|творог|йогурт/i, "#f3ead8"],
  [/масло слив/i, "#f2d27a"],
  [/(?<![а-яё])(сыр)/i, "#f0c04a"],
  [/говяд|баран/i, "#a83a2c"],
  [/куриц|курин|филе/i, "#efb7a0"],
  [/фарш/i, "#b9493d"],
  [/казы|колбас/i, "#9a4a3a"],
  [/сосиск/i, "#d98b6a"],
  [/(?<![а-яё])(рис)/i, "#efe9da"],
  [/(?<![а-яё])(мука)/i, "#e7dcc6"],
  [/подсолн.*масло|масло подсолн/i, "#e8c255"],
  [/(?<![а-яё])(сахар)/i, "#f7f4ee"],
  [/макарон|спагетти/i, "#e0b85f"],
  [/гречк/i, "#8a5a3b"],
  [/(?<![а-яё])(нут)/i, "#d6b57a"],
  [/чай зел/i, "#6f9a55"],
  [/вода|минерал/i, "#a9d2e3"],
  [/coca-cola zero/i, "#262626"],
  [/coca-cola/i, "#c81d25"],
  [/(?<![а-яё])(сок)/i, "#f1a33a"],
  [/холодный чай/i, "#e8b64a"],
  [/шоколад/i, "#6b3d2a"],
  [/kinder/i, "#f2f2f2"],
  [/snickers/i, "#5a3524"],
  [/халва/i, "#c9a57a"],
  [/парварда/i, "#f4efe6"],
  [/изюм/i, "#7b4a2e"],
  [/курага/i, "#e99a3a"],
];

// [regex, {shape, size: [w, h, d], lying?}] — размеры в метрах.
const SIZE_BY_NAME = [
  [/(?<![а-яё])(картоф)/i, { shape: "sphere", size: [0.075, 0.065, 0.065] }],
  [/помидор/i, { shape: "sphere", size: [0.075, 0.07, 0.075] }],
  [/(?<![а-яё])(огур)/i, { shape: "sphere", size: [0.17, 0.045, 0.045] }],
  [/(?<![а-яё])(лук)/i, { shape: "sphere", size: [0.07, 0.07, 0.07] }],
  [/(?<![а-яё])(морков)/i, { shape: "sphere", size: [0.16, 0.04, 0.04] }],
  [/(?<![а-яё])(яблок)/i, { shape: "sphere", size: [0.075, 0.072, 0.075] }],
  [/(?<![а-яё])(банан)/i, { shape: "sphere", size: [0.18, 0.045, 0.06] }],
  [/(?<![а-яё])(гранат)/i, { shape: "sphere", size: [0.09, 0.088, 0.09] }],
  [/молоко|кефир|сок яблочный/i, { shape: "box", size: [0.085, 0.22, 0.085] }],
  [/катык/i, { shape: "cylinder", size: [0.1, 0.13, 0.1] }],
  [/сметан|творог/i, { shape: "cylinder", size: [0.095, 0.085, 0.095] }],
  [/йогурт/i, { shape: "cylinder", size: [0.06, 0.07, 0.06] }],
  [/масло слив/i, { shape: "box", size: [0.1, 0.045, 0.065] }],
  [/(?<![а-яё])(сыр)/i, { shape: "box", size: [0.15, 0.06, 0.1] }],
  [/колбас/i, { shape: "cylinder", size: [0.07, 0.26, 0.07], lying: true }],
  [/сосиск/i, { shape: "box", size: [0.18, 0.04, 0.12] }],
  [/(?<![а-яё])(мука)/i, { shape: "box", size: [0.17, 0.27, 0.09] }],
  [/подсолн|масло подсолн/i, { shape: "cylinder", size: [0.08, 0.29, 0.08] }],
  [/макарон|спагетти/i, { shape: "box", size: [0.075, 0.3, 0.04] }],
  [/гречк/i, { shape: "box", size: [0.13, 0.2, 0.06] }],
  [/чай зел/i, { shape: "box", size: [0.1, 0.14, 0.06] }],
  [/1,5 л/i, { shape: "cylinder", size: [0.09, 0.32, 0.09] }],
  [/0,5 л/i, { shape: "cylinder", size: [0.066, 0.22, 0.066] }],
  [/холодный чай/i, { shape: "cylinder", size: [0.08, 0.27, 0.08] }],
  [/200 мл/i, { shape: "box", size: [0.055, 0.11, 0.04] }],
  [/шоколад/i, { shape: "box", size: [0.08, 0.16, 0.015] }],
  [/kinder/i, { shape: "box", size: [0.11, 0.13, 0.035] }],
  [/snickers/i, { shape: "box", size: [0.13, 0.03, 0.035] }],
  [/чипс/i, { shape: "box", size: [0.18, 0.25, 0.07] }],
  [/red ?bull|энергет/i, { shape: "cylinder", size: [0.066, 0.135, 0.066] }],
  [/orbit|жвачк|жевательная резинка/i, { shape: "box", size: [0.075, 0.02, 0.015] }],
  [/мармелад|haribo/i, { shape: "box", size: [0.14, 0.2, 0.04] }],
  [/пюре/i, { shape: "box", size: [0.09, 0.15, 0.04] }],
  [/(?<![а-яё])(сахар)/i, { shape: "box", size: [0.12, 0.19, 0.08] }],
  [/(?<![а-яё])(рис|нут|фасол|чечевиц)/i, { shape: "box", size: [0.12, 0.2, 0.06] }],
  [/халва/i, { shape: "box", size: [0.12, 0.07, 0.085] }],
];

/** Размер по названию. «Горка» (sphere) — только для овощей и фруктов: «Чипсы зелёный лук» — не лук. */
function namedSize(product) {
  return SIZE_BY_NAME.find(([re, v]) => re.test(product.name) && (v.shape !== "sphere" || product.category.slug === "produce"))?.[1];
}

/** Фигура по единице и категории, если по названию не нашлось уточнения. */
function byUnitAndCategory(product) {
  const cat = product.category.slug;
  if (product.unit === "л") return { shape: "cylinder", size: [0.08, 0.27, 0.08] };
  if (product.unit === "кг") {
    if (cat === "produce") return { shape: "sphere", size: [0.075, 0.07, 0.075] };
    if (cat === "meat") return { shape: "box", size: [0.22, 0.06, 0.16] }; // лоток
    if (cat === "sweets") return { shape: "bin", size: [0.32, 0.2, 0.3] }; // развес в коробе
    return { shape: "box", size: [0.15, 0.24, 0.08] }; // пакет крупы
  }
  if (cat === "drinks") return { shape: "cylinder", size: [0.075, 0.25, 0.075] };
  if (cat === "dairy") return { shape: "cylinder", size: [0.085, 0.09, 0.085] };
  return { shape: "box", size: [0.12, 0.18, 0.06] };
}

export function shapeFor(product) {
  const base = byUnitAndCategory(product);
  // Развес в кг у бакалеи и сладостей — короба, независимо от названия.
  const fixedBin = base.shape === "bin";
  const named = fixedBin ? null : namedSize(product);
  // Если по названию выходит не та фигура, что по единице (например, «1 л» в коробке) — берём название.
  const look = named ?? base;
  const color = COLOR_BY_NAME.find(([re]) => re.test(product.name))?.[1] ?? product.category.color;
  return { ...look, color };
}

/**
 * Экземпляры для одной стороны полки: позиции и масштабы фигур.
 * width — длина места на полке, stock — сколько есть (не ставим больше, чем на складе).
 */
export function facingsFor(look, width, stock) {
  const [w, h, d] = look.lying ? [look.size[1], look.size[0], look.size[2]] : look.size;
  const usable = width - 0.16;
  if (stock <= 0) return [];

  if (look.shape === "bin") {
    const n = Math.max(1, Math.min(Math.floor(usable / (w + 0.04)), 6, stock));
    const gap = usable / n;
    return Array.from({ length: n }, (_, i) => ({ x: -usable / 2 + gap * (i + 0.5), y: 0, z: 0, s: [w, h, d] }));
  }

  if (look.shape === "sphere") {
    // Горка в ящике: два ряда в глубину и второй слой со сдвигом.
    const cols = Math.max(1, Math.min(Math.floor(usable / (w * 1.05)), 34));
    const step = usable / cols;
    const out = [];
    for (let layer = 0; layer < 2; layer++) {
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < cols - layer; i++) {
          if (out.length >= stock * 3) break; // кг: примерно 3 штуки на килограмм
          out.push({
            x: -usable / 2 + step * (i + 0.5 + layer * 0.5),
            y: 0.035 + h / 2 + layer * h * 0.78,
            z: (row - 0.5) * d * 1.1,
            s: [w, h, d],
            jitter: (i * 7 + row * 13 + layer * 31) % 17,
          });
        }
      }
    }
    return out;
  }

  // Коробки и бутылки: один ряд лицом к покупателю; мелочь — по две в глубину.
  const gapX = Math.max(0.012, w * 0.12);
  const cols = Math.max(1, Math.min(Math.floor(usable / (w + gapX)), 30, stock));
  const step = usable / Math.max(cols, 1);
  // Вырезанные упаковки — в два ряда: со стороны видно, что за первым товаром стоит ещё.
  const rows = look.shape === "card" || d < 0.07 ? 2 : 1;
  const out = [];
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < cols; i++) {
      out.push({ x: -usable / 2 + step * (i + 0.5), y: h / 2, z: row * (d + 0.02), s: look.lying ? [look.size[0], look.size[1], look.size[2]] : [w, h, d], lying: look.lying });
    }
  }
  return out;
}

// Развес «насыпью» — остаётся в коробах, даже если фото на белом фоне.
const LOOSE = /изюм|кураг|орех|сухофрукт|финик|урюк|семечк/i;
// Свежее мясо на развес — в лотках под плёнкой, сверху фото.
const isFreshMeat = (p) => p.category.slug === "meat" && p.unit === "кг" && !/казы|колбас|сосис/i.test(p.name);
export const TRAY = { size: [0.2, 0.045, 0.17], tilt: 0.38 };

/**
 * Как товар выглядит в зале с учётом фото (image — из loadProductImages, может быть null, пока грузится):
 *  • «card» — вырезанная с фона упаковка в реальный размер: та же форма и картинка, что в каталоге;
 *  • «tray» — лоток со свежим мясом, сверху фото;
 *  • иначе — простая фигура из shapeFor (фрукты и овощи в ящиках, развес в коробах).
 */
export function lookFor(product, image) {
  const base = shapeFor(product);
  if (base.shape === "sphere") return base;
  if (isFreshMeat(product)) return { shape: "tray", size: TRAY.size, color: base.color };
  if (base.shape === "bin" && LOOSE.test(product.name)) return base;
  const cut = image?.cutout;
  if (!cut) return base;
  const named = namedSize(product) ?? (base.shape === "bin" ? null : base);
  const [sw, sh, sd] = named?.size ?? [0.12, 0.18, 0.06];
  // Самая длинная сторона фото = самая длинная сторона товара.
  const longest = Math.max(sw, sh, sd);
  const [w, h] = cut.aspect >= 1 ? [longest, longest / cut.aspect] : [longest * cut.aspect, longest];
  // Скруглённые бока — у бутылок, банок, стаканчиков и мягких пакетов.
  const round = named?.shape === "cylinder" || /чипс|мармелад|haribo|творог|пюре/i.test(product.name);
  return { shape: "card", size: [w, h, Math.max(0.04, Math.min(sw, sd))], round, color: base.color };
}
