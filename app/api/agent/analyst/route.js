import { runAnalystAgent } from "@/lib/agents/analyst";
import { agentErrorResponse } from "@/lib/agents/gemini";
import { isAdmin } from "@/lib/admin-auth";

// Агент может делать несколько вызовов модели и инструментов подряд.
export const maxDuration = 60;

/**
 * POST /api/agent/analyst — ИИ-аналитик владельца (только после входа в админку).
 * Тело:  { message: string, history?: [{ role: "user" | "assistant", text: string }] } — до 10 последних сообщений
 * Ответ: { reply, actions: [{ tool, args, ok, error?, changed?, text? }], changed, model }
 * changed — агент изменил магазин (скидка, остаток): страницу админки стоит обновить.
 */
export async function POST(request) {
  if (!(await isAdmin())) return Response.json({ error: "Нужно войти в админку" }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }

  try {
    const result = await runAnalystAgent({
      message: body?.message,
      history: Array.isArray(body?.history) ? body.history : [],
    });
    return Response.json({ reply: result.text, actions: result.actions, changed: result.changed, model: result.model });
  } catch (error) {
    return agentErrorResponse(error, "analyst");
  }
}
