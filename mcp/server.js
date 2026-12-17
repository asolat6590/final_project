#!/usr/bin/env node
// MCP-сервер магазина Bazaar3D (транспорт stdio). Запуск: npm run mcp
// Вся логика — в lib/tools/; здесь только описание инструментов и вызов функций.
// ВАЖНО: stdout занят протоколом MCP — ничего не печатать через console.log, только console.error.

import "./env.js"; // первым: загружает .env.local до остальных модулей
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { listProducts, getProduct, getActiveDiscounts, locateProduct } from "../lib/tools/catalog.js";
import { addToCart, getCart, removeFromCart, CartError } from "../lib/tools/cart.js";
import { searchKnowledge } from "../lib/tools/knowledge.js";
import { createOrder, OrderError } from "../lib/tools/orders.js";
import { StripeError } from "../lib/stripe.js";
import { productSummary, productDetails, discountView, cartView, knowledgeView } from "../lib/tools/views.js";

const DEFAULT_SESSION = "mcp-demo";

const sessionIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{8,100}$/, "8-100 characters: letters, digits, '-' or '_'")
  .optional()
  .describe(`Shopper session id that owns the cart. Defaults to "${DEFAULT_SESSION}".`);

// ── Ответы ────────────────────────────────────────────────────────

const json = (data) => ({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }] });

const fail = (message) => ({ isError: true, content: [{ type: "text", text: message }] });

// Обёртка: ошибки покупателя (нет на складе и т.п.) возвращаем модели текстом, остальные — логируем.
function tool(handler) {
  return async (args) => {
    try {
      return await handler(args);
    } catch (error) {
      if (error instanceof CartError || error instanceof OrderError) return fail(`${error.code}: ${error.message}`);
      if (error instanceof StripeError) return fail(`STRIPE_${error.code}: ${error.message}`);
      console.error("[bazaar3d-mcp]", error);
      return fail(`Internal error: ${error.message}`);
    }
  };
}

// ── Сервер и инструменты ──────────────────────────────────────────

const server = new McpServer({ name: "bazaar3d", version: "0.1.0" });

server.registerTool(
  "search_products",
  {
    title: "Search products",
    description:
      "Search the Bazaar3D supermarket catalog (Tashkent, prices in Uzbek sum, UZS). " +
      "Matches the query against product name, brand, description and category. " +
      "Returns current price, discounted price and stock straight from the database — never guess prices. " +
      "Use an empty query with a category or tag to list everything in it.",
    inputSchema: {
      query: z.string().describe('Search text in Russian, e.g. "молоко", "рис". May be empty.'),
      category: z
        .string()
        .optional()
        .describe('Category slug (produce, dairy, meat, grocery, drinks, sweets) or Russian name, e.g. "Молочные продукты".'),
      tag: z
        .string()
        .optional()
        .describe('Dietary/feature tag in Russian: "веган", "вегетарианское", "без глютена", "без сахара", "детское", "халяль", "местное".'),
    },
    annotations: { readOnlyHint: true },
  },
  tool(async ({ query, category, tag }) => {
    const products = await listProducts({ search: query, category, tag });
    return json({ count: products.length, products: products.map(productSummary) });
  })
);

server.registerTool(
  "get_product",
  {
    title: "Get product",
    description:
      "Get the full card of one product by id: description, composition (ingredients), tags, price, " +
      "active discount, stock left and its location in the store (aisle, shelf, slot).",
    inputSchema: {
      product_id: z.number().int().positive().describe("Product id from search_products."),
    },
    annotations: { readOnlyHint: true },
  },
  tool(async ({ product_id }) => {
    const p = await getProduct(product_id);
    if (!p) return fail(`NOT_FOUND: product ${product_id} does not exist`);
    return json(productDetails(p));
  })
);

server.registerTool(
  "locate_product",
  {
    title: "Locate product",
    description:
      "Where a product stands in the 3D store hall: aisle (1-4), shelf (1 bottom - 3 top) and slot on the shelf, " +
      "plus a human-readable hint in Russian. Use it to guide the shopper to the shelf.",
    inputSchema: {
      product_id: z.number().int().positive().describe("Product id from search_products."),
    },
    annotations: { readOnlyHint: true },
  },
  tool(async ({ product_id }) => {
    const location = await locateProduct(product_id);
    return location ? json(location) : fail(`NOT_FOUND: product ${product_id} does not exist`);
  })
);

