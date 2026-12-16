"use client";

import { formatQuantity, quantityStep } from "@/lib/tools/pricing";
import { useCart } from "./CartProvider";

// Кнопки − количество + для товара в корзине. Уменьшение до нуля убирает товар.
export default function QuantityStepper({ productId, unit, quantity, stock, size = "md" }) {
  const { setQuantity, removeItem, isPending } = useCart();
  const step = quantityStep(unit);
  const pending = isPending(productId);
  const atMax = quantity + step > stock;

  const btn =
    size === "sm"
      ? "h-8 w-8 text-base"
      : "h-10 w-10 text-lg";

  function decrease() {
    const next = Math.round((quantity - step) * 10) / 10;
    if (next <= 0) removeItem(productId);
    else setQuantity(productId, next);
  }

  return (
    <div
      className={`flex items-center justify-between rounded-full bg-sage-100 ${pending ? "opacity-60" : ""}`}
    >
      <button
        type="button"
        onClick={decrease}
        disabled={pending}
        aria-label="Уменьшить количество"
        className={`${btn} flex items-center justify-center rounded-full font-semibold text-sage-800 transition hover:bg-sage-200 active:scale-90 disabled:cursor-not-allowed`}
      >
        −
      </button>
      <span className="min-w-12 text-center text-sm font-semibold text-cocoa-900 tabular-nums">
        {formatQuantity(quantity, unit)}
      </span>
      <button
        type="button"
        onClick={() => setQuantity(productId, quantity + step)}
        disabled={pending || atMax}
        aria-label="Увеличить количество"
        title={atMax ? "Больше нет на складе" : undefined}
        className={`${btn} flex items-center justify-center rounded-full font-semibold text-sage-800 transition hover:bg-sage-200 active:scale-90 disabled:cursor-not-allowed disabled:text-cocoa-300 disabled:hover:bg-transparent`}
      >
        +
      </button>
    </div>
  );
}
