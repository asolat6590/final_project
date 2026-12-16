// ИИ-агент «помощник покупателя» на Gemini с function calling.
// Цикл агента перенесён из rag-assistant.js (проект english tutor): generateContent →
// если модель просит инструменты — выполняем их и возвращаем functionResponse → повторяем.
// Отличия: до 6 шагов с инструментами, затем финальный ответ без инструментов; запасная модель
// используется только до первого вызова инструмента (чтобы не выполнить add_to_cart дважды).
// Инструменты — функции из lib/tools/; корзина всегда та, что у покупателя в cookie (sessionId с сервера).

import { listProducts, getProduct, getActiveDiscounts, locateProduct } from "../tools/catalog.js";
import { addToCart, getCart, removeFromCart, CartError } from "../tools/cart.js";
import { searchKnowledge } from "../tools/knowledge.js";
import { productSummary, productDetails, discountView, cartView, knowledgeView } from "../tools/views.js";

const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const MAX_TOOL_STEPS = 6;
const MAX_HISTORY = 10;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_LISTED_PRODUCTS = 12;
const FALLBACK_MODELS = ["gemini-3.1-flash-lite"];
const CALL_TIMEOUT_MS = 25_000; // один вызов модели
const TURN_TIMEOUT_MS = 55_000; // весь ход агента (маршрут ограничен 60 с)

// Ошибка, текст которой можно показать покупателю; status — HTTP-код для маршрута.
export class AgentError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// ── Системный промпт ──────────────────────────────────────────────

const SYSTEM_PROMPT = `Ты — консультант онлайн-супермаркета Bazaar3D в Ташкенте. Помогаешь покупателю найти продукты,
подобрать их под блюдо и бюджет, разобраться с доставкой, оплатой и возвратом, и собрать корзину.

Язык:
- Отвечай на языке покупателя: по-русски или по-узбекски (латиницей или кириллицей — как пишет покупатель).
- Каталог и база знаний на русском: в запросах к инструментам пиши названия продуктов по-русски
  (например, «guruch» → «рис», «sut» → «молоко», «go'sht» → «мясо»).

Цены и наличие:
- Цены, скидки и остатки называй ТОЛЬКО из ответов инструментов в этом разговоре. Никогда не придумывай
  и не округляй цены «на глаз». Если товара нет в каталоге — так и скажи и предложи похожий из найденных.
- Цены в сумах, пиши так: «12 500 сум». Для весовых товаров указывай цену за кг.
- Правила доставки, возврата, оплаты и рецепты бери из search_knowledge, не выдумывай их.

Блюдо и бюджет (например, «собери продукты на плов на 6 человек до 300 000 сум»):
1. Найди рецепт через search_knowledge.
2. Найди каждый нужный товар через search_products и выбери подходящий (учитывай остаток и скидки).
3. Посчитай количество и сумму по ценам из инструментов (цена × количество) и проверь, что укладываешься в бюджет.
   Если не укладываешься — замени на более дешёвые варианты или уменьши количество; бюджет не превышай.
4. Только после этого клади товары в корзину через add_to_cart.
5. В ответе покажи список: товар — количество — сумма, и итог по корзине из ответа инструмента.
Продуктов, которых нет в каталоге (специи, яйца и т.п.), не выдумывай — скажи, что их нужно купить отдельно.

Корзина:
- Добавляй в корзину, только когда покупатель об этом просит или просит собрать продукты под блюдо.
- Весовые товары (кг) можно класть с шагом 0,1 кг, штучные и литровые — только целыми.
- Перед удалением товара из корзины ОБЯЗАТЕЛЬНО переспроси покупателя («Убрать X из корзины?»).
  Вызывай remove_from_cart с confirmed=true только если покупатель явно подтвердил это в последнем сообщении.

Где товар в зале:
- Если спрашивают, где стоит товар, вызови locate_product и назови ряд, полку и место.

Стиль: дружелюбно и коротко, без длинных вступлений. Списки — простыми строками с «•».
Не используй таблицы и markdown-заголовки.`;

