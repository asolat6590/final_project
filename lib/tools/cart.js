// Корзина покупателя по sessionId (из cookie). Общая логика для API, агентов и MCP.
// Цены и скидки берутся из базы через catalog.js; итог считается здесь, в коде.

import { sql } from "../db.js";
import { getProductsByIds } from "./catalog.js";
import { formatQuantity } from "./pricing.js";

// Ошибка, которую можно показать покупателю (API отдаёт её как 400).
export class CartError extends Error {
  constructor(message, code = "CART_ERROR") {
    super(message);
    this.name = "CartError";
    this.code = code;
  }
}

// Весовой товар можно брать с шагом 0,1 кг, штучный и литровый — только целыми.
function normalizeQuantity(quantity, unit) {
  const q = Number(quantity);
  if (!Number.isFinite(q) || q <= 0) {
    throw new CartError("Количество должно быть больше нуля", "INVALID_QUANTITY");
  }
  if (unit === "кг") {
    const rounded = Math.round(q * 10) / 10;
    if (rounded <= 0) throw new CartError("Минимальный вес — 0,1 кг", "INVALID_QUANTITY");
    return rounded;
  }
  if (!Number.isInteger(q)) {
    throw new CartError("Этот товар продаётся только целыми штуками", "INVALID_QUANTITY");
  }
  return q;
}

function checkSessionId(sessionId) {
  if (typeof sessionId !== "string" || sessionId.length < 8) {
    throw new CartError("Нет сессии покупателя", "NO_SESSION");
  }
}

async function getProductStock(productId) {
  const id = Number(productId);
  if (!Number.isInteger(id) || id <= 0) throw new CartError("Товар не найден", "NOT_FOUND");
  const [row] = await sql`SELECT id, name, unit, stock FROM products WHERE id = ${id}`;
  if (!row) throw new CartError("Товар не найден", "NOT_FOUND");
  return row;
}

async function getOrCreateCartId(sessionId) {
  const [row] = await sql`
    INSERT INTO carts (session_id) VALUES (${sessionId})
    ON CONFLICT (session_id) DO UPDATE SET updated_at = now()
    RETURNING id
  `;
  return row.id;
}

async function findCartId(sessionId) {
  const [row] = await sql`SELECT id FROM carts WHERE session_id = ${sessionId}`;
  return row?.id ?? null;
}

async function currentQuantity(cartId, productId) {
  if (!cartId) return 0;
  const [row] = await sql`
    SELECT quantity FROM cart_items WHERE cart_id = ${cartId} AND product_id = ${productId}
  `;
  return row ? Number(row.quantity) : 0;
}

function stockError(product, inCart) {
  if (product.stock <= 0) {
    return new CartError(`«${product.name}» сейчас нет в наличии`, "OUT_OF_STOCK");
  }
  const extra = inCart > 0 ? `, в корзине уже ${formatQuantity(inCart, product.unit)}` : "";
  return new CartError(
    `На складе только ${formatQuantity(product.stock, product.unit)} «${product.name}»${extra}`,
    "NOT_ENOUGH_STOCK"
  );
}

/**
 * Добавить товар в корзину (количество прибавляется к уже лежащему).
 * Нельзя положить больше, чем есть на складе. Возвращает обновлённую корзину.
 */
export async function addToCart(sessionId, productId, quantity = 1) {
  checkSessionId(sessionId);
  const product = await getProductStock(productId);
  const qty = normalizeQuantity(quantity, product.unit);
  const cartId = await getOrCreateCartId(sessionId);

  // Проверка остатка прямо в запросе: строка не изменится, если итог превысит склад.
  const rows = await sql`
    INSERT INTO cart_items (cart_id, product_id, quantity)
    SELECT ${cartId}::int, p.id, ${qty}::numeric
    FROM products p WHERE p.id = ${product.id} AND p.stock >= ${qty}::numeric
    ON CONFLICT (cart_id, product_id) DO UPDATE
      SET quantity = cart_items.quantity + EXCLUDED.quantity, added_at = now()
      WHERE cart_items.quantity + EXCLUDED.quantity
            <= (SELECT stock FROM products WHERE id = EXCLUDED.product_id)
    RETURNING quantity
  `;
  if (rows.length === 0) {
    throw stockError(product, await currentQuantity(cartId, product.id));
  }
  return getCart(sessionId);
}

