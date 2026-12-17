import { createOrder, OrderError } from "@/lib/tools/orders";
import { StripeError } from "@/lib/stripe";
import { readSessionId } from "@/lib/session";

export const maxDuration = 30;

/**
 * POST /api/checkout — оформить заказ из корзины покупателя (cookie) и получить ссылку на оплату Stripe.
 * Тело запроса не читается: состав и цены берутся только из корзины в базе.
 * Ответ: { orderId, totalUzs, url, expiresAt }.
 */
export async function POST(request) {
  try {
    const sessionId = await readSessionId();
    const origin = new URL(request.url).origin;
    const order = await createOrder(sessionId, { origin });
    return Response.json({
      orderId: order.orderId,
      totalUzs: order.totalUzs,
      url: order.checkoutUrl,
      expiresAt: order.expiresAt,
    });
  } catch (error) {
    if (error instanceof OrderError) {
      return Response.json({ error: error.message, code: error.code }, { status: error.status });
    }
    if (error instanceof StripeError) {
      console.error("[checkout] Stripe:", error.code, error.message);
      const message =
        error.status === 503 ? error.message : "Не удалось открыть оплату, попробуйте ещё раз через минуту";
      return Response.json({ error: message, code: error.code }, { status: error.status === 503 ? 503 : 502 });
    }
    console.error("[checkout] ошибка:", error);
    return Response.json({ error: "Не удалось оформить заказ, попробуйте ещё раз" }, { status: 500 });
  }
}