// ── Описание инструментов для Gemini ──────────────────────────────

const S = (type, description, extra = {}) => ({ type, description, ...extra });

const TOOL_DECLARATIONS = [
  {
    name: "search_products",
    description:
      "Поиск товаров в каталоге: название, бренд, описание, категория. Возвращает цену, цену со скидкой и остаток из базы. " +
      "Пустой query + category/tag — весь список категории или тега.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: S("STRING", "Текст поиска на русском, например «рис», «молоко». Может быть пустым."),
        category: S("STRING", "Категория: produce, dairy, meat, grocery, drinks, sweets или русское название."),
        tag: S("STRING", "Тег: веган, вегетарианское, без глютена, без сахара, детское, халяль, местное."),
      },
      required: ["query"],
    },
  },
  {
    name: "get_product",
    description: "Полная карточка товара: описание, состав, теги, цена, скидка, остаток, место в зале.",
    parameters: {
      type: "OBJECT",
      properties: { product_id: S("INTEGER", "id товара из search_products") },
      required: ["product_id"],
    },
  },
  {
    name: "locate_product",
    description: "Где товар стоит в зале: ряд (1–4), полка (1 нижняя – 3 верхняя), место на полке.",
    parameters: {
      type: "OBJECT",
      properties: { product_id: S("INTEGER", "id товара") },
      required: ["product_id"],
    },
  },
  {
    name: "get_discounts",
    description: "Все действующие сейчас скидки: товар, процент, старая и новая цена.",
  },
  {
    name: "search_knowledge",
    description:
      "Поиск по базе знаний магазина: доставка по Ташкенту, возврат, часы работы, оплата, рецепты блюд " +
      "из продуктов магазина (плов, ачичук, сырники, шурпа, манты и др.), описания и составы товаров.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: S("STRING", "Вопрос на русском, например «рецепт плова» или «сколько стоит доставка»."),
        top_k: S("INTEGER", "Сколько фрагментов вернуть, 1–10 (по умолчанию 4)."),
      },
      required: ["query"],
    },
  },
  {
    name: "add_to_cart",
    description:
      "Положить товар в корзину покупателя (количество прибавляется к уже лежащему). " +
      "Ошибка, если не хватает на складе. Возвращает обновлённую корзину с итогом.",
    parameters: {
      type: "OBJECT",
      properties: {
        product_id: S("INTEGER", "id товара"),
        qty: S("NUMBER", "Количество в единицах товара (шт, кг, л). Кг — шаг 0,1; шт и л — целые."),
      },
      required: ["product_id", "qty"],
    },
  },
  {
    name: "get_cart",
    description: "Текущая корзина покупателя: товары, количество, скидки, итог.",
  },
  {
    name: "remove_from_cart",
    description:
      "Убрать товар из корзины целиком. Сначала спроси покупателя; confirmed=true только после явного «да».",
    parameters: {
      type: "OBJECT",
      properties: {
        product_id: S("INTEGER", "id товара в корзине"),
        confirmed: S("BOOLEAN", "true — покупатель явно подтвердил удаление в последнем сообщении"),
      },
      required: ["product_id", "confirmed"],
    },
  },
];

// ── Выполнение инструментов ───────────────────────────────────────

