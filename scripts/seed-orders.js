// Демо-продажи для графиков админки: 120 оплаченных заказов за последние 30 дней.
// Запуск: npm run seed:orders            (по умолчанию 120 заказов)
//         npm run seed:orders -- 200     (другое количество)
// Повторный запуск заменяет прежние демо-заказы (их session_id начинается с "seed-orders-").
// Склад не меняется: это «прошлые» продажи. Цены — из базы, с учётом действующих скидок.

import { getSql } from "../lib/db.js";
import { applyDiscount } from "../lib/tools/pricing.js";

const sql = getSql();
const COUNT = Math.min(Math.max(Number.parseInt(process.argv[2], 10) || 120, 1), 2000);
const DAYS = 30;
const PREFIX = "seed-orders-";
const TZ_OFFSET_MS = 5 * 60 * 60 * 1000; // Ташкент, UTC+5
const DAY_MS = 24 * 60 * 60 * 1000;
const OPEN_HOUR = 8;
const CLOSE_HOUR = 22;

// Детерминированный генератор: при одном и том же дне запуска картина похожа.
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(Number(process.env.SEED ?? 20261217));
const between = (min, max) => min + rand() * (max - min);
const intBetween = (min, max) => Math.floor(between(min, max + 1));

// Насколько часто покупают товары категории (продукты повседневного спроса — чаще).
const CATEGORY_WEIGHT = { produce: 3, dairy: 2.6, meat: 1.6, grocery: 2.2, drinks: 1.8, sweets: 1.4 };

function pickWeighted(items, weightOf) {
  const total = items.reduce((s, x) => s + weightOf(x), 0);
  let r = rand() * total;
  for (const x of items) {
    r -= weightOf(x);
    if (r <= 0) return x;
  }
  return items.at(-1);
}

function quantityFor(product) {
  if (product.unit === "кг") return intBetween(1, 5) / 2; // 0,5–2,5 кг
  if (product.unit === "л") return intBetween(1, 2);
  return product.slug === "drinks" ? intBetween(1, 4) : intBetween(1, 3);
}

// Сколько заказов в каждый из дней: выходные и последние недели — активнее.
function ordersPerDay(dayStarts) {
  const weights = dayStarts.map((start, i) => {
    const weekday = new Date(start.getTime() + TZ_OFFSET_MS).getUTCDay();
    const weekend = weekday === 0 || weekday === 6 ? 1.35 : 1;
    const growth = 0.8 + (0.45 * i) / (dayStarts.length - 1);
    return weekend * growth * between(0.75, 1.25);
  });
  const total = weights.reduce((s, w) => s + w, 0);
  const exact = weights.map((w) => (w / total) * COUNT);
  const counts = exact.map(Math.floor);
  let left = COUNT - counts.reduce((s, c) => s + c, 0);
  exact
    .map((x, i) => [x - Math.floor(x), i])
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => {
      if (left > 0) {
        counts[i] += 1;
        left -= 1;
      }
    });
  return counts;
}

