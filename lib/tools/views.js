// Компактные представления данных для ИИ (MCP-сервер и агенты получают одинаковые ответы).
// Только форматирование — данные берутся из функций catalog.js / cart.js / knowledge.js.

import { formatUzs } from "./pricing.js";

const APP_URL = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

// Короткая карточка для списков (без состава и описания).
export function productSummary(p) {
  return {
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: p.category.name,
    unit: p.unit,
    price_uzs: p.priceUzs,
    final_price_uzs: p.finalPriceUzs,
    price_text: `${formatUzs(p.finalPriceUzs)} / ${p.unit}`,
    discount: p.discount
      ? { percent: p.discount.percent, title: p.discount.title, ends_at: p.discount.endsAt }
      : null,
    stock: p.stock,
    tags: p.tags,
  };
}

// Полная карточка: + описание, состав, место в зале.
export function productDetails(p) {
  return {
    ...productSummary(p),
    description: p.description,
    composition: p.composition,
    in_stock: p.inStock,
    location: p.location,
  };
}

export function discountView(d) {
  return {
    product_id: d.productId,
    name: d.name,
    brand: d.brand,
    title: d.title,
    percent: d.percent,
    price_uzs: d.priceUzs,
    final_price_uzs: d.finalPriceUzs,
    unit: d.unit,
    stock: d.stock,
    ends_at: d.endsAt,
  };
}

export function cartView(cart, sessionId) {
  return {
    session_id: sessionId,
    checkout_url: `${APP_URL()}/cart/${encodeURIComponent(sessionId)}`,
    items: cart.items.map((i) => ({
      product_id: i.productId,
      name: i.name,
      unit: i.unit,
      quantity: i.quantity,
      unit_price_uzs: i.finalPriceUzs,
      discount_percent: i.discount?.percent ?? 0,
      line_total_uzs: i.lineTotalUzs,
      stock: i.stock,
      exceeds_stock: i.exceedsStock,
    })),
    item_count: cart.itemCount,
    subtotal_uzs: cart.subtotalUzs,
    discount_uzs: cart.discountUzs,
    total_uzs: cart.totalUzs,
    total_text: formatUzs(cart.totalUzs),
  };
}

export function knowledgeView(r) {
  return {
    title: r.title,
    source: r.source === "product" ? "product" : r.document,
    similarity: r.similarity,
    content: r.content,
    product: r.product
      ? {
          id: r.product.id,
          name: r.product.name,
          unit: r.product.unit,
          final_price_uzs: r.product.finalPriceUzs,
          price_text: `${formatUzs(r.product.finalPriceUzs)} / ${r.product.unit}`,
          discount_percent: r.product.discountPercent,
          stock: r.product.stock,
        }
      : null,
  };
}