server.registerTool(
  "get_discounts",
  {
    title: "Get active discounts",
    description: "List all discounts active right now, biggest first, with old and new prices in UZS.",
    inputSchema: {},
    annotations: { readOnlyHint: true },
  },
  tool(async () => {
    const discounts = await getActiveDiscounts();
    return json({
      count: discounts.length,
      discounts: discounts.map(discountView),
    });
  })
);

server.registerTool(
  "add_to_cart",
  {
    title: "Add to cart",
    description:
      "Add a product to the shopper's cart (the quantity is added to what is already there). " +
      "Fails if the total would exceed stock. Items sold by weight (unit 'кг') accept steps of 0.1, " +
      "others need whole numbers. Returns the updated cart and a checkout_url the shopper can open to pay.",
    inputSchema: {
      session_id: sessionIdSchema,
      product_id: z.number().int().positive().describe("Product id from search_products."),
      qty: z.number().positive().default(1).describe("Quantity in the product's unit (шт, кг or л). Default 1."),
    },
  },
  tool(async ({ session_id = DEFAULT_SESSION, product_id, qty }) =>
    json(cartView(await addToCart(session_id, product_id, qty), session_id))
  )
);

server.registerTool(
  "get_cart",
  {
    title: "Get cart",
    description:
      "Show the shopper's cart: items, quantities, discounts, subtotal and total in UZS, " +
      "plus a checkout_url to open the cart in the browser and pay.",
    inputSchema: { session_id: sessionIdSchema },
    annotations: { readOnlyHint: true },
  },
  tool(async ({ session_id = DEFAULT_SESSION }) => json(cartView(await getCart(session_id), session_id)))
);

server.registerTool(
  "remove_from_cart",
  {
    title: "Remove from cart",
    description: "Remove a product from the shopper's cart completely. Returns the updated cart.",
    inputSchema: {
      session_id: sessionIdSchema,
      product_id: z.number().int().positive().describe("Product id to remove."),
    },
    annotations: { destructiveHint: true, idempotentHint: true },
  },
  tool(async ({ session_id = DEFAULT_SESSION, product_id }) =>
    json(cartView(await removeFromCart(session_id, product_id), session_id))
  )
);

server.registerTool(
  "create_checkout",
  {
    title: "Create checkout (Stripe payment link)",
    description:
      "Place an order from the shopper's cart and return a Stripe Checkout payment link (test mode, currency UZS). " +
      "The total is recalculated on the server from database prices and stock is checked; the order is saved as pending " +
      "and becomes paid only after Stripe confirms the payment. Give the returned checkout_url to the shopper. " +
      "Each call creates a new order and a new link that expires in about an hour. " +
      "Test card: 4242 4242 4242 4242, any future date, any CVC.",
    inputSchema: { session_id: sessionIdSchema },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  tool(async ({ session_id = DEFAULT_SESSION }) => {
    const order = await createOrder(session_id);
    return json({
      order_id: order.orderId,
      status: "pending",
      total_uzs: order.totalUzs,
      checkout_url: order.checkoutUrl,
      expires_at: order.expiresAt,
    });
  })
);

server.registerTool(
  "search_knowledge",
  {
    title: "Search store knowledge",
    description:
      "Semantic search (RAG) over the store knowledge base: product descriptions and ingredients, " +
      "delivery in Tashkent, returns and refunds, store hours and payment methods, and recipes made from " +
      "store products (plov, achichuk salad, syrniki, shurpa, manti and more). Works best with questions in Russian. " +
      "Product hits include the live price and stock from the database. Use it to answer customer questions " +
      "instead of guessing, and quote store policies exactly as returned.",
    inputSchema: {
      query: z
        .string()
        .min(1)
        .describe('Question in natural language, e.g. "сколько стоит доставка" or "что нужно для плова".'),
      top_k: z.number().int().min(1).max(10).default(4).describe("How many chunks to return (1-10). Default 4."),
    },
    annotations: { readOnlyHint: true },
  },
  tool(async ({ query, top_k }) => {
    const results = await searchKnowledge(query, top_k);
    return json({
      count: results.length,
      results: results.map(knowledgeView),
    });
  })
);

await server.connect(new StdioServerTransport());
console.error("[bazaar3d-mcp] сервер запущен (stdio)");
