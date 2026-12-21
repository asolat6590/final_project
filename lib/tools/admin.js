// Операции владельца магазина: товары (создание, правка, картинки), скидки, список заказов.
// Вызываются только из /api/admin/* (после проверки входа) и страниц /admin.

import { getSql, sql } from "../db.js";
import { deleteImageIfUnused, isAllowedImageUrl } from "./images.js";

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

const UNITS = ["шт", "кг", "л"];
const SHELVES = 3;
const MAX_TAGS = 8;

function text(value, { label, min = 0, max }) {
  const v = String(value ?? "").replace(/\s+/g, " ").trim();
  if (v.length < min) throw new AdminError(min === 1 ? `Заполните поле «${label}»` : `${label}: не короче ${min} символов`);
  if (v.length > max) throw new AdminError(`${label}: не длиннее ${max} символов`);
  return v;
}

function longText(value, { label, max }) {
  const v = String(value ?? "").trim();
  if (v.length > max) throw new AdminError(`${label}: не длиннее ${max} символов`);
  return v;
}

function readTags(value) {
  const list = Array.isArray(value) ? value : String(value ?? "").split(",");
  const tags = [...new Set(list.map((t) => String(t).trim().toLowerCase()).filter(Boolean))];
  if (tags.length > MAX_TAGS) throw new AdminError(`Не больше ${MAX_TAGS} тегов`);
  if (tags.some((t) => t.length > 30)) throw new AdminError("Тег: не длиннее 30 символов");
  return tags;
}

/**
 * Проверить поля товара. Для нового товара обязательны все основные поля, при правке — только переданные.
 * Возвращает только поля, которые нужно записать.
 */
function readProductInput(input, { partial }) {
  const has = (k) => input[k] !== undefined;
  const need = (k) => !partial || has(k);
  const out = {};
  if (need("name")) out.name = text(input.name, { label: "Название", min: 2, max: 120 });
  if (need("brand")) out.brand = text(input.brand, { label: "Бренд / производитель", min: 1, max: 80 });
  if (need("categoryId")) out.categoryId = positiveId(input.categoryId, "раздел");
  if (need("priceUzs")) {
    out.priceUzs = wholeNumber(input.priceUzs, { min: 100, max: MAX_PRICE_UZS, label: "Цена" });
    if (out.priceUzs % 100 !== 0) throw new AdminError("Цена должна быть кратна 100 сум");
  }
  if (need("unit")) {
    if (!UNITS.includes(input.unit)) throw new AdminError("Единица: шт, кг или л");
    out.unit = input.unit;
  }
  if (need("stock")) out.stock = wholeNumber(input.stock ?? 0, { min: 0, max: MAX_STOCK, label: "Остаток" });
  if (has("description") || !partial) out.description = longText(input.description, { label: "Описание", max: 1000 });
  if (has("composition") || !partial) out.composition = longText(input.composition, { label: "Состав", max: 1000 });
  if (has("tags") || !partial) out.tags = readTags(input.tags);
  if (has("imageUrl") && input.imageUrl !== null && input.imageUrl !== "") {
    if (!isAllowedImageUrl(input.imageUrl)) throw new AdminError("Некорректная картинка: загрузите файл через админку");
    out.imageUrl = input.imageUrl;
  }
  return out;
}

async function getCategory(id) {
  const [row] = await sql`SELECT id, slug, aisle FROM categories WHERE id = ${id}`;
  if (!row) throw new AdminError("Раздел не найден", "NOT_FOUND", 404);
  return row;
}

async function assertUniqueName(name, exceptId = 0) {
  const [dup] = await sql`SELECT id FROM products WHERE lower(name) = lower(${name}) AND id <> ${exceptId}`;
  if (dup) throw new AdminError(`Товар «${name}» уже есть (#${dup.id})`, "DUPLICATE", 409);
}

/**
 * Место на полке для товара раздела. Каждый раздел занимает свой блок мест (slot) в ряду.
 * Сначала заполняем свободные полки внутри блока, иначе добавляем место в конец блока
 * и сдвигаем следующие разделы этого ряда на одно место (3D-зал перестроится сам).
 * → { shelf, slot, shiftAfter }: shiftAfter — сдвинуть товары других разделов ряда со slot > shiftAfter.
 */
async function findPlace(category, exceptId = 0) {
  const rows = await sql`
    SELECT p.category_id, p.shelf, p.slot
    FROM products p JOIN categories c ON c.id = p.category_id
    WHERE c.aisle = ${category.aisle} AND p.id <> ${exceptId}
  `;
  const own = rows.filter((r) => r.category_id === category.id);
  if (!own.length) {
    const last = Math.max(0, ...rows.map((r) => r.slot));
    return { shelf: 1, slot: last + 1, shiftAfter: null };
  }
  const taken = new Set(own.map((r) => `${r.slot}:${r.shelf}`));
  const first = Math.min(...own.map((r) => r.slot));
  const last = Math.max(...own.map((r) => r.slot));
  for (let slot = first; slot <= last; slot++) {
    for (let shelf = 1; shelf <= SHELVES; shelf++) {
      if (!taken.has(`${slot}:${shelf}`)) return { shelf, slot, shiftAfter: null };
    }
  }
  const othersAfter = rows.some((r) => r.category_id !== category.id && r.slot > last);
  return { shelf: 1, slot: last + 1, shiftAfter: othersAfter ? last : null };
}

