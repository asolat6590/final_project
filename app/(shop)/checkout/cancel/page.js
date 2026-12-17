import Link from "next/link";
import { Blob, Leaf } from "@/components/Decor";

export const metadata = {
  title: "Оплата отменена — Bazaar3D",
};

// Покупатель закрыл оплату. Корзина не тронута; неоплаченный заказ отменится сам,
// когда истечёт ссылка Stripe (событие checkout.session.expired).
export default function CancelPage() {
  return (
    <main className="relative flex flex-1 items-center overflow-hidden paper-grain">
      <Blob className="pointer-events-none absolute -right-36 -top-24 h-[440px] w-[440px] text-terracotta-50" variant={2} />
      <Blob className="pointer-events-none absolute -bottom-44 -left-32 h-[400px] w-[400px] text-sage-100/80" variant={0} />
      <Leaf className="pointer-events-none absolute left-[15%] top-24 hidden h-7 w-7 -rotate-12 text-sage-300 animate-float md:block" />
      <div className="relative mx-auto flex w-full max-w-xl animate-fade-up flex-col items-center px-4 py-16 text-center sm:px-6">
        <span className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-cream-50 text-terracotta-500 shadow-soft ring-1 ring-cream-300">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="h-8 w-8" aria-hidden="true">
            <path d="M7 7l10 10M17 7 7 17" />
          </svg>
        </span>
        <h1 className="font-display text-4xl font-semibold tracking-tight text-cocoa-900 sm:text-5xl">
          Оплата <em className="font-normal italic text-terracotta-500">отменена</em>
        </h1>
        <p className="mt-3 text-cocoa-600">
          Деньги не списаны. Все продукты остались в корзине — можно вернуться и оплатить, когда будет удобно.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/checkout"
            className="rounded-full bg-terracotta-500 px-6 py-3 text-sm font-semibold text-cream-50 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:bg-terracotta-600"
          >
            Вернуться к оформлению
          </Link>
          <Link
            href="/catalog"
            className="rounded-full bg-cream-50 px-6 py-3 text-sm font-semibold text-cocoa-700 ring-1 ring-cream-300 transition duration-300 hover:-translate-y-0.5 hover:shadow-soft"
          >
            В каталог
          </Link>
        </div>
      </div>
    </main>
  );
}
