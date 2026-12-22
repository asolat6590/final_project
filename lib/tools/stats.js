// Статистика продаж для админки и агента-аналитика.
// Учитываются только оплаченные заказы (status = 'paid'), дата — момент оплаты (paid_at).
// Сутки считаются по Ташкенту (UTC+5, без перехода на летнее время).
// Период [from, to): from включительно, to — нет. from/to — Date или строка ISO.

import { sql } from "../db.js";

export const STORE_TIMEZONE = "Asia/Tashkent";
const TZ_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Начало суток по Ташкенту: 0 — сегодня, -6 — шесть дней назад. */
export function tashkentDayStart(offsetDays = 0, now = new Date()) {
  const local = now.getTime() + TZ_OFFSET_MS;
  return new Date(Math.floor(local / DAY_MS) * DAY_MS - TZ_OFFSET_MS + offsetDays * DAY_MS);
}

function toDate(value, fallback) {
  if (value == null || value === "") return fallback;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error(`Некорректная дата: ${value}`);
  return date;
}

// По умолчанию — последние 30 дней, включая сегодня.
function period(from, to) {
  const end = toDate(to, new Date());
  const start = toDate(from, tashkentDayStart(-29, end));
  if (start >= end) throw new Error("Начало периода должно быть раньше конца");
  return { start: start.toISOString(), end: end.toISOString() };
}

const clampInt = (value, min, max, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : fallback;
};

/**
 * Итоги за период: выручка, число заказов, средний чек, проданные позиции.
 * → { from, to, revenueUzs, orders, avgCheckUzs, itemsSold, discountUzs }
 */
export async function getSalesSummary(from, to) {
  const { start, end } = period(from, to);
  const [row] = await sql`
    SELECT count(*)::int AS orders,
           coalesce(sum(o.total_uzs), 0)::bigint AS revenue,
           coalesce(sum(i.lines), 0)::int AS items,
           coalesce(sum(i.discount), 0)::bigint AS discount
    FROM orders o
    LEFT JOIN LATERAL (
      SELECT count(*) AS lines,
             sum(round(oi.price_uzs * oi.quantity) - oi.line_total_uzs) AS discount
      FROM order_items oi WHERE oi.order_id = o.id
    ) i ON true
    WHERE o.status = 'paid' AND o.paid_at >= ${start}::timestamptz AND o.paid_at < ${end}::timestamptz
  `;
  const revenue = Number(row.revenue);
  return {
    from: start,
    to: end,
    revenueUzs: revenue,
    orders: row.orders,
    avgCheckUzs: row.orders ? Math.round(revenue / row.orders / 100) * 100 : 0,
    itemsSold: row.items,
    discountUzs: Number(row.discount),
  };
}

/**
 * Выручка по дням за последние `days` дней (включая сегодня), дни без продаж — с нулём.
 * → [{ date: "2026-12-17", revenueUzs, orders }]
 */
export async function getSalesByDay(days = 30) {
  const n = clampInt(days, 1, 366, 30);
  const first = tashkentDayStart(-(n - 1)).toISOString();
  const rows = await sql`
    WITH d AS (
      SELECT generate_series(
        (${first}::timestamptz AT TIME ZONE ${STORE_TIMEZONE})::date,
        (now() AT TIME ZONE ${STORE_TIMEZONE})::date,
        interval '1 day'
      )::date AS day
    )
    SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
           coalesce(sum(o.total_uzs), 0)::bigint AS revenue,
           count(o.id)::int AS orders
    FROM d
    LEFT JOIN orders o
      ON o.status = 'paid' AND (o.paid_at AT TIME ZONE ${STORE_TIMEZONE})::date = d.day
    GROUP BY d.day
    ORDER BY d.day
  `;
  return rows.map((r) => ({ date: r.date, revenueUzs: Number(r.revenue), orders: r.orders }));
}

/**
 * Топ товаров по выручке за период.
 * → [{ productId, name, unit, category, quantity, revenueUzs, orders }]
 */
export async function getTopProducts(limit = 10, from, to) {
  const n = clampInt(limit, 1, 100, 10);
  const { start, end } = period(from, to);
  const rows = await sql`
    SELECT oi.product_id, coalesce(p.name, min(oi.product_name)) AS name, p.unit, c.name AS category,
           sum(oi.quantity)::float AS quantity,
           sum(oi.line_total_uzs)::bigint AS revenue,
           count(DISTINCT o.id)::int AS orders
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    LEFT JOIN products p ON p.id = oi.product_id
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE o.status = 'paid' AND o.paid_at >= ${start}::timestamptz AND o.paid_at < ${end}::timestamptz
    GROUP BY oi.product_id, p.name, p.unit, c.name
    ORDER BY revenue DESC, quantity DESC
    LIMIT ${n}
  `;
  return rows.map((r) => ({
    productId: r.product_id,
    name: r.name,
    unit: r.unit ?? "шт",
    category: r.category,
    quantity: Math.round(r.quantity * 10) / 10,
    revenueUzs: Number(r.revenue),
    orders: r.orders,
  }));
}

