// Операции владельца магазина: цены и остатки, скидки, список заказов.
// Вызываются только из /api/admin/* (после проверки входа) и страниц /admin.

import { sql } from "../db.js";

// Ошибка ввода, которую можно показать в админке (API отдаёт 400/404).
export class AdminError extends Error {
  constructor(message, code = "INVALID", status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const MAX_PRICE_UZS = 100_000_000;
const MAX_STOCK = 1_000_000;

function positiveId(value, what = "id") {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new AdminError(`Некорректный ${what}`);
  return id;
}

function wholeNumber(value, { min, max, label }) {
  const n = typeof value === "string" ? Number(value.replace(/\s/g, "")) : Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new AdminError(`${label}: целое число от ${min.toLocaleString("ru-RU")} до ${max.toLocaleString("ru-RU")}`);
  }
  return n;
}

// ── Товары ─────────────────────────────────────────────────────────

/** Изменить цену (сумы, кратно 100) и/или остаток. → { id, name, priceUzs, stock } */
export async function updateProduct(productId, { priceUzs, stock } = {}) {
  const id = positiveId(productId, "id товара");
  const price = priceUzs === undefined ? null : wholeNumber(priceUzs, { min: 100, max: MAX_PRICE_UZS, label: "Цена" });
  if (price !== null && price % 100 !== 0) throw new AdminError("Цена должна быть кратна 100 сум");
  const qty = stock === undefined ? null : wholeNumber(stock, { min: 0, max: MAX_STOCK, label: "Остаток" });
  if (price === null && qty === null) throw new AdminError("Нечего менять: укажите цену или остаток");

  const [row] = await sql`
    UPDATE products
    SET price_uzs = coalesce(${price}::int, price_uzs),
        stock = coalesce(${qty}::int, stock)
    WHERE id = ${id}
    RETURNING id, name, price_uzs, stock
  `;
  if (!row) throw new AdminError("Товар не найден", "NOT_FOUND", 404);
  return { id: row.id, name: row.name, priceUzs: row.price_uzs, stock: row.stock };
}

// ── Скидки ─────────────────────────────────────────────────────────

// status (active / scheduled / ended) считается в SQL по часам базы: часы сервера и базы могут расходиться.
const toDiscount = (r) => ({
  id: r.id,
  productId: r.product_id,
  productName: r.product_name,
  priceUzs: r.price_uzs,
  percent: r.percent,
  title: r.title,
  startsAt: new Date(r.starts_at).toISOString(),
  endsAt: new Date(r.ends_at).toISOString(),
  status: r.status,
});

/** Все скидки: сначала действующие, затем запланированные, затем завершённые. */
export async function listDiscounts() {
  const rows = await sql`
    SELECT d.id, d.product_id, d.percent, d.title, d.starts_at, d.ends_at, p.name AS product_name, p.price_uzs,
           CASE WHEN d.ends_at <= now() THEN 'ended' WHEN d.starts_at > now() THEN 'scheduled' ELSE 'active' END AS status
    FROM discounts d JOIN products p ON p.id = d.product_id
    ORDER BY (d.ends_at <= now()), (d.starts_at > now()), d.ends_at DESC, d.id DESC
  `;
  return rows.map(toDiscount);
}

function readDiscountInput(input, current) {
  const percent =
    input.percent === undefined ? current?.percent : wholeNumber(input.percent, { min: 1, max: 90, label: "Скидка, %" });
  const title = input.title === undefined ? current?.title ?? "" : String(input.title).trim().slice(0, 120);
  const startsAt =
    input.startsAt === undefined || input.startsAt === "" ? current?.startsAt ?? new Date() : new Date(input.startsAt);
  const endsAt = input.endsAt === undefined ? current?.endsAt : new Date(input.endsAt);
  if (!(startsAt instanceof Date) || Number.isNaN(startsAt.getTime())) throw new AdminError("Некорректная дата начала");
  if (!(endsAt instanceof Date) || Number.isNaN(endsAt.getTime())) throw new AdminError("Укажите дату окончания");
  if (endsAt <= startsAt) throw new AdminError("Скидка должна заканчиваться позже, чем начинается");
  if (percent === undefined) throw new AdminError("Укажите размер скидки");
  return { percent, title, startsAt, endsAt };
}

async function getDiscount(id) {
  const [row] = await sql`
    SELECT d.id, d.product_id, d.percent, d.title, d.starts_at, d.ends_at, p.name AS product_name, p.price_uzs,
           CASE WHEN d.ends_at <= now() THEN 'ended' WHEN d.starts_at > now() THEN 'scheduled' ELSE 'active' END AS status
    FROM discounts d JOIN products p ON p.id = d.product_id WHERE d.id = ${id}
  `;
  if (!row) throw new AdminError("Скидка не найдена", "NOT_FOUND", 404);
  return row;
}

/** Создать скидку: { productId, percent, title?, startsAt?, endsAt }. */
export async function createDiscount(input = {}) {
  const productId = positiveId(input.productId, "товар");
  const d = readDiscountInput(input);
  if (d.endsAt <= new Date()) throw new AdminError("Дата окончания уже прошла");
  const [exists] = await sql`SELECT id FROM products WHERE id = ${productId}`;
  if (!exists) throw new AdminError("Товар не найден", "NOT_FOUND", 404);
  const [row] = await sql`
    INSERT INTO discounts (product_id, percent, title, starts_at, ends_at)
    VALUES (${productId}, ${d.percent}, ${d.title}, ${d.startsAt.toISOString()}::timestamptz, ${d.endsAt.toISOString()}::timestamptz)
    RETURNING id
  `;
  return toDiscount(await getDiscount(row.id));
}

/** Изменить размер, название или сроки скидки. */
export async function updateDiscount(discountId, input = {}) {
  const id = positiveId(discountId, "id скидки");
  const row = await getDiscount(id);
  const d = readDiscountInput(input, {
    percent: row.percent,
    title: row.title,
    startsAt: new Date(row.starts_at),
    endsAt: new Date(row.ends_at),
  });
  await sql`
    UPDATE discounts
    SET percent = ${d.percent}, title = ${d.title},
        starts_at = ${d.startsAt.toISOString()}::timestamptz, ends_at = ${d.endsAt.toISOString()}::timestamptz
    WHERE id = ${id}
  `;
  return toDiscount(await getDiscount(id));
}

/** Выключить скидку сейчас: она заканчивается в этот момент (история сохраняется). */
export async function disableDiscount(discountId) {
  const id = positiveId(discountId, "id скидки");
  const [row] = await sql`
    UPDATE discounts
    SET starts_at = LEAST(starts_at, now() - interval '1 second'),
        ends_at = LEAST(ends_at, now())
    WHERE id = ${id}
    RETURNING id
  `;
  if (!row) throw new AdminError("Скидка не найдена", "NOT_FOUND", 404);
  return toDiscount(await getDiscount(id));
}

// ── Заказы ─────────────────────────────────────────────────────────

const ORDER_STATUSES = ["pending", "paid", "cancelled"];

/**
 * Заказы с составом, новые сверху. { status?, search? (номер заказа), limit?, offset? }
 * → { total, orders: [{ id, status, totalUzs, createdAt, paidAt, items: [...] }] }
 */
export async function listOrders({ status, search, limit = 50, offset = 0 } = {}) {
  const st = ORDER_STATUSES.includes(status) ? status : null;
  const orderId = /^\d+$/.test(String(search ?? "").trim()) ? Number(String(search).trim()) : null;
  const lim = Math.min(Math.max(Number.parseInt(limit, 10) || 50, 1), 200);
  const off = Math.max(Number.parseInt(offset, 10) || 0, 0);

  const [{ total }] = await sql`
    SELECT count(*)::int AS total FROM orders
    WHERE (${st}::text IS NULL OR status = ${st}) AND (${orderId}::int IS NULL OR id = ${orderId})
  `;
  const rows = await sql`
    SELECT o.id, o.status, o.total_uzs, o.created_at, o.paid_at, o.stripe_session_id IS NOT NULL AS via_stripe,
           coalesce(json_agg(json_build_object(
             'name', oi.product_name, 'quantity', oi.quantity, 'unit', p.unit,
             'unitPriceUzs', oi.unit_price_uzs, 'discountPercent', oi.discount_percent,
             'lineTotalUzs', oi.line_total_uzs
           ) ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
    FROM orders o
    LEFT JOIN order_items oi ON oi.order_id = o.id
    LEFT JOIN products p ON p.id = oi.product_id
    WHERE (${st}::text IS NULL OR o.status = ${st}) AND (${orderId}::int IS NULL OR o.id = ${orderId})
    GROUP BY o.id
    ORDER BY o.created_at DESC, o.id DESC
    LIMIT ${lim} OFFSET ${off}
  `;
  return {
    total,
    orders: rows.map((r) => ({
      id: r.id,
      status: r.status,
      totalUzs: Number(r.total_uzs),
      createdAt: new Date(r.created_at).toISOString(),
      paidAt: r.paid_at ? new Date(r.paid_at).toISOString() : null,
      viaStripe: r.via_stripe,
      items: r.items.map((i) => ({ ...i, quantity: Number(i.quantity), unit: i.unit ?? "шт", lineTotalUzs: Number(i.lineTotalUzs) })),
    })),
  };
}