/**
 * Установить точное количество товара в корзине; 0 — убрать товар.
 * Возвращает обновлённую корзину.
 */
export async function updateCartItem(sessionId, productId, quantity) {
  checkSessionId(sessionId);
  if (Number(quantity) === 0) return removeFromCart(sessionId, productId);

  const product = await getProductStock(productId);
  const qty = normalizeQuantity(quantity, product.unit);
  if (qty > product.stock) throw stockError(product, 0);

  const cartId = await getOrCreateCartId(sessionId);
  await sql`
    INSERT INTO cart_items (cart_id, product_id, quantity)
    VALUES (${cartId}, ${product.id}, ${qty})
    ON CONFLICT (cart_id, product_id) DO UPDATE SET quantity = EXCLUDED.quantity
  `;
  return getCart(sessionId);
}

/** Убрать товар из корзины целиком. Возвращает обновлённую корзину. */
export async function removeFromCart(sessionId, productId) {
  checkSessionId(sessionId);
  const cartId = await findCartId(sessionId);
  if (cartId) {
    await sql`DELETE FROM cart_items WHERE cart_id = ${cartId} AND product_id = ${Number(productId)}`;
  }
  return getCart(sessionId);
}

/** Очистить корзину. */
export async function clearCart(sessionId) {
  checkSessionId(sessionId);
  await sql`
    DELETE FROM cart_items WHERE cart_id = (SELECT id FROM carts WHERE session_id = ${sessionId})
  `;
  return getCart(sessionId);
}

const emptyCart = () => ({
  items: [],
  itemCount: 0,
  subtotalUzs: 0,
  discountUzs: 0,
  totalUzs: 0,
  hasStockProblems: false,
});

/**
 * Содержимое корзины с текущими ценами и скидками из базы.
 * subtotalUzs — без скидок, discountUzs — сумма скидок, totalUzs — к оплате.
 * itemCount — для значка в шапке: штуки/литры поштучно, весовой товар считается за 1.
 */
export async function getCart(sessionId) {
  if (typeof sessionId !== "string" || sessionId.length < 8) return emptyCart();

  const rows = await sql`
    SELECT ci.product_id, ci.quantity
    FROM cart_items ci JOIN carts c ON c.id = ci.cart_id
    WHERE c.session_id = ${sessionId}
    ORDER BY ci.added_at
  `;
  if (rows.length === 0) return emptyCart();

  const products = await getProductsByIds(rows.map((r) => r.product_id));
  const byId = new Map(products.map((p) => [p.id, p]));

  const cart = emptyCart();
  for (const row of rows) {
    const product = byId.get(row.product_id);
    if (!product) continue;
    const quantity = Number(row.quantity);
    const lineSubtotal = Math.round(product.priceUzs * quantity);
    const lineTotal = Math.round(product.finalPriceUzs * quantity);

    cart.items.push({
      productId: product.id,
      name: product.name,
      brand: product.brand,
      unit: product.unit,
      imageUrl: product.imageUrl,
      category: product.category,
      quantity,
      stock: product.stock,
      exceedsStock: quantity > product.stock,
      priceUzs: product.priceUzs,
      finalPriceUzs: product.finalPriceUzs,
      discount: product.discount,
      lineSubtotalUzs: lineSubtotal,
      lineTotalUzs: lineTotal,
    });
    cart.itemCount += product.unit === "кг" ? 1 : quantity;
    cart.subtotalUzs += lineSubtotal;
    cart.totalUzs += lineTotal;
  }
  cart.discountUzs = cart.subtotalUzs - cart.totalUzs;
  cart.hasStockProblems = cart.items.some((i) => i.exceedsStock);
  return cart;
}
