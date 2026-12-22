// ИИ-агент «аналитик владельца» на Gemini с function calling (общий цикл — ./gemini.js).
// Отвечает на вопросы о продажах, остатках и скидках по данным из базы (lib/tools/stats.js, admin.js, catalog.js)
// и по просьбе владельца меняет магазин: создаёт или выключает скидку, меняет остаток.
// Любое изменение — только с confirmed=true после явного «да» владельца; доступ — только из админки.

import { listProducts } from "../tools/catalog.js";
import { AdminError, createDiscount, disableDiscount, listDiscounts, listOrders, updateProduct } from "../tools/admin.js";
import {
  getSalesByCategory,
  getSalesByDay,
  getSalesSummary,
  getStockForecast,
  getTopProducts,
  tashkentPeriod,
} from "../tools/stats.js";
import { formatUzs } from "../tools/pricing.js";
import { productSummary } from "../tools/views.js";
import { AgentError, S, runAgent } from "./gemini.js";

export { AgentError };

const MAX_LISTED = 15;
const DAY_MS = 24 * 60 * 60 * 1000;

// ── Системный промпт ──────────────────────────────────────────────

function systemPrompt() {
  const today = new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Asia/Tashkent",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date());
  const iso = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);

  return `Ты — аналитик онлайн-супермаркета Bazaar3D в Ташкенте. С тобой говорит владелец магазина.
Сегодня ${today} (${iso}), время ташкентское.

Что ты делаешь:
- Отвечаешь на вопросы о продажах, выручке, среднем чеке, популярных товарах, категориях, заказах, остатках и скидках.
- Находишь проблемы и возможности: что заканчивается, что плохо продаётся, где помогла или не помогла скидка.
- Даёшь 2–3 конкретных совета с цифрами (что пополнить и сколько, на что сделать скидку и какую).
- По просьбе владельца создаёшь или выключаешь скидку и меняешь остаток товара.

Данные:
- Все цифры — ТОЛЬКО из ответов инструментов в этом разговоре. Не выдумывай и не округляй «на глаз».
  Если данных нет — так и скажи. Продажи считаются только по оплаченным заказам.
- Период: days — последние N дней включая сегодня (неделя = 7, месяц = 30); или date_from/date_to в формате ГГГГ-ММ-ДД
  («вчера» — date_from = date_to = вчерашняя дата). Сравнение с прошлым периодом даёт get_sales_summary (поле previous).
- Суммы в сумах, формат «12 500 сум». Изменения — в процентах с одним знаком после запятой.
- id товара бери из инструментов (search_products, get_top_products, get_stock_forecast), не угадывай.

Изменения в магазине (create_discount, disable_discount, set_stock):
1. Сначала опиши, что именно сделаешь (товар, процент и срок скидки или новый остаток), и спроси «Сделать?».
2. Вызывай инструмент с confirmed=true ТОЛЬКО если владелец явно подтвердил это в последнем сообщении («да», «делай»).
3. После выполнения коротко подтверди результат из ответа инструмента.
Скидка — от 1 до 90%, по умолчанию на 7 дней. Не предлагай скидку больше 30% без явной причины.

Стиль: по делу, коротко, как отчёт для занятого человека. Сначала главный вывод одной фразой, потом цифры.
Списки — простыми строками с «•», важное можно выделить **жирным**. Без таблиц и markdown-заголовков.
Отвечай на языке владельца (русский или узбекский).`;
}

// ── Описание инструментов для Gemini ──────────────────────────────

const PERIOD_PARAMS = {
  days: S("INTEGER", "Последние N дней включая сегодня (1–366). По умолчанию 7."),
  date_from: S("STRING", "Начало периода, ГГГГ-ММ-ДД (по Ташкенту). Вместо days."),
  date_to: S("STRING", "Конец периода включительно, ГГГГ-ММ-ДД. Вместо days."),
};

