// Каталог: поиск товаров, карточка товара, активные скидки.
// Общие функции для API, ИИ-агентов и MCP-сервера. Импорты относительные,
// чтобы файл работал и в Next.js, и в обычном Node (MCP-сервер, скрипты).

import { sql } from "../db.js";
import { applyDiscount } from "./pricing.js";

// Общая часть запроса: товар + категория + лучшая действующая скидка (если есть).
// Фильтры передаются параметрами; null означает «не фильтровать».
async function queryProducts({ id = null, ids = null, categoryId = null, categoryText = null, search = null, tag = null }) {
  const pattern = search ? `%${search.replace(/[\\%_]/g, "\\$&")}%` : null;

  return sql`
    SELECT p.id, p.name, p.brand, p.price_uzs, p.unit, p.stock, p.description, p.composition,
           p.tags, p.image_url, p.shelf, p.slot,
           c.id AS category_id, c.slug AS category_slug, c.name AS category_name,
           c.aisle, c.color AS category_color,
           d.percent AS discount_percent, d.title AS discount_title, d.ends_at AS discount_ends_at
    FROM products p
    JOIN categories c ON c.id = p.category_id
    LEFT JOIN LATERAL (
      SELECT percent, title, ends_at FROM discounts
      WHERE product_id = p.id AND now() >= starts_at AND now() < ends_at
      ORDER BY percent DESC LIMIT 1
    ) d ON true
    WHERE (${id}::int IS NULL OR p.id = ${id})
      AND (${ids}::int[] IS NULL OR p.id = ANY (${ids}::int[]))
      AND (${categoryId}::int IS NULL OR c.id = ${categoryId})
      AND (${categoryText}::text IS NULL OR c.slug = lower(${categoryText}) OR lower(c.name) = lower(${categoryText}))
      AND (${pattern}::text IS NULL
           OR p.name ILIKE ${pattern} OR p.brand ILIKE ${pattern}
           OR p.description ILIKE ${pattern} OR c.name ILIKE ${pattern})
      AND (${tag}::text IS NULL OR lower(${tag}) = ANY (p.tags))
    ORDER BY c.aisle, c.id, p.slot, p.shelf
  `;
}

function toProduct(row) {
  const percent = row.discount_percent ?? 0;
  return {
    id: row.id,
    name: row.name,
    brand: row.brand,
    category: {
      id: row.category_id,
      slug: row.category_slug,
      name: row.category_name,
      color: row.category_color,
    },
    priceUzs: row.price_uzs,
    finalPriceUzs: applyDiscount(row.price_uzs, percent),
    discount: percent
      ? { percent, title: row.discount_title, endsAt: row.discount_ends_at }
      : null,
    unit: row.unit,
    stock: row.stock,
    inStock: row.stock > 0,
    description: row.description,
    composition: row.composition,
    tags: row.tags,
    imageUrl: row.image_url,
    location: { aisle: row.aisle, shelf: row.shelf, slot: row.slot },
  };
}

/**
 * Список товаров с фильтрами (все необязательные, их можно сочетать).
 * @param {object} [filters]
 * @param {number|string} [filters.category] id, slug ("dairy") или название ("Молочные продукты")
 * @param {string} [filters.search] подстрока в названии, бренде, описании или категории
 * @param {string} [filters.tag] тег, например "веган", "без глютена", "детское"
 */
export async function listProducts({ category, search, tag } = {}) {
  const isId = category != null && /^\d+$/.test(String(category));
  const rows = await queryProducts({
    categoryId: isId ? Number(category) : null,
    categoryText: !isId && category ? String(category).trim() : null,
    search: search?.trim() || null,
    tag: tag?.trim() || null,
  });
  return rows.map(toProduct);
}

/** Один товар по id или null, если такого нет. */
export async function getProduct(id) {
  const productId = Number(id);
  if (!Number.isInteger(productId) || productId <= 0) return null;
  const [row] = await queryProducts({ id: productId });
  return row ? toProduct(row) : null;
}

/** Несколько товаров по списку id (в том же формате, что listProducts). */
export async function getProductsByIds(ids) {
  const clean = [...new Set(ids.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  if (clean.length === 0) return [];
  const rows = await queryProducts({ ids: clean });
  return rows.map(toProduct);
}

/** Все категории в порядке рядов зала, с количеством товаров. */
export async function listCategories() {
  const rows = await sql`
    SELECT c.id, c.slug, c.name, c.aisle, c.color, count(p.id)::int AS product_count
    FROM categories c
    LEFT JOIN products p ON p.category_id = c.id
    GROUP BY c.id
    ORDER BY c.aisle, c.id
  `;
  return rows.map((r) => ({
    id: r.id, slug: r.slug, name: r.name, aisle: r.aisle, color: r.color, productCount: r.product_count,
  }));
}

/** Товары с действующей сейчас скидкой, сначала самые большие скидки. */
export async function getActiveDiscounts() {
  const rows = await sql`
    SELECT d.id, d.product_id, d.percent, d.title, d.starts_at, d.ends_at,
           p.name, p.brand, p.price_uzs, p.unit, p.stock, p.image_url
    FROM discounts d
    JOIN products p ON p.id = d.product_id
    WHERE now() >= d.starts_at AND now() < d.ends_at
    ORDER BY d.percent DESC, p.name
  `;
  return rows.map((r) => ({
    id: r.id,
    productId: r.product_id,
    name: r.name,
    brand: r.brand,
    title: r.title,
    percent: r.percent,
    priceUzs: r.price_uzs,
    finalPriceUzs: applyDiscount(r.price_uzs, r.percent),
    unit: r.unit,
    stock: r.stock,
    imageUrl: r.image_url,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
  }));
}

const SHELF_NAMES = { 1: "нижняя", 2: "средняя", 3: "верхняя" };

/**
 * Где товар стоит в зале: ряд, полка, место. Нужно 3D-залу, чтобы вести покупателя к полке.
 * Возвращает null, если товара нет.
 */
export async function locateProduct(id) {
  const p = await getProduct(id);
  if (!p) return null;
  const { aisle, shelf, slot } = p.location;
  return {
    product_id: p.id,
    name: p.name,
    category: p.category.name,
    aisle,
    shelf,
    slot,
    in_stock: p.inStock,
    hint: `Ряд ${aisle} (${p.category.name}), ${SHELF_NAMES[shelf] ?? shelf} полка, место ${slot}`,
  };
}
