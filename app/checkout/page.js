import { Suspense } from "react";
import Link from "next/link";
import { getCart } from "@/lib/tools/cart";
import { formatUzs } from "@/lib/tools/pricing";
import { readSessionId } from "@/lib/session";
import CartTotals from "@/components/CartTotals";
import OrderItems from "@/components/OrderItems";
import { Blob, Leaf } from "@/components/Decor";

export const metadata = {
  title: "Оформление заказа — Bazaar3D",
};

export default function CheckoutPage() {
  return (
    <main className="relative flex-1 overflow-hidden paper-grain">
      <Blob className="pointer-events-none absolute -right-40 top-10 h-[420px] w-[420px] text-apricot-100/80" variant={0} />
      <Blob className="pointer-events-none absolute -bottom-40 -left-32 h-[380px] w-[380px] text-sage-100/80" variant={2} />
      <Leaf className="pointer-events-none absolute right-[10%] top-24 hidden h-7 w-7 rotate-12 text-sage-300 animate-float md:block" />
      <div className="relative mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <Link href="/catalog" className="text-sm font-medium text-sage-700 hover:underline">
        ← Вернуться в каталог
      </Link>
      <h1 className="mb-6 mt-3 animate-fade-up font-display text-4xl font-semibold tracking-tight text-cocoa-900 sm:text-5xl">Оформление <em className="font-normal italic text-terracotta-500">заказа</em></h1>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-[24px] bg-cream-300/60" />}>
        <CheckoutContent />
      </Suspense>
      </div>
    </main>
  );
}

async function CheckoutContent() {
  const cart = await getCart(await readSessionId());

  if (cart.items.length === 0) {
    return (
      <div className="rounded-[28px] border-2 border-dashed border-cream-300 bg-cream-50 px-6 py-16 text-center">
        <p className="font-semibold text-cocoa-900">Корзина пуста</p>
        <p className="mt-1 text-sm text-cocoa-500">Добавьте продукты, чтобы оформить заказ.</p>
        <Link
          href="/catalog"
          className="mt-4 inline-block rounded-full bg-sage-700 px-5 py-2.5 text-sm font-semibold text-cream-50 hover:bg-sage-800"
        >
          Перейти в каталог
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <OrderItems cart={cart} />

      <aside className="h-fit space-y-4 rounded-[24px] border border-cream-300/80 bg-apricot-100/50 p-5 shadow-soft lg:sticky lg:top-24">
        <CartTotals cart={cart} />
        {cart.hasStockProblems && (
          <p className="rounded-xl bg-red-50 p-3 text-xs text-red-700">
            Некоторых товаров на складе меньше, чем в корзине. Уменьшите количество в корзине.
          </p>
        )}
        <button
          type="button"
          disabled
          className="h-12 w-full cursor-not-allowed rounded-full bg-cream-300 text-sm font-semibold text-cocoa-500"
        >
          Оплатить {formatUzs(cart.totalUzs)}
        </button>
        <p className="text-center text-xs text-cocoa-400">Онлайн-оплата картой появится совсем скоро.</p>
      </aside>
    </div>
  );
}
