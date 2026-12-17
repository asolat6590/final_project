import { verifyStripeSignature } from "@/lib/stripe";
import { markOrderExpired, markOrderPaid } from "@/lib/tools/orders";

/**
 * POST /api/stripe/webhook — события Stripe.
 * checkout.session.completed (и async_payment_succeeded) → заказ paid, списание со склада, очистка корзины.
 * checkout.session.expired → неоплаченный заказ отменяется.
 * Подпись проверяется по сырому телу запроса и STRIPE_WEBHOOK_SECRET.
 * Повторная доставка события безопасна: markOrderPaid срабатывает один раз.
 */
export async function POST(request) {
  const secret = (process.env.STRIPE_WEBHOOK_SECRET || "").trim();
  if (!secret.startsWith("whsec_") || secret.length < 16) {
    console.error("[webhook] STRIPE_WEBHOOK_SECRET не задан");
    return Response.json({ error: "Webhook signing secret is not configured" }, { status: 503 });
  }

  const rawBody = await request.text();
  if (!verifyStripeSignature(rawBody, request.headers.get("stripe-signature"), secret)) {
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const session = event?.data?.object ?? {};
  try {
    let result = { ignored: true };
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      result = await markOrderPaid(session);
      if (!result.ok) console.error("[webhook] заказ не отмечен оплаченным:", event.id, result);
    } else if (event.type === "checkout.session.expired") {
      result = await markOrderExpired(session);
    }
    return Response.json({ received: true, ...result });
  } catch (error) {
    // 500 → Stripe повторит событие позже; повтор безопасен.
    console.error("[webhook] ошибка обработки", event.type, event.id, error);
    return Response.json({ error: "Processing failed" }, { status: 500 });
  }
}
