import { runShopperAgent, AgentError } from "@/lib/agents/shopper";
import { getOrCreateSessionId } from "@/lib/session";

// Агент может делать несколько вызовов модели и инструментов подряд.
export const maxDuration = 60;

/**
 * POST /api/agent/shopper
 * Тело:  { message: string, history?: [{ role: "user" | "assistant", text: string }] } — до 10 последних сообщений
 * Ответ: { reply, actions: [{ tool, args, ok, error?, product?, quantity?, unit?, location?, productIds?, cartChanged? }],
 *          cartChanged, model }
 * Корзина — та, что в cookie покупателя; модель не может указать чужую.
 */
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }

  try {
    const sessionId = await getOrCreateSessionId();
    const result = await runShopperAgent({
      message: body?.message,
      history: Array.isArray(body?.history) ? body.history : [],
      sessionId,
    });
    return Response.json({
      reply: result.text,
      actions: result.actions,
      cartChanged: result.cartChanged,
      model: result.model,
    });
  } catch (error) {
    if (error instanceof AgentError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("[api/agent/shopper]", error);
    const busy = error.status === 429 || error.status >= 500;
    return Response.json(
      { error: busy ? "Помощник сейчас перегружен, попробуйте через минуту" : "Помощник временно недоступен" },
      { status: busy ? 503 : 500 }
    );
  }
}