/**
 * Продажи по категориям (каждая категория стоит в своём ряду зала).
 * → [{ categoryId, slug, name, aisle, color, revenueUzs, orders, share }] — share в процентах от выручки.
 */
export async function getSalesByCategory(from, to) {
  const { start, end } = period(from, to);
  const rows = await sql`
    SELECT c.id, c.slug, c.name, c.aisle, c.color,
           coalesce(sum(s.line_total_uzs), 0)::bigint AS revenue,
           count(DISTINCT s.order_id)::int AS orders
    FROM categories c
    LEFT JOIN (
      SELECT oi.order_id, oi.line_total_uzs, p.category_id
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      JOIN products p ON p.id = oi.product_id
      WHERE o.status = 'paid' AND o.paid_at >= ${start}::timestamptz AND o.paid_at < ${end}::timestamptz
    ) s ON s.category_id = c.id
    GROUP BY c.id
    ORDER BY revenue DESC, c.aisle
  `;
  const total = rows.reduce((sum, r) => sum + Number(r.revenue), 0);
  return rows.map((r) => ({
    categoryId: r.id,
    slug: r.slug,
    name: r.name,
    aisle: r.aisle,
    color: r.color,
    revenueUzs: Number(r.revenue),
    orders: r.orders,
    share: total ? Math.round((Number(r.revenue) / total) * 1000) / 10 : 0,
  }));
}

/**
 * Товары, которых на складе меньше `threshold`, от самых дефицитных.
 * → [{ productId, name, brand, unit, stock, category, aisle, shelf, slot }]
 */
export async function getLowStock(threshold = 10) {
  const limit = clampInt(threshold, 1, 100000, 10);
  const rows = await sql`
    SELECT p.id, p.name, p.brand, p.unit, p.stock, p.shelf, p.slot, c.name AS category, c.aisle
    FROM products p JOIN categories c ON c.id = p.category_id
    WHERE p.stock < ${limit}
    ORDER BY p.stock, p.name
  `;
  return rows.map((r) => ({
    productId: r.id,
    name: r.name,
    brand: r.brand,
    unit: r.unit,
    stock: r.stock,
    category: r.category,
    aisle: r.aisle,
    shelf: r.shelf,
    slot: r.slot,
  }));
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Период для отчёта: последние `days` дней (включая сегодня) или даты по Ташкенту «YYYY-MM-DD» (dateTo включительно).
 * → { from: Date, to: Date, previousFrom: Date, label } — previousFrom..from — такой же период перед ним (для сравнения).
 */
export function tashkentPeriod({ days, dateFrom, dateTo } = {}, now = new Date()) {
  let from;
  let to;
  if (dateFrom || dateTo) {
    if ((dateFrom && !DATE_RE.test(dateFrom)) || (dateTo && !DATE_RE.test(dateTo))) {
      throw new Error("Некорректная дата: нужен формат ГГГГ-ММ-ДД");
    }
    from = dateFrom ? new Date(`${dateFrom}T00:00:00+05:00`) : tashkentDayStart(-29, now);
    to = dateTo ? new Date(new Date(`${dateTo}T00:00:00+05:00`).getTime() + DAY_MS) : now;
    if (to > now) to = now;
  } else {
    const n = clampInt(days, 1, 366, 7);
    from = tashkentDayStart(-(n - 1), now);
    to = now;
  }
  if (from >= to) throw new Error("Начало периода должно быть раньше конца");
  const length = to.getTime() - from.getTime();
  const fmt = (d) => new Date(d.getTime() + TZ_OFFSET_MS).toISOString().slice(0, 10);
  return {
    from,
    to,
    previousFrom: new Date(from.getTime() - length),
    label: `${fmt(from)} — ${fmt(new Date(to.getTime() - 1))}`,
  };
}

/**
 * Хватит ли товара: остаток, продажи за последние `days` дней и на сколько дней хватит при таком темпе.
 * Только товары, которых меньше чем на `coverDays` дней или меньше `threshold` штук/кг.
 * → [{ productId, name, unit, stock, soldQty, perDay, daysLeft }] — daysLeft null, если за период не продавался.
 */
export async function getStockForecast({ days = 14, coverDays = 7, threshold = 10 } = {}) {
  const n = clampInt(days, 1, 90, 14);
  const [sales, products] = await Promise.all([
    getTopProducts(100, tashkentDayStart(-(n - 1))),
    sql`SELECT p.id, p.name, p.unit, p.stock FROM products p ORDER BY p.stock`,
  ]);
  const sold = new Map(sales.map((s) => [s.productId, s.quantity]));
  return products
    .map((p) => {
      const soldQty = sold.get(p.id) ?? 0;
      const perDay = Math.round((soldQty / n) * 10) / 10;
      return {
        productId: p.id,
        name: p.name,
        unit: p.unit,
        stock: p.stock,
        soldQty,
        perDay,
        daysLeft: perDay > 0 ? Math.floor(p.stock / perDay) : null,
      };
    })
    .filter((p) => p.stock < threshold || (p.daysLeft != null && p.daysLeft < coverDays))
    .sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999) || a.stock - b.stock);
}
