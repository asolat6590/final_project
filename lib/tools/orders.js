// Заказы и оплата через Stripe Checkout (тестовый режим). Общая логика для API, вебхука и MCP.
// Сумма всегда считается здесь из цен в базе — цены от клиента не принимаются.

import { sql } from "../db.js";
import {
  STRIPE_CURRENCY,
  StripeError,
  assertStripeConfigured,
  fromStripeAmount,
  stripeRequest,
  toStripeAmount,
} from "../stripe.js";
import { getCart } from "./cart.js";
import { formatQuantity, formatUzs } from "./pricing.js";

// Stripe не примет платёж меньше эквивалента 0,50 $ — берём с запасом.
export const MIN_ORDER_UZS = 10_000;
// Сколько живёт ссылка на оплату (Stripe допускает от 30 минут до 24 часов).
const CHECKOUT_TTL_SECONDS = 60 * 60;

// Ошибка, которую можно показать покупателю.
export class OrderError extends Error {
  constructor(message, code, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function appOrigin(origin) {
  const base = (origin || process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
  if (!/^https?:\/\//.test(base)) throw new OrderError("Некорректный адрес магазина (APP_URL)", "BAD_ORIGIN", 500);
  return base;
}

// Позиции для Stripe. Весовой товар (1,5 кг) Stripe не умеет — у него quantity только целое,
// поэтому такая позиция идёт одной строкой «Помидоры — 1,5 кг» на сумму строки.
function stripeLineItems(items) {
  return items.map((item) => {
    const whole = Number.isInteger(item.quantity);
    return {
      name: whole ? item.name : `${item.name} — ${formatQuantity(item.quantity, item.unit)}`,
      unitAmount: toStripeAmount(whole ? item.unitPriceUzs : item.lineTotalUzs),
      quantity: whole ? item.quantity : 1,
      description: item.discountPercent ? `Скидка ${item.discountPercent}%` : undefined,
    };
  });
}

/**
 * Создать заказ из корзины и сессию Stripe Checkout.
 * 1) корзина пересчитывается по ценам из базы, 2) проверяются остатки,
 * 3) заказ сохраняется со статусом pending, 4) создаётся Checkout Session.
 * Возвращает { orderId, totalUzs, checkoutUrl, expiresAt }.
 */
export async function createOrder(sessionId, { origin } = {}) {
  assertStripeConfigured(); // без ключа не создаём заказ, который нельзя оплатить
  const base = appOrigin(origin);
  const { orderId, cart } = await saveOrderFromCart(sessionId);

  const lineItems = stripeLineItems(
    cart.items.map((i) => ({
      name: i.name,
      unit: i.unit,
      quantity: i.quantity,
      unitPriceUzs: i.finalPriceUzs,
      lineTotalUzs: i.lineTotalUzs,
      discountPercent: i.discount?.percent ?? 0,
    }))
  );
  // Сумма в Stripe обязана совпасть с суммой заказа в базе.
  const stripeTotal = lineItems.reduce((sum, l) => sum + l.unitAmount * l.quantity, 0);
  if (stripeTotal !== toStripeAmount(cart.totalUzs)) {
    await cancelPendingOrder(orderId);
    throw new OrderError("Не удалось сверить сумму заказа, попробуйте ещё раз", "TOTAL_MISMATCH", 500);
  }

  const params = {
    mode: "payment",
    locale: "ru",
    // Только карты. Старый параметр payment_method_types Stripe больше не принимает.
    "allowed_payment_method_types[0]": "card",
    success_url: `${base}/checkout/success?order=${orderId}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/checkout/cancel?order=${orderId}`,
    client_reference_id: String(orderId),
    "metadata[order_id]": String(orderId),
    "payment_intent_data[metadata][order_id]": String(orderId),
    "payment_intent_data[description]": `Bazaar3D, заказ № ${orderId}`,
    expires_at: String(Math.floor(Date.now() / 1000) + CHECKOUT_TTL_SECONDS),
  };
  lineItems.forEach((l, n) => {
    params[`line_items[${n}][quantity]`] = String(l.quantity);
    params[`line_items[${n}][price_data][currency]`] = STRIPE_CURRENCY;
    params[`line_items[${n}][price_data][unit_amount]`] = String(l.unitAmount);
    params[`line_items[${n}][price_data][product_data][name]`] = l.name;
    if (l.description) params[`line_items[${n}][price_data][product_data][description]`] = l.description;
  });

  let session;
  try {
    session = await stripeRequest("/checkout/sessions", {
      method: "POST",
      params,
      idempotencyKey: `bazaar3d-order-${orderId}`,
    });
  } catch (error) {
    await cancelPendingOrder(orderId);
    throw error;
  }
  if (!session.url) {
    await cancelPendingOrder(orderId);
    throw new StripeError("Stripe не вернул ссылку на оплату", { status: 502, code: "no_checkout_url" });
  }

  await sql`UPDATE orders SET stripe_session_id = ${session.id} WHERE id = ${orderId}`;
  return {
    orderId,
    totalUzs: cart.totalUzs,
    checkoutUrl: session.url,
    expiresAt: new Date(session.expires_at * 1000).toISOString(),
  };
}

/**
 * Пересчитать корзину по базе, проверить остатки и сохранить заказ со статусом pending.
 * Возвращает { orderId, cart }. Stripe здесь не вызывается.
 */
export async function saveOrderFromCart(sessionId) {
  if (typeof sessionId !== "string" || sessionId.length < 8) {
    throw new OrderError("Корзина не найдена", "NO_SESSION");
  }
  const cart = await getCart(sessionId);
  if (cart.items.length === 0) throw new OrderError("Корзина пуста", "EMPTY_CART");
  const short = cart.items.filter((i) => i.quantity > i.stock);
  if (short.length > 0) {
    const list = short
      .map((i) => (i.stock > 0 ? `${i.name} (есть ${formatQuantity(i.stock, i.unit)})` : `${i.name} (нет в наличии)`))
      .join(", ");
    throw new OrderError(`Не хватает на складе: ${list}. Уменьшите количество в корзине.`, "NOT_ENOUGH_STOCK");
  }
  if (cart.totalUzs < MIN_ORDER_UZS) {
    throw new OrderError(`Минимальная сумма онлайн-оплаты — ${formatUzs(MIN_ORDER_UZS)}`, "TOO_SMALL");
  }

  const items = cart.items.map((i) => ({
    product_id: i.productId,
    product_name: i.name,
    unit: i.unit,
    price_uzs: i.priceUzs,
    discount_percent: i.discount?.percent ?? 0,
    unit_price_uzs: i.finalPriceUzs,
    quantity: i.quantity,
    line_total_uzs: i.lineTotalUzs,
  }));

  // Заказ и его позиции — одним запросом (атомарно).
  const [created] = await sql`
    WITH o AS (
      INSERT INTO orders (session_id, status, total_uzs)
      VALUES (${sessionId}, 'pending', ${cart.totalUzs}::bigint)
      RETURNING id
    ), ins AS (
      INSERT INTO order_items (order_id, product_id, product_name, price_uzs, discount_percent,
                               unit_price_uzs, quantity, line_total_uzs)
      SELECT o.id, x.product_id, x.product_name, x.price_uzs, x.discount_percent,
             x.unit_price_uzs, x.quantity, x.line_total_uzs
      FROM o, jsonb_to_recordset(${JSON.stringify(items)}::jsonb) AS x(
        product_id int, product_name text, price_uzs int, discount_percent int,
        unit_price_uzs int, quantity numeric, line_total_uzs bigint)
      RETURNING 1
    )
    SELECT id FROM o
  `;
  const orderId = created.id;
  return { orderId, cart };
}

async function cancelPendingOrder(orderId) {
  await sql`UPDATE orders SET status = 'cancelled' WHERE id = ${orderId} AND status = 'pending'`;
}

/** Заказ с позициями или null. */
export async function getOrder(orderId) {
  const id = Number(orderId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const [order] = await sql`
    SELECT id, session_id, status, total_uzs, stripe_session_id, created_at, paid_at
    FROM orders WHERE id = ${id}
  `;
  if (!order) return null;
  const items = await sql`
    SELECT oi.product_id, oi.product_name, oi.price_uzs, oi.discount_percent, oi.unit_price_uzs,
           oi.quantity, oi.line_total_uzs, p.unit, p.image_url
    FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id
    WHERE oi.order_id = ${id}
    ORDER BY oi.id
  `;
  return {
    id: order.id,
    sessionId: order.session_id,
    status: order.status,
    totalUzs: Number(order.total_uzs),
    stripeSessionId: order.stripe_session_id,
    createdAt: order.created_at,
    paidAt: order.paid_at,
    items: items.map((r) => ({
      productId: r.product_id,
      name: r.product_name,
      unit: r.unit ?? "шт",
      imageUrl: r.image_url,
      priceUzs: r.price_uzs,
      discountPercent: r.discount_percent,
      unitPriceUzs: r.unit_price_uzs,
      quantity: Number(r.quantity),
      lineTotalUzs: Number(r.line_total_uzs),
    })),
  };
}

/**
 * Отметить заказ оплаченным по завершённой сессии Stripe (из вебхука или со страницы успеха).
 * Идемпотентно: заказ переходит pending → paid один раз, и только в этот момент одним
 * SQL-запросом списываются остатки и из корзины убираются купленные товары.
 * Повторный вызов (повторный вебхук) ничего не меняет и возвращает { alreadyPaid: true }.
 */
export async function markOrderPaid(stripeSession) {
  const orderId = Number(stripeSession?.metadata?.order_id || stripeSession?.client_reference_id);
  if (!Number.isInteger(orderId) || orderId <= 0) return { ok: false, reason: "no_order_id" };
  if (stripeSession.payment_status !== "paid") return { ok: false, orderId, reason: "not_paid" };

  const order = await getOrder(orderId);
  if (!order) return { ok: false, orderId, reason: "order_not_found" };
  if (order.stripeSessionId && order.stripeSessionId !== stripeSession.id) {
    return { ok: false, orderId, reason: "session_mismatch" };
  }
  if (
    stripeSession.currency !== STRIPE_CURRENCY ||
    fromStripeAmount(stripeSession.amount_total) !== order.totalUzs
  ) {
    return { ok: false, orderId, reason: "amount_mismatch" };
  }

  // Весовой товар списывается с округлением вверх: остаток в базе хранится целым числом.
  const [result] = await sql`
    WITH paid AS (
      UPDATE orders SET status = 'paid', paid_at = now(), stripe_session_id = ${stripeSession.id}
      WHERE id = ${orderId} AND status IN ('pending', 'cancelled')
      RETURNING id, session_id
    ), stock AS (
      UPDATE products p
      SET stock = GREATEST(p.stock - CEIL(oi.quantity)::int, 0)
      FROM order_items oi, paid
      WHERE oi.order_id = paid.id AND p.id = oi.product_id
      RETURNING p.id
    ), cleared AS (
      DELETE FROM cart_items ci
      USING carts c, paid
      WHERE ci.cart_id = c.id AND c.session_id = paid.session_id
        AND ci.product_id IN (SELECT product_id FROM order_items WHERE order_id = paid.id)
      RETURNING ci.product_id
    )
    SELECT (SELECT count(*) FROM paid)::int AS paid,
           (SELECT count(*) FROM stock)::int AS stock_updated,
           (SELECT count(*) FROM cleared)::int AS cart_cleared
  `;
  if (result.paid === 0) return { ok: true, orderId, alreadyPaid: true };
  return { ok: true, orderId, alreadyPaid: false, stockUpdated: result.stock_updated, cartCleared: result.cart_cleared };
}

/** Ссылка на оплату истекла — заказ отменяется (если ещё не оплачен). */
export async function markOrderExpired(stripeSession) {
  const orderId = Number(stripeSession?.metadata?.order_id || stripeSession?.client_reference_id);
  if (!Number.isInteger(orderId) || orderId <= 0) return { ok: false, reason: "no_order_id" };
  await cancelPendingOrder(orderId);
  return { ok: true, orderId };
}

/**
 * Сверить заказ со Stripe, если вебхук ещё не дошёл (например, локально без stripe listen).
 * Делает то же, что вебхук, и так же идемпотентно.
 */
export async function syncOrderWithStripe(order) {
  if (!order || order.status === "paid" || !order.stripeSessionId) return order;
  try {
    const session = await stripeRequest(`/checkout/sessions/${encodeURIComponent(order.stripeSessionId)}`);
    if (session.payment_status === "paid") {
      await markOrderPaid(session);
      return getOrder(order.id);
    }
  } catch (error) {
    console.error("[orders] не удалось сверить заказ со Stripe:", error.message);
  }
  return order;
}
