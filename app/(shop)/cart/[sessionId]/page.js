import { Suspense } from "react";
import Link from "next/link";
import { getCart } from "@/lib/tools/cart";
import { formatUzs } from "@/lib/tools/pricing";
import { isValidSessionId, readSessionId } from "@/lib/session";
import CartTotals from "@/components/CartTotals";
import OrderItems from "@/components/OrderItems";
import { Blob, Leaf } from "@/components/Decor";
import { takeCart } from "./actions";

export const metadata = {
  title: "Корзина — Bazaar3D",
};

// Корзина по ссылке: например, собранная ИИ-ассистентом через MCP (checkout_url из get_cart).
export default function SharedCartPage({ params }) {
  return (
    <main className="relative flex-1 overflow-hidden paper-grain">
      <Blob className="pointer-events-none absolute -right-40 top-10 h-[420px] w-[420px] text-apricot-100/80" variant={0} />
      <Blob className="pointer-events-none absolute -bottom-40 -left-32 h-[380px] w-[380px] text-sage-100/80" variant={2} />
      <Leaf className="pointer-events-none absolute right-[10%] top-24 hidden h-7 w-7 rotate-12 text-sage-300 animate-float md:block" />
      <div className="relative mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-[24px] bg-cream-300/60" />}>
        <SharedCart params={params} />
      </Suspense>
      </div>
    </main>
  );
}

async function SharedCart({ params }) {
  const { sessionId } = await params;

  if (!isValidSessionId(sessionId)) {
    return <Notice title="Неверная ссылка на корзину" text="Проверьте ссылку или соберите корзину в каталоге." />;
  }

  const [cart, mySessionId] = await Promise.all([getCart(sessionId), readSessionId()]);
  const isMine = mySessionId === sessionId;

  return (
    <>
      <p className="text-sm font-medium text-sage-700">Корзина по ссылке</p>
      <h1 className="mb-1 mt-1 animate-fade-up font-display text-4xl font-semibold tracking-tight text-cocoa-900 sm:text-5xl">Ваша подборка <em className="marker font-normal italic">продуктов</em></h1>
      <p className="mb-6 text-sm text-cocoa-500">
        Код корзины: <code className="rounded bg-cream-200 px-1.5 py-0.5 text-cocoa-700">{sessionId}</code>
      </p>

      {cart.items.length === 0 ? (
        <Notice title="Корзина пуста" text="В этой корзине пока нет товаров." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <OrderItems cart={cart} />
          <aside className="h-fit space-y-4 rounded-[24px] border border-cream-300/80 bg-apricot-100/50 p-5 shadow-soft lg:sticky lg:top-24">
            <CartTotals cart={cart} />
            {isMine ? (
              <Link
                href="/checkout"
                className="flex h-12 w-full items-center justify-center rounded-full bg-sage-700 text-sm font-semibold text-cream-50 transition hover:bg-sage-800"
              >
                Перейти к оплате · {formatUzs(cart.totalUzs)}
              </Link>
            ) : (
              <form action={takeCart} className="space-y-2">
                <input type="hidden" name="sessionId" value={sessionId} />
                <button
                  type="submit"
                  className="h-12 w-full rounded-full bg-sage-700 text-sm font-semibold text-cream-50 transition hover:bg-sage-800"
                >
                  Оплатить · {formatUzs(cart.totalUzs)}
                </button>
                <p className="text-center text-xs text-cocoa-400">
                  Корзина откроется в этом браузере вместо текущей, и вы перейдёте к оформлению.
                </p>
              </form>
            )}
          </aside>
        </div>
      )}
    </>
  );
}

function Notice({ title, text }) {
  return (
    <div className="rounded-[28px] border-2 border-dashed border-cream-300 bg-cream-50 px-6 py-16 text-center">
      <p className="font-semibold text-cocoa-900">{title}</p>
      <p className="mt-1 text-sm text-cocoa-500">{text}</p>
      <Link
        href="/catalog"
        className="mt-4 inline-block rounded-full bg-sage-700 px-5 py-2.5 text-sm font-semibold text-cream-50 hover:bg-sage-800"
      >
        Перейти в каталог
      </Link>
    </div>
  );
}