// Каждый обработчик возвращает { result } для модели и { action } для фронтенда.
const HANDLERS = {
  async search_products({ query = "", category, tag }) {
    const products = await listProducts({ search: query, category: category || undefined, tag: tag || undefined });
    const shown = products.slice(0, MAX_LISTED_PRODUCTS);
    return {
      result: {
        count: products.length,
        products: shown.map(productSummary),
        ...(products.length > shown.length ? { note: `Показаны первые ${shown.length}, уточните запрос` } : {}),
      },
      action: { productIds: shown.map((p) => p.id) },
    };
  },

  async get_product({ product_id }) {
    const p = await getProduct(product_id);
    if (!p) throw new CartError(`Товар ${product_id} не найден`, "NOT_FOUND");
    return { result: productDetails(p), action: { productIds: [p.id], product: { id: p.id, name: p.name } } };
  },

  async locate_product({ product_id }) {
    const location = await locateProduct(product_id);
    if (!location) throw new CartError(`Товар ${product_id} не найден`, "NOT_FOUND");
    return {
      result: location,
      action: { productIds: [location.product_id], product: { id: location.product_id, name: location.name }, location },
    };
  },

  async get_discounts() {
    const discounts = await getActiveDiscounts();
    return {
      result: { count: discounts.length, discounts: discounts.map(discountView) },
      action: { productIds: discounts.map((d) => d.productId) },
    };
  },

  async search_knowledge({ query, top_k = 4 }) {
    const results = await searchKnowledge(query, top_k);
    return {
      result: { count: results.length, results: results.map(knowledgeView) },
      action: { productIds: results.filter((r) => r.product).map((r) => r.product.id) },
    };
  },

  async add_to_cart({ product_id, qty }, { sessionId }) {
    const cart = await addToCart(sessionId, product_id, qty);
    const item = cart.items.find((i) => i.productId === Number(product_id));
    return {
      result: cartView(cart, sessionId),
      action: {
        cartChanged: true,
        productIds: [Number(product_id)],
        product: item ? { id: item.productId, name: item.name } : { id: Number(product_id) },
        quantity: Number(qty),
        unit: item?.unit,
      },
    };
  },

  async get_cart(_args, { sessionId }) {
    const cart = await getCart(sessionId);
    return { result: cartView(cart, sessionId), action: { productIds: cart.items.map((i) => i.productId) } };
  },

  async remove_from_cart({ product_id, confirmed }, { sessionId }) {
    if (confirmed !== true) {
      return {
        result: {
          error: "NEEDS_CONFIRMATION",
          message: "Сначала спросите покупателя, точно ли убрать этот товар из корзины.",
        },
        action: { needsConfirmation: true },
      };
    }
    const product = await getProduct(product_id);
    const cart = await removeFromCart(sessionId, product_id);
    return {
      result: cartView(cart, sessionId),
      action: { cartChanged: true, product: product ? { id: product.id, name: product.name } : { id: Number(product_id) } },
    };
  },
};

async function executeTool(name, args, context) {
  const handler = HANDLERS[name];
  const base = { tool: name, args };
  if (!handler) return { response: { error: `Unknown tool ${name}` }, action: { ...base, ok: false, error: "unknown tool" } };

  try {
    const { result, action } = await handler(args ?? {}, context);
    const ok = !result?.error;
    return { response: result, action: { ...base, ok, ...action } };
  } catch (error) {
    // Ошибки покупателя (нет на складе и т.п.) отдаём модели — она объяснит их покупателю.
    const message = error instanceof CartError ? error.message : "Внутренняя ошибка инструмента";
    if (!(error instanceof CartError)) console.error(`[shopper] ${name} failed:`, error);
    return { response: { error: error.code ?? "ERROR", message }, action: { ...base, ok: false, error: message } };
  }
}

// ── Вызов Gemini ──────────────────────────────────────────────────

