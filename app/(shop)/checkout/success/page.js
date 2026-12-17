import { Suspense } from "react";
import Link from "next/link";
import { getOrder, syncOrderWithStripe } from "@/lib/tools/orders";
import { formatUzs } from "@/lib/tools/pricing";
import { readSessionId } from "@/lib/session";
import OrderItems from "@/components/OrderItems";
import CartRefresher from "@/components/CartRefresher";
import { Blob, Leaf, Sparkle } from "@/components/Decor";

export const metadata = {
  title: "Заказ оплачен — Bazaar3D",
};

export default function SuccessPage({ searchParams }) {
  return (
    <main className="relative flex-1 overflow-hidden paper-grain">
      <Blob className="pointer-events-none absolute -left-40 -top-24 h-[460px] w-[460px] text-sage-100/90" variant={1} />
      <Blob className="pointer-events-none absolute -bottom-48 -right-32 h-[420px] w-[420px] text-apricot-100/80" variant={0} />
      <Leaf className="pointer-events-none absolute right-[12%] top-20 hidden h-8 w-8 rotate-12 text-sage-300 animate-float md:block" />
      <Sparkle className="pointer-events-none absolute left-[14%] top-32 hidden h-5 w-5 text-apricot-400 animate-float md:block" />
      <div className="relative mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
        <Suspense fallback={<div className="h-72 animate-pulse rounded-[28px] bg-cream-300/60" />}>
          <SuccessContent searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function SuccessContent({ searchParams }) {
  const params = await searchParams;
  const one = (v) => (Array.isArray(v) ? v[0] : v) || "";
  const stripeSessionId = one(params.session_id);
  let order = await getOrder(one(params.order));

  // Показываем заказ только его покупателю: по cookie корзины или по id сессии Stripe из ссылки возврата.
  const sessionId = await readSessionId();
  const allowed =
    order && ((sessionId && order.sessionId === sessionId) || (stripeSessionId && order.stripeSessionId === stripeSessionId));
  if (!allowed) {
    return (
      <Notice title="Заказ не найден" text="Проверьте ссылку или вернитесь в каталог." />
    );
  }

  // Если вебхук ещё не дошёл, сверяемся со Stripe сами (идемпотентно, как вебхук).
  if (order.status !== "paid") order = await syncOrderWithStripe(order);
  const paid = order.status === "paid";

  const cartLike = {
    items: order.items.map((i) => ({
      productId: i.productId ?? i.name,
      name: i.name,
      unit: i.unit,
      imageUrl: i.imageUrl || "/placeholders/grocery.svg",
      quantity: i.quantity,
      finalPriceUzs: i.unitPriceUzs,
      discount: i.discountPercent ? { percent: i.discountPercent } : null,
      lineTotalUzs: i.lineTotalUzs,
      lineSubtotalUzs: Math.round(i.priceUzs * i.quantity),
    })),
  };

  return (
    <>
      {paid && <CartRefresher />}
      <div className="mb-8 flex animate-fade-up flex-col items-center text-center">
        <span
          className={`mb-5 flex h-20 w-20 animate-pop items-center justify-center rounded-full shadow-float ${
            paid ? "bg-sage-700 text-cream-50" : "bg-apricot-200 text-cocoa-800"
          }`}
        >
          {paid ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="h-9 w-9" aria-hidden="true">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
          ) : (
            <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-cocoa-800/20 border-t-cocoa-800" />
          )}
        </span>
        <p className="font-display text-lg italic text-sage-700">Заказ № {order.id}</p>
        <h1 className="mt-1 font-display text-4xl font-semibold tracking-tight text-cocoa-900 sm:text-5xl">
          {paid ? (
            <>
              Спасибо, <em className="font-normal italic text-terracotta-500">оплачено!</em>
            </>
          ) : (
            <>
              Оплата <em className="font-normal italic text-terracotta-500">обрабатывается</em>
            </>
          )}
        </h1>
        <p className="mt-3 max-w-md text-cocoa-600">
          {paid
            ? `Мы получили ${formatUzs(order.totalUzs)} и уже собираем ваши продукты.`
            : "Stripe ещё подтверждает платёж. Обновите страницу через несколько секунд."}
        </p>
      </div>

      <div className="animate-fade-up space-y-4" style={{ animationDelay: "120ms" }}>
        <OrderItems cart={cartLike} />
        <div className="flex items-center justify-between rounded-[24px] border border-cream-300/80 bg-apricot-100/50 px-5 py-4 shadow-soft">
          <span className="font-display text-lg font-semibold text-cocoa-900">Итого</span>
          <span className="text-lg font-bold tabular-nums text-cocoa-900">{formatUzs(order.totalUzs)}</span>
        </div>
        <div className="flex justify-center pt-4">
          <Link
            href="/catalog"
            className="rounded-full bg-sage-700 px-6 py-3 text-sm font-semibold text-cream-50 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:bg-sage-800"
          >
            Продолжить покупки
          </Link>
        </div>
      </div>
    </>
  );
}

function Notice({ title, text }) {
  return (
    <div className="rounded-[28px] border-2 border-dashed border-cream-300 bg-cream-50 px-6 py-16 text-center">
      <p className="font-display text-2xl font-semibold text-cocoa-900">{title}</p>
      <p className="mt-1 text-sm text-cocoa-500">{text}</p>
      <Link href="/catalog" className="mt-5 inline-block rounded-full bg-sage-700 px-5 py-2.5 text-sm font-semibold text-cream-50 hover:bg-sage-800">
        В каталог
      </Link>
    </div>
  );
}