async function main() {
  const products = await sql`
    SELECT p.id, p.name, p.unit, p.price_uzs, p.stock, c.slug,
           (SELECT max(percent) FROM discounts d
            WHERE d.product_id = p.id AND now() >= d.starts_at AND now() < d.ends_at) AS discount
    FROM products p JOIN categories c ON c.id = p.category_id
    WHERE p.stock > 0
  `;
  if (products.length === 0) throw new Error("В каталоге нет товаров — сначала npm run seed");
  // У каждого товара своя «популярность».
  const popularity = new Map(products.map((p) => [p.id, (CATEGORY_WEIGHT[p.slug] ?? 1) * between(0.3, 2.5)]));

  const now = Date.now();
  const todayStart = Math.floor((now + TZ_OFFSET_MS) / DAY_MS) * DAY_MS - TZ_OFFSET_MS;
  const dayStarts = Array.from({ length: DAYS }, (_, i) => new Date(todayStart - (DAYS - 1 - i) * DAY_MS));
  const counts = ordersPerDay(dayStarts);

  const orders = [];
  dayStarts.forEach((start, dayIndex) => {
    const open = start.getTime() + OPEN_HOUR * 3600_000;
    const close = Math.min(start.getTime() + CLOSE_HOUR * 3600_000, now - 5 * 60_000);
    // Сегодня магазин ещё не открылся — эти заказы добавятся ниже, сдвигом от уже созданных.
    if (close <= open) return;
    for (let k = 0; k < counts[dayIndex]; k++) {
      const paidAt = new Date(between(open, close));
      const createdAt = new Date(paidAt.getTime() - intBetween(1, 6) * 60_000);
      const lines = new Map();
      const size = intBetween(2, 7);
      while (lines.size < Math.min(size, products.length)) {
        const p = pickWeighted(products, (x) => popularity.get(x.id));
        if (lines.has(p.id)) continue;
        const quantity = quantityFor(p);
        const percent = p.discount ?? 0;
        const unitPrice = applyDiscount(p.price_uzs, percent);
        lines.set(p.id, {
          product_id: p.id,
          product_name: p.name,
          price_uzs: p.price_uzs,
          discount_percent: percent,
          unit_price_uzs: unitPrice,
          quantity,
          line_total_uzs: Math.round(unitPrice * quantity),
        });
      }
      const items = [...lines.values()];
      orders.push({
        session_id: `${PREFIX}${String(orders.length + 1).padStart(4, "0")}`,
        total: items.reduce((s, i) => s + i.line_total_uzs, 0),
        created_at: createdAt.toISOString(),
        paid_at: paidAt.toISOString(),
        items,
      });
    }
  });
  // Если сегодняшние заказы не поместились (раннее утро), копируем случайные прошлые с небольшим сдвигом.
  const missing = COUNT - orders.length;
  for (let k = 0; k < missing; k++) {
    const src = orders[intBetween(0, orders.length - 1)];
    const shiftedPaid = new Date(new Date(src.paid_at).getTime() - intBetween(1, 120) * 60_000);
    orders.push({
      ...src,
      session_id: `${PREFIX}${String(orders.length + 1).padStart(4, "0")}`,
      created_at: new Date(shiftedPaid.getTime() - 3 * 60_000).toISOString(),
      paid_at: shiftedPaid.toISOString(),
    });
  }

  const [removed] = await sql`
    WITH del AS (DELETE FROM orders WHERE session_id LIKE ${PREFIX + "%"} RETURNING 1)
    SELECT count(*)::int AS n FROM del
  `;

  const [inserted] = await sql`
    WITH src AS (
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(orders)}::jsonb)
        AS x(session_id text, total bigint, created_at timestamptz, paid_at timestamptz, items jsonb)
    ), ins AS (
      INSERT INTO orders (session_id, status, total_uzs, created_at, paid_at)
      SELECT session_id, 'paid', total, created_at, paid_at FROM src ORDER BY created_at
      RETURNING id, session_id
    ), lines AS (
      INSERT INTO order_items (order_id, product_id, product_name, price_uzs, discount_percent,
                               unit_price_uzs, quantity, line_total_uzs)
      SELECT ins.id, i.product_id, i.product_name, i.price_uzs, i.discount_percent,
             i.unit_price_uzs, i.quantity, i.line_total_uzs
      FROM ins JOIN src ON src.session_id = ins.session_id,
           jsonb_to_recordset(src.items) AS i(product_id int, product_name text, price_uzs int,
             discount_percent int, unit_price_uzs int, quantity numeric, line_total_uzs bigint)
      RETURNING 1
    )
    SELECT (SELECT count(*) FROM ins)::int AS orders, (SELECT count(*) FROM lines)::int AS lines
  `;

  const revenue = orders.reduce((s, o) => s + o.total, 0);
  console.log(
    `Готово: удалено прежних демо-заказов ${removed.n}, создано ${inserted.orders} заказов ` +
      `(${inserted.lines} позиций) на ${revenue.toLocaleString("ru-RU")} сум за ${DAYS} дней.`
  );
}

main().catch((error) => {
  console.error("Ошибка:", error.message);
  process.exit(1);
});