async function callModel(model, body, deadline) {
  const timeLeft = deadline - Date.now();
  if (timeLeft < 2000) throw new AgentError("Помощник думал слишком долго, попробуйте упростить вопрос", 504);
  let response;
  try {
    response = await fetch(`${API_BASE}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify(body),
      // Иногда API «зависает» без ответа — не ждём дольше 25 с на один вызов.
      signal: AbortSignal.timeout(Math.min(CALL_TIMEOUT_MS, timeLeft)),
    });
  } catch (error) {
    if (error.name !== "TimeoutError" && error.name !== "AbortError") throw error;
    const timeout = new Error(`Gemini timeout (${model})`);
    timeout.status = 504;
    throw timeout;
  }
  if (response.ok) return response.json();
  const text = await response.text();
  const error = new Error(`Gemini HTTP ${response.status} (${model}): ${text.slice(0, 300)}`);
  error.status = response.status;
  throw error;
}

const isRetryable = (error) => error.status === 429 || error.status >= 500;

// Пока инструменты не вызывались, при перегрузке можно перейти на запасную модель.
// После первого вызова инструмента — только повторы той же модели (сохраняем thoughtSignature и не дублируем действия).
async function generate(state, body) {
  const candidates = state.locked ? [state.model] : [state.model, ...FALLBACK_MODELS.filter((m) => m !== state.model)];
  let lastError;
  for (const model of candidates) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const data = await callModel(model, body, state.deadline);
        state.model = model;
        return data;
      } catch (error) {
        lastError = error;
        if (!isRetryable(error) || Date.now() > state.deadline - 3000) throw error;
        await new Promise((r) => setTimeout(r, 700 * 2 ** attempt));
      }
    }
  }
  throw lastError;
}

function cleanHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .filter((m) => m && typeof m.text === "string" && m.text.trim() && (m.role === "user" || m.role === "assistant"))
    .slice(-MAX_HISTORY)
    .map((m) => ({
      role: m.role === "user" ? "user" : "model",
      parts: [{ text: m.text.slice(0, MAX_MESSAGE_LENGTH) }],
    }));
}

const textOf = (content) =>
  (content?.parts ?? [])
    .filter((p) => typeof p.text === "string" && !p.thought)
    .map((p) => p.text)
    .join("")
    .trim();

/**
 * Один ход разговора с помощником покупателя.
 * @param {object} input
 * @param {string} input.message сообщение покупателя
 * @param {Array<{role: 'user'|'assistant', text: string}>} [input.history] последние сообщения (до 10)
 * @param {string} input.sessionId id сессии покупателя (корзина)
 * @returns {Promise<{text: string, actions: object[], cartChanged: boolean, model: string, steps: number}>}
 */
export async function runShopperAgent({ message, history = [], sessionId }) {
  if (!process.env.GEMINI_API_KEY) throw new AgentError("Помощник не настроен: нет GEMINI_API_KEY", 503);
  const userText = String(message ?? "").trim().slice(0, MAX_MESSAGE_LENGTH);
  if (!userText) throw new AgentError("Пустое сообщение");

  const contents = [...cleanHistory(history), { role: "user", parts: [{ text: userText }] }];
  const state = {
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    locked: false,
    deadline: Date.now() + TURN_TIMEOUT_MS,
  };
  const context = { sessionId };
  const actions = [];
  const base = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    generationConfig: { temperature: 0.3, maxOutputTokens: 2048 },
  };

  for (let step = 0; step <= MAX_TOOL_STEPS; step++) {
    // Шаги 0..5 — с инструментами; если модель всё ещё их просит, последний шаг — только текст.
    const toolsAllowed = step < MAX_TOOL_STEPS;
    const data = await generate(state, {
      ...base,
      contents,
      tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
      toolConfig: { functionCallingConfig: { mode: toolsAllowed ? "AUTO" : "NONE" } },
    });

    const content = data?.candidates?.[0]?.content;
    const calls = (content?.parts ?? []).filter((p) => p.functionCall);

    if (calls.length === 0 || !toolsAllowed) {
      return {
        text: textOf(content) || "Извините, не получилось ответить. Попробуйте переформулировать вопрос.",
        actions,
        cartChanged: actions.some((a) => a.cartChanged && a.ok),
        model: state.model,
        steps: step,
      };
    }

    // Ответ модели кладём в историю целиком: в нём thoughtSignature, без него Gemini 3 не примет следующий шаг.
    contents.push(content);
    state.locked = true;

    const responses = [];
    for (const { functionCall } of calls) {
      const { response, action } = await executeTool(functionCall.name, functionCall.args, context);
      actions.push(action);
      responses.push({
        functionResponse: {
          ...(functionCall.id ? { id: functionCall.id } : {}),
          name: functionCall.name,
          response,
        },
      });
    }
    contents.push({ role: "user", parts: responses });
  }

  throw new AgentError("Агент не завершил ответ", 500);
}
