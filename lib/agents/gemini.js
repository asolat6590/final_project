// Общий цикл ИИ-агента на Gemini с function calling (помощник покупателя, аналитик владельца).
// generateContent → если модель просит инструменты — выполняем их и возвращаем functionResponse → повторяем.
// До maxSteps шагов с инструментами, затем финальный ответ без инструментов. Запасная модель — только
// до первого вызова инструмента (чтобы не выполнить действие дважды).

const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const MAX_HISTORY = 10;
export const MAX_MESSAGE_LENGTH = 2000;
const FALLBACK_MODELS = ["gemini-3.1-flash-lite"];
const CALL_TIMEOUT_MS = 25_000; // один вызов модели
const TURN_TIMEOUT_MS = 55_000; // весь ход агента (маршрут ограничен 60 с)

// Ошибка, текст которой можно показать пользователю; status — HTTP-код для маршрута.
export class AgentError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Сокращение для описания параметров инструментов. */
export const S = (type, description, extra = {}) => ({ type, description, ...extra });

async function callModel(model, body, deadline) {
  const timeLeft = deadline - Date.now();
  if (timeLeft < 2000) throw new AgentError("Ассистент думал слишком долго, попробуйте упростить вопрос", 504);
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
 * Выполнить инструмент. Обработчик возвращает { result } для модели и { action } для фронтенда.
 * Ошибки из isUserError (нет на складе, неверная дата…) отдаём модели — она объяснит их человеку.
 */
async function executeTool(agent, name, args, context) {
  const handler = agent.handlers[name];
  const base = { tool: name, args };
  if (!handler) return { response: { error: `Unknown tool ${name}` }, action: { ...base, ok: false, error: "unknown tool" } };

  try {
    const { result, action } = await handler(args ?? {}, context);
    const ok = !result?.error;
    return { response: result, action: { ...base, ok, ...action } };
  } catch (error) {
    const known = agent.isUserError?.(error);
    const message = known ? error.message : "Внутренняя ошибка инструмента";
    if (!known) console.error(`[${agent.name}] ${name} failed:`, error);
    return { response: { error: error.code ?? "ERROR", message }, action: { ...base, ok: false, error: message } };
  }
}

/**
 * Один ход разговора с агентом.
 * @param {object} agent { name, systemPrompt (строка или функция без аргументов), tools, handlers, isUserError?, maxSteps? }
 * @param {object} input { message, history?: [{ role: 'user'|'assistant', text }], context? } — context передаётся в обработчики
 * @returns {Promise<{text: string, actions: object[], model: string, steps: number}>}
 */
export async function runAgent(agent, { message, history = [], context = {} }) {
  if (!process.env.GEMINI_API_KEY) throw new AgentError("Ассистент не настроен: нет GEMINI_API_KEY", 503);
  const userText = String(message ?? "").trim().slice(0, MAX_MESSAGE_LENGTH);
  if (!userText) throw new AgentError("Пустое сообщение");

  const maxSteps = agent.maxSteps ?? 6;
  const contents = [...cleanHistory(history), { role: "user", parts: [{ text: userText }] }];
  const state = {
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    locked: false,
    deadline: Date.now() + TURN_TIMEOUT_MS,
  };
  const actions = [];
  const systemPrompt = typeof agent.systemPrompt === "function" ? agent.systemPrompt() : agent.systemPrompt;
  const base = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    generationConfig: { temperature: 0.3, maxOutputTokens: 2048 },
  };

  for (let step = 0; step <= maxSteps; step++) {
    // Шаги 0..maxSteps-1 — с инструментами; если модель всё ещё их просит, последний шаг — только текст.
    const toolsAllowed = step < maxSteps;
    const data = await generate(state, {
      ...base,
      contents,
      tools: [{ functionDeclarations: agent.tools }],
      toolConfig: { functionCallingConfig: { mode: toolsAllowed ? "AUTO" : "NONE" } },
    });

    const content = data?.candidates?.[0]?.content;
    const calls = (content?.parts ?? []).filter((p) => p.functionCall);

    if (calls.length === 0 || !toolsAllowed) {
      return {
        text: textOf(content) || "Извините, не получилось ответить. Попробуйте переформулировать вопрос.",
        actions,
        model: state.model,
        steps: step,
      };
    }

    // Ответ модели кладём в историю целиком: в нём thoughtSignature, без него Gemini 3 не примет следующий шаг.
    contents.push(content);
    state.locked = true;

    const responses = [];
    for (const { functionCall } of calls) {
      const { response, action } = await executeTool(agent, functionCall.name, functionCall.args, context);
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

/** Ответ маршрута на ошибку агента: понятный текст и HTTP-статус. */
export function agentErrorResponse(error, label) {
  if (error instanceof AgentError) return Response.json({ error: error.message }, { status: error.status });
  console.error(`[api/agent/${label}]`, error);
  const busy = error.status === 429 || error.status >= 500;
  return Response.json(
    { error: busy ? "Ассистент сейчас перегружен, попробуйте через минуту" : "Ассистент временно недоступен" },
    { status: busy ? 503 : 500 }
  );
}