const TOOL_DECLARATIONS = [
  {
    name: "get_sales_summary",
    description:
      "Итоги за период: выручка, число оплаченных заказов, средний чек, проданные позиции, сумма скидок. " +
      "Плюс те же цифры за такой же предыдущий период (previous) и изменение в процентах.",
    parameters: { type: "OBJECT", properties: PERIOD_PARAMS },
  },
  {
    name: "get_sales_by_day",
    description: "Выручка и число заказов по дням за последние N дней (дни без продаж — с нулём). Для трендов и лучшего/худшего дня.",
    parameters: { type: "OBJECT", properties: { days: S("INTEGER", "Сколько последних дней, 1–90. По умолчанию 14.") } },
  },
  {
    name: "get_top_products",
    description: "Самые продаваемые товары за период по выручке: количество, выручка, число заказов.",
    parameters: {
      type: "OBJECT",
      properties: { ...PERIOD_PARAMS, limit: S("INTEGER", "Сколько товаров, 1–48. По умолчанию 10.") },
    },
  },
  {
    name: "get_sales_by_category",
    description: "Выручка и доля по категориям (отделам) за период.",
    parameters: { type: "OBJECT", properties: PERIOD_PARAMS },
  },
  {
    name: "get_stock_forecast",
    description:
      "Что скоро закончится: остаток, продажи за последние дни, продажи в день и на сколько дней хватит. " +
      "Только товары, которых мало или хватит меньше чем на cover_days дней.",
    parameters: {
      type: "OBJECT",
      properties: {
        days: S("INTEGER", "За сколько дней считать темп продаж, 1–90. По умолчанию 14."),
        cover_days: S("INTEGER", "Показывать товары, которых хватит меньше чем на столько дней. По умолчанию 7."),
      },
    },
  },
  {
    name: "search_products",
    description: "Найти товары каталога (id, цена, действующая скидка, остаток). Пустой query + category — вся категория.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: S("STRING", "Название или бренд на русском. Может быть пустым."),
        category: S("STRING", "Категория: produce, dairy, meat, grocery, drinks, sweets или русское название."),
      },
      required: ["query"],
    },
  },
  {
    name: "list_discounts",
    description: "Скидки: действующие, запланированные и недавно завершённые (id скидки, товар, процент, сроки).",
  },
  {
    name: "list_orders",
    description: "Последние заказы с составом: номер, статус (paid, pending, cancelled), сумма, время.",
    parameters: {
      type: "OBJECT",
      properties: {
        status: S("STRING", "Фильтр: paid, pending или cancelled."),
        limit: S("INTEGER", "Сколько заказов, 1–20. По умолчанию 10."),
      },
    },
  },
  {
    name: "create_discount",
    description: "Создать скидку на товар. Сначала опиши её владельцу; confirmed=true только после его явного «да».",
    parameters: {
      type: "OBJECT",
      properties: {
        product_id: S("INTEGER", "id товара"),
        percent: S("INTEGER", "Размер скидки, 1–90 %"),
        days: S("INTEGER", "Сколько дней действует, начиная с сегодня. По умолчанию 7."),
        title: S("STRING", "Название акции, например «Неделя молочки»."),
        confirmed: S("BOOLEAN", "true — владелец явно подтвердил в последнем сообщении"),
      },
      required: ["product_id", "percent", "confirmed"],
    },
  },
  {
    name: "disable_discount",
    description: "Выключить скидку сейчас. Сначала спроси владельца; confirmed=true только после явного «да».",
    parameters: {
      type: "OBJECT",
      properties: {
        discount_id: S("INTEGER", "id скидки из list_discounts"),
        confirmed: S("BOOLEAN", "true — владелец явно подтвердил в последнем сообщении"),
      },
      required: ["discount_id", "confirmed"],
    },
  },
  {
    name: "set_stock",
    description: "Установить остаток товара на складе (например, после поставки). Сначала спроси; confirmed=true только после «да».",
    parameters: {
      type: "OBJECT",
      properties: {
        product_id: S("INTEGER", "id товара"),
        stock: S("INTEGER", "Новый остаток (шт, кг или л), 0–100000"),
        confirmed: S("BOOLEAN", "true — владелец явно подтвердил в последнем сообщении"),
      },
      required: ["product_id", "stock", "confirmed"],
    },
  },
];

// ── Выполнение инструментов ───────────────────────────────────────

const change = (now, before) => (before ? Math.round(((now - before) / before) * 1000) / 10 : null);

function summaryView(s) {
  return {
    revenue_uzs: s.revenueUzs,
    revenue_text: formatUzs(s.revenueUzs),
    orders: s.orders,
    avg_check_uzs: s.avgCheckUzs,
    items_sold: s.itemsSold,
    discount_uzs: s.discountUzs,
  };
}

const periodOf = (args) => tashkentPeriod({ days: args.days, dateFrom: args.date_from, dateTo: args.date_to });

const needsConfirmation = (what) => ({
  result: { error: "NEEDS_CONFIRMATION", message: `Сначала опишите владельцу ${what} и дождитесь его явного «да».` },
  action: { needsConfirmation: true },
});