const shiftQuery = (db, category, after) => db`
  UPDATE products p SET slot = p.slot + 1
  FROM categories c
  WHERE c.id = p.category_id AND c.aisle = ${category.aisle} AND p.category_id <> ${category.id} AND p.slot > ${after}
`;

async function productById(id) {
  const [row] = await sql`
    SELECT id, name, brand, category_id, price_uzs, unit, stock, description, composition, tags, image_url, shelf, slot
    FROM products WHERE id = ${id}
  `;
  if (!row) throw new AdminError("Товар не найден", "NOT_FOUND", 404);
  return row;
}

const toAdminProduct = (r) => ({
  id: r.id,
  name: r.name,
  brand: r.brand,
  categoryId: r.category_id,
  priceUzs: r.price_uzs,
  unit: r.unit,
  stock: r.stock,
  description: r.description,
  composition: r.composition,
  tags: r.tags,
  imageUrl: r.image_url,
  shelf: r.shelf,
  slot: r.slot,
});

/**
 * Новый товар: { name, brand, categoryId, priceUzs, unit, stock, description?, composition?, tags?, imageUrl? }.
 * Место на полке подбирается автоматически; без картинки ставится заглушка раздела.
 */
export async function createProduct(input = {}) {
  const p = readProductInput(input, { partial: false });
  const category = await getCategory(p.categoryId);
  await assertUniqueName(p.name);
  const place = await findPlace(category);
  const imageUrl = p.imageUrl ?? `/placeholders/${category.slug}.svg`;

  const db = getSql();
  const queries = [];
  if (place.shiftAfter !== null) queries.push(shiftQuery(db, category, place.shiftAfter));
  queries.push(db`
    INSERT INTO products (name, brand, category_id, price_uzs, unit, stock, description, composition, tags, image_url, shelf, slot)
    VALUES (${p.name}, ${p.brand}, ${category.id}, ${p.priceUzs}, ${p.unit}, ${p.stock}, ${p.description}, ${p.composition},
            ${p.tags}, ${imageUrl}, ${place.shelf}, ${place.slot})
    RETURNING id
  `);
  const results = await db.transaction(queries);
  const [row] = results.at(-1);
  return toAdminProduct(await productById(row.id));
}

/**
 * Изменить товар: любые поля из createProduct (передавать только изменённые).
 * Смена раздела переставляет товар на полку нового раздела; заменённая загруженная картинка удаляется.
 */
export async function updateProduct(productId, input = {}) {
  const id = positiveId(productId, "id товара");
  const p = readProductInput(input, { partial: true });
  if (!Object.keys(p).length) throw new AdminError("Нечего менять");
  const current = await productById(id);
  if (p.name !== undefined && p.name.toLowerCase() !== current.name.toLowerCase()) await assertUniqueName(p.name, id);

  const db = getSql();
  const queries = [];
  let shelf = current.shelf;
  let slot = current.slot;
  if (p.categoryId !== undefined && p.categoryId !== current.category_id) {
    const category = await getCategory(p.categoryId);
    const place = await findPlace(category, id);
    if (place.shiftAfter !== null) queries.push(shiftQuery(db, category, place.shiftAfter));
    ({ shelf, slot } = place);
    // заглушка старого раздела меняется на заглушку нового
    if (p.imageUrl === undefined && current.image_url?.startsWith("/placeholders/")) p.imageUrl = `/placeholders/${category.slug}.svg`;
  }
  queries.push(db`
    UPDATE products SET
      name = coalesce(${p.name ?? null}::text, name),
      brand = coalesce(${p.brand ?? null}::text, brand),
      category_id = coalesce(${p.categoryId ?? null}::int, category_id),
      price_uzs = coalesce(${p.priceUzs ?? null}::int, price_uzs),
      unit = coalesce(${p.unit ?? null}::text, unit),
      stock = coalesce(${p.stock ?? null}::int, stock),
      description = coalesce(${p.description ?? null}::text, description),
      composition = coalesce(${p.composition ?? null}::text, composition),
      tags = coalesce(${p.tags ?? null}::text[], tags),
      image_url = coalesce(${p.imageUrl ?? null}::text, image_url),
      shelf = ${shelf}, slot = ${slot}
    WHERE id = ${id}
  `);
  await db.transaction(queries);
  if (p.imageUrl !== undefined && p.imageUrl !== current.image_url) await deleteImageIfUnused(current.image_url);
  return toAdminProduct(await productById(id));
}

/** Попадает ли изменение в RAG-индекс помощника (название, описание, состав…). */
export const touchesKnowledge = (input) =>
  ["name", "brand", "categoryId", "unit", "description", "composition", "tags"].some((k) => input?.[k] !== undefined);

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
