// Общая обёртка для всех /api/admin/*: без входа — 401, ошибки ввода (AdminError) — их статус.
import { isAdmin } from "@/lib/admin-auth";
import { AdminError } from "@/lib/tools/admin";

export function adminRoute(handler) {
  return async (request, context) => {
    if (!(await isAdmin())) {
      return Response.json({ error: "Нужно войти в админку" }, { status: 401 });
    }
    try {
      return Response.json(await handler(request, context));
    } catch (error) {
      if (error instanceof AdminError) {
        return Response.json({ error: error.message, code: error.code }, { status: error.status });
      }
      console.error("[admin api]", error);
      const message = /Некорректная дата|Начало периода/.test(error.message) ? error.message : "Внутренняя ошибка";
      return Response.json({ error: message }, { status: message === "Внутренняя ошибка" ? 500 : 400 });
    }
  };
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new AdminError("Некорректный JSON");
  }
}
