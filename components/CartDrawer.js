"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { formatUzs } from "@/lib/tools/pricing";
import { useCart } from "./CartProvider";
import { CartIcon } from "./CartButton";
import QuantityStepper from "./QuantityStepper";
import CartTotals from "./CartTotals";

export default function CartDrawer() {
  const { cart, isOpen, closeCart, removeItem, loaded } = useCart();

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => e.key === "Escape" && closeCart();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [isOpen, closeCart]);

  return (
    <div className={`fixed inset-0 z-50 ${isOpen ? "" : "pointer-events-none"}`} aria-hidden={!isOpen}>
      <div
        onClick={closeCart}
        className={`absolute inset-0 bg-cocoa-900/30 transition-opacity duration-300 ${isOpen ? "opacity-100" : "opacity-0"}`}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Корзина"
        inert={!isOpen}
        className={`absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-cream-50 shadow-lift transition-transform duration-500 ease-[var(--ease-soft)] ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-cream-300/70 bg-sage-50 px-5 py-4 paper-grain">
          <h2 className="font-display text-2xl font-semibold text-cocoa-900">
            Корзина {cart.itemCount > 0 && <span className="font-normal italic text-terracotta-500">· {cart.itemCount}</span>}
          </h2>
          <button
            type="button"
            onClick={closeCart}
            aria-label="Закрыть корзину"
            className="flex h-9 w-9 items-center justify-center rounded-full text-xl text-cocoa-500 transition hover:bg-cream-200"
          >
            ×
          </button>
        </div>

        {cart.items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-sage-50 text-sage-600">
              <CartIcon className="h-8 w-8" />
            </span>
            <p className="font-semibold text-cocoa-900">{loaded ? "Корзина пока пуста" : "Загружаем корзину…"}</p>
            <p className="text-sm text-cocoa-500">Добавьте продукты из каталога — они появятся здесь.</p>
            <Link
              href="/catalog"
              onClick={closeCart}
              className="rounded-full bg-sage-700 px-5 py-2.5 text-sm font-semibold text-cream-50 transition hover:bg-sage-800"
            >
              Перейти в каталог
            </Link>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-cream-200 overflow-y-auto px-5">
              {cart.items.map((item) => (
                <li key={item.productId} className="flex gap-3 py-4">
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-cream-200">
                    <Image src={item.imageUrl} alt="" fill unoptimized className="object-cover" />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-cocoa-900">{item.name}</p>
                        <p className="text-xs text-cocoa-500">
                          {formatUzs(item.finalPriceUzs)} / {item.unit}
                          {item.discount && (
                            <span className="ml-1.5 rounded bg-terracotta-50 px-1 font-semibold text-terracotta-600">
                              −{item.discount.percent}%
                            </span>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.productId)}
                        aria-label={`Убрать «${item.name}»`}
                        className="text-lg leading-none text-cocoa-300 transition hover:text-cocoa-700"
                      >
                        ×
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="w-36">
                        <QuantityStepper
                          productId={item.productId}
                          unit={item.unit}
                          quantity={item.quantity}
                          stock={item.stock}
                          size="sm"
                        />
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-cocoa-900 tabular-nums">{formatUzs(item.lineTotalUzs)}</p>
                        {item.lineSubtotalUzs > item.lineTotalUzs && (
                          <p className="text-xs text-cocoa-400 line-through tabular-nums">
                            {formatUzs(item.lineSubtotalUzs)}
                          </p>
                        )}
                      </div>
                    </div>
                    {item.exceedsStock && (
                      <p className="text-xs font-medium text-red-600">
                        На складе осталось только {item.stock} {item.unit} — уменьшите количество
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            <div className="space-y-3 border-t border-cream-200 bg-cream-100/70 px-5 py-5">
              <CartTotals cart={cart} />
              <Link
                href="/checkout"
                onClick={closeCart}
                className="flex h-12 w-full items-center justify-center rounded-full bg-terracotta-500 text-base font-semibold text-cream-50 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:bg-terracotta-600 hover:shadow-lift"
              >
                Оформить заказ
              </Link>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