const HANDLERS = {
  async get_sales_summary(args) {
    const p = periodOf(args);
    const [now, before] = await Promise.all([getSalesSummary(p.from, p.to), getSalesSummary(p.previousFrom, p.from)]);
    return {
      result: {
        period: p.label,
        ...summaryView(now),
        previous: summaryView(before),
        change_percent: {
          revenue: change(now.revenueUzs, before.revenueUzs),
          orders: change(now.orders, before.orders),
          avg_check: change(now.avgCheckUzs, before.avgCheckUzs),
        },
      },
      action: {},
    };
  },

  async get_sales_by_day({ days = 14 }) {
    const rows = await getSalesByDay(Math.min(Math.max(Number(days) || 14, 1), 90));
    return { result: { days: rows.map((r) => ({ date: r.date, revenue_uzs: r.revenueUzs, orders: r.orders })) }, action: {} };
  },

  async get_top_products(args) {
    const p = periodOf(args);
    const rows = await getTopProducts(Math.min(Math.max(Number(args.limit) || 10, 1), 48), p.from, p.to);
    return {
      result: {
        period: p.label,
        products: rows.map((r) => ({
          product_id: r.productId,
          name: r.name,
          category: r.category,
          quantity: r.quantity,
          unit: r.unit,
          revenue_uzs: r.revenueUzs,
          orders: r.orders,
        })),
      },
      action: {},
    };
  },

  async get_sales_by_category(args) {
    const p = periodOf(args);
    const rows = await getSalesByCategory(p.from, p.to);
    return {
      result: { period: p.label, categories: rows.map((r) => ({ name: r.name, revenue_uzs: r.revenueUzs, orders: r.orders, share_percent: r.share })) },
      action: {},
    };
  },

  async get_stock_forecast({ days = 14, cover_days = 7 }) {
    const rows = await getStockForecast({ days, coverDays: Number(cover_days) || 7 });
    return {
      result: {
        count: rows.length,
        products: rows.slice(0, MAX_LISTED).map((r) => ({
          product_id: r.productId,
          name: r.name,
          unit: r.unit,
          stock: r.stock,
          sold_in_period: r.soldQty,
          per_day: r.perDay,
          days_left: r.daysLeft,
        })),
      },
      action: {},
    };
  },

  async search_products({ query = "", category }) {
    const rows = await listProducts({ search: query, category: category || undefined });
    return { result: { count: rows.length, products: rows.slice(0, MAX_LISTED).map(productSummary) }, action: {} };
  },

  async list_discounts() {
    const rows = await listDiscounts();
    const shown = rows.filter((d) => d.status !== "ended").concat(rows.filter((d) => d.status === "ended").slice(0, 5));
    return {
      result: {
        discounts: shown.map((d) => ({
          discount_id: d.id,
          product_id: d.productId,
          product: d.productName,
          percent: d.percent,
          title: d.title,
          status: d.status,
          starts_at: d.startsAt,
          ends_at: d.endsAt,
        })),
      },
      action: {},
    };
  },

  async list_orders({ status, limit = 10 }) {
    const { total, orders } = await listOrders({ status, limit: Math.min(Math.max(Number(limit) || 10, 1), 20) });
    return {
      result: {
        total,
        orders: orders.map((o) => ({
          id: o.id,
          status: o.status,
          total_uzs: o.totalUzs,
          created_at: o.createdAt,
          paid_at: o.paidAt,
          items: o.items.map((i) => `${i.name} × ${i.quantity} ${i.unit}`),
        })),
      },
      action: {},
    };
  },

  async create_discount({ product_id, percent, days = 7, title, confirmed }) {
    if (confirmed !== true) return needsConfirmation("скидку (товар, процент, срок)");
    const n = Math.min(Math.max(Number(days) || 7, 1), 90);
    const d = await createDiscount({
      productId: product_id,
      percent,
      title: title ?? "",
      endsAt: new Date(Date.now() + n * DAY_MS).toISOString(),
    });
    return {
      result: { ok: true, discount_id: d.id, product: d.productName, percent: d.percent, ends_at: d.endsAt },
      action: { changed: true, text: `Скидка ${d.percent}% на «${d.productName}» до ${d.endsAt.slice(0, 10)}` },
    };
  },

  async disable_discount({ discount_id, confirmed }) {
    if (confirmed !== true) return needsConfirmation("какую скидку выключить");
    const d = await disableDiscount(discount_id);
    return {
      result: { ok: true, discount_id: d.id, product: d.productName, status: d.status },
      action: { changed: true, text: `Скидка на «${d.productName}» выключена` },
    };
  },

  async set_stock({ product_id, stock, confirmed }) {
    if (confirmed !== true) return needsConfirmation("новый остаток товара");
    const p = await updateProduct(product_id, { stock });
    return {
      result: { ok: true, product_id: p.id, name: p.name, stock: p.stock, unit: p.unit },
      action: { changed: true, text: `Остаток «${p.name}»: ${p.stock} ${p.unit}` },
    };
  },
};

/**
 * Один ход разговора с аналитиком. Вызывать только для вошедшего в админку.
 * @param {object} input { message, history?: [{ role: 'user'|'assistant', text }] } — до 10 последних сообщений
 * @returns {Promise<{text: string, actions: object[], changed: boolean, model: string, steps: number}>}
 */
export async function runAnalystAgent({ message, history = [] }) {
  const result = await runAgent(
    {
      name: "analyst",
      systemPrompt,
      tools: TOOL_DECLARATIONS,
      handlers: HANDLERS,
      maxSteps: 8,
      // Ошибки ввода (неверная дата, нет товара, неверный процент) модель объяснит владельцу.
      isUserError: (error) => error instanceof AdminError || /Некорректная дата|Начало периода/.test(error.message),
    },
    { message, history }
  );
  return { ...result, changed: result.actions.some((a) => a.changed && a.ok) };
}
