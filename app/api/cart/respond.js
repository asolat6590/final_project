// Общий ответ для API корзины: ошибки покупателя (CartError) → 400, остальное → 500.
import { CartError } from "@/lib/tools/cart";

export async function respond(action) {
  try {
    return Response.json(await action());
  } catch (error) {
    if (error instanceof CartError) {
      return Response.json({ error: error.message, code: error.code }, { status: 400 });
    }
    console.error("Ошибка корзины:", error);
    return Response.json({ error: "Не удалось обновить корзину, попробуйте ещё раз" }, { status: 500 });
  }
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}
