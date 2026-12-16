"use client";

import { useCart } from "./CartProvider";

export function CartIcon({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="9" cy="20" r="1.5" />
      <circle cx="18" cy="20" r="1.5" />
      <path d="M2.5 3h2.6l2.4 11.2a1.6 1.6 0 0 0 1.6 1.3h8.6a1.6 1.6 0 0 0 1.6-1.2L21 7H6" />
    </svg>
  );
}

export default function CartButton() {
  const { cart, openCart } = useCart();
  const count = cart.itemCount;

  return (
    <button
      type="button"
      onClick={openCart}
      aria-label={`Корзина, товаров: ${count}`}
      className="group relative flex items-center gap-2 rounded-full bg-terracotta-500 px-4 py-2.5 text-sm font-semibold text-cream-50 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:bg-terracotta-600 hover:shadow-lift active:translate-y-0"
    >
      <CartIcon className="h-5 w-5 transition-transform duration-300 group-hover:-rotate-6" />
      <span className="hidden sm:inline">Корзина</span>
      {count > 0 && (
        <span
          key={count}
          className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 animate-pop items-center justify-center rounded-full bg-apricot-300 px-1 text-xs font-bold text-cocoa-900 ring-2 ring-cream-100 tabular-nums"
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </button>
  );
}
