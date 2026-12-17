"use client";

// Интерфейс поверх 3D-зала: корзина внизу, экранные стрелки, всплывающий ценник,
// карточка с составом, окно кассы, подсказки.

import { forwardRef, useRef } from "react";
import PayButton from "@/components/PayButton";
import { formatQuantity, formatUzs } from "@/lib/tools/pricing";
import { plural } from "@/lib/plural";

const items = (n) => `${n} ${plural(n, ["товар", "товара", "товаров"])}`;

/** Корзина внизу экрана: сюда «прилетают» товары. Клик — открыть панель корзины. */
export const Basket = forwardRef(function Basket({ cart, bump, onOpen, clickable }, ref) {
  const last = cart.items.slice(-4).reverse();
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!clickable}
      aria-label={`Корзина: ${items(cart.items.length)} на ${formatUzs(cart.totalUzs)}`}
      className="pointer-events-auto absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-3 rounded-full bg-cream-50/95 py-2 pl-2 pr-5 shadow-lift ring-1 ring-cream-300/80 backdrop-blur transition duration-300 enabled:hover:-translate-y-0.5 disabled:cursor-default"
    >
      <span ref={ref} key={bump} className={`relative flex h-11 w-11 items-center justify-center rounded-full bg-terracotta-500 text-cream-50 ${bump ? "animate-pop" : ""}`}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
          <path d="M3 5h2l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2" />
          <circle cx="9.5" cy="20" r="1.3" />
          <circle cx="17" cy="20" r="1.3" />
        </svg>
        {cart.items.length > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-apricot-300 px-1 text-[11px] font-bold text-cocoa-900 ring-2 ring-cream-50">
            {cart.items.length}
          </span>
        )}
      </span>
      {last.length > 0 && (
        <span className="hidden -space-x-2 sm:flex">
          {last.map((i) => (
            <span
              key={i.productId}
              title={i.name}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold text-cream-50 ring-2 ring-cream-50"
              style={{ backgroundColor: i.category?.color ?? "#7f9a6b" }}
            >
              {i.name[0]}
            </span>
          ))}
        </span>
      )}
      <span className="text-left leading-tight">
        <span className="block text-sm font-semibold tabular-nums text-cocoa-900">{cart.items.length ? formatUzs(cart.totalUzs) : "Корзина пуста"}</span>
        <span className="block text-[11px] text-cocoa-500">{cart.items.length ? items(cart.items.length) : "кладите товары с полок"}</span>
      </span>
    </button>
  );
});

/** Экранные стрелки: удерживайте, чтобы идти. ◀ ▶ — шаг вбок. */
export function DPad({ onKey }) {
  const hold = (code) => ({
    onPointerDown: (e) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // уже отпущен
      }
      onKey(code, true);
    },
    onPointerUp: () => onKey(code, false),
    onPointerCancel: () => onKey(code, false),
    onLostPointerCapture: () => onKey(code, false),
    onContextMenu: (e) => e.preventDefault(),
  });
  const btn =
    "flex h-12 w-12 items-center justify-center rounded-2xl bg-cream-50/90 text-cocoa-800 shadow-soft ring-1 ring-cream-300/80 backdrop-blur transition active:scale-95 active:bg-sage-700 active:text-cream-50 select-none touch-none";
  const arrow = (rot) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" style={{ transform: `rotate(${rot}deg)` }} aria-hidden="true">
      <path d="M6 15l6-6 6 6" />
    </svg>
  );
  return (
    <div className="pointer-events-auto absolute bottom-20 left-3 z-10 grid grid-cols-3 gap-1.5 sm:bottom-6 sm:left-5" aria-label="Стрелки движения">
      <span />
      <button type="button" aria-label="Вперёд" className={btn} {...hold("KeyW")}>
        {arrow(0)}
      </button>
      <span />
      <button type="button" aria-label="Влево" className={btn} {...hold("KeyA")}>
        {arrow(-90)}
      </button>
      <button type="button" aria-label="Назад" className={btn} {...hold("KeyS")}>
        {arrow(180)}
      </button>
      <button type="button" aria-label="Вправо" className={btn} {...hold("KeyD")}>
        {arrow(90)}
      </button>
    </div>
  );
}

/** Всплывающий ценник товара под прицелом / выбранного тапом. */
export function PriceTag({ product, inCart, lockMode, pending, onTake, onInfo, onClose }) {
  const sale = Boolean(product.discount);
  return (
    <div
      key={product.id}
      className={`pointer-events-auto absolute left-1/2 top-[calc(50%+28px)] z-10 w-[min(88%,330px)] -translate-x-1/2 animate-fade-up rounded-2xl p-3.5 shadow-lift ring-1 ${
        sale ? "bg-[#f7d44c] ring-[#e0b52a]" : "bg-cream-50/95 ring-cream-300/80 backdrop-blur"
      }`}
    >
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 font-display text-base font-semibold leading-tight text-cocoa-900">{product.name}</p>
        {sale && <span className="shrink-0 -rotate-6 rounded-full bg-terracotta-500 px-2 py-0.5 text-xs font-bold text-cream-50">−{product.discount.percent}%</span>}
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Закрыть" className="-mr-1 -mt-1 rounded-full p-1 text-cocoa-500 hover:bg-black/5">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>
      <div className="mt-1.5 flex items-baseline gap-2">
        <span className={`text-xl font-bold tabular-nums ${sale ? "text-[#8a2a12]" : "text-cocoa-900"}`}>{formatUzs(product.finalPriceUzs)}</span>
        <span className="text-xs text-cocoa-500">/ {product.unit}</span>
        {sale && <s className="text-sm tabular-nums text-cocoa-600">{formatUzs(product.priceUzs)}</s>}
      </div>
      {inCart > 0 && <p className="mt-0.5 text-xs font-medium text-sage-800">В корзине: {formatQuantity(inCart, product.unit)}</p>}
      {product.stock <= 0 ? (
        <p className="mt-2 text-xs font-semibold text-terracotta-700">Нет в наличии</p>
      ) : lockMode ? (
        <p className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold text-cocoa-700">
          <kbd className="rounded-md bg-black/10 px-1.5 py-0.5">Клик / E</kbd> в корзину
          <kbd className="ml-1 rounded-md bg-black/10 px-1.5 py-0.5">I</kbd> состав
        </p>
      ) : (
        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            onClick={onTake}
            disabled={pending}
            className="h-9 flex-1 rounded-full bg-terracotta-500 text-sm font-semibold text-cream-50 shadow-soft transition hover:bg-terracotta-600 disabled:opacity-60"
          >
            В корзину
          </button>
          <button type="button" onClick={onInfo} className="h-9 rounded-full bg-black/5 px-3.5 text-sm font-medium text-cocoa-800 transition hover:bg-black/10">
            Состав
          </button>
        </div>
      )}
    </div>
  );
}

/** Карточка с составом (клавиша I или кнопка «Состав»). */
export function InfoCard({ product, location, onClose }) {
  return (
    <div className="pointer-events-auto absolute right-3 top-14 z-20 max-h-[calc(100%-8rem)] w-[min(92%,360px)] animate-fade-up overflow-y-auto rounded-[22px] bg-cream-50 p-5 shadow-float ring-1 ring-cream-300/80 sm:right-5 sm:top-16">
      <div className="flex items-start gap-3">
        <span className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: product.category.color }} />
        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-[0.14em] text-sage-600">{product.category.name}</p>
          <h3 className="font-display text-xl font-semibold leading-tight text-cocoa-900">{product.name}</h3>
          <p className="text-xs text-cocoa-500">
            {product.brand} · ряд {location.aisle}, полка {location.shelf}, место {location.slot}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Закрыть" className="-mr-1 -mt-1 rounded-full p-1.5 text-cocoa-400 transition hover:bg-cream-200">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      {product.description && <p className="mt-3 text-sm leading-relaxed text-cocoa-700">{product.description}</p>}
      <div className="mt-3 rounded-2xl bg-cream-100 p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-cocoa-500">Состав</p>
        <p className="mt-1 text-sm leading-relaxed text-cocoa-800">{product.composition || "Производитель не указал состав."}</p>
      </div>
      {product.tags?.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {product.tags.map((t) => (
            <span key={t} className="rounded-full bg-sage-50 px-2.5 py-0.5 text-xs text-sage-800 ring-1 ring-sage-100">
              {t}
            </span>
          ))}
        </div>
      )}
      <p className="mt-3 text-xs text-cocoa-400">На складе: {product.stock > 0 ? formatQuantity(product.stock, product.unit) : "нет"} · закрыть — I или ✕</p>
    </div>
  );
}

/** Окно кассы: состав корзины и оплата через тот же Stripe Checkout. */
export function CheckoutModal({ cart, onClose }) {
  const closeRef = useRef(null);
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 flex animate-fade-in items-end justify-center bg-cocoa-900/30 p-3 backdrop-blur-[2px] sm:items-center">
      <div role="dialog" aria-modal="true" aria-label="Касса" className="flex max-h-[88%] w-full max-w-md animate-slide-up flex-col rounded-[28px] bg-cream-50 shadow-float">
        <div className="flex items-center justify-between gap-3 border-b border-cream-200 px-6 pb-3 pt-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-terracotta-500">Касса</p>
            <h2 className="font-display text-2xl font-semibold text-cocoa-900">Ваша корзина</h2>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Закрыть" className="rounded-full p-2 text-cocoa-400 transition hover:bg-cream-200">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        {cart.items.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="font-display text-lg text-cocoa-800">Корзина пока пуста</p>
            <p className="mt-1 text-sm text-cocoa-500">Пройдитесь по рядам и возьмите что-нибудь с полок.</p>
          </div>
        ) : (
          <ul className="scroll-soft flex-1 divide-y divide-cream-200 overflow-y-auto px-6">
            {cart.items.map((i) => (
              <li key={i.productId} className="flex items-center gap-3 py-2.5 text-sm">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: i.category?.color ?? "#7f9a6b" }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-cocoa-900">{i.name}</span>
                  <span className="text-xs text-cocoa-500 tabular-nums">
                    {formatQuantity(i.quantity, i.unit)} × {formatUzs(i.finalPriceUzs)}
                    {i.discount && <span className="ml-1 text-terracotta-600">−{i.discount.percent}%</span>}
                  </span>
                  {i.exceedsStock && <span className="block text-xs text-terracotta-700">На складе только {formatQuantity(i.stock, i.unit)}</span>}
                </span>
                <span className="font-semibold tabular-nums text-cocoa-900">{formatUzs(i.lineTotalUzs)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="space-y-3 border-t border-cream-200 px-6 pb-5 pt-4">
          {cart.discountUzs > 0 && (
            <p className="flex justify-between text-sm text-terracotta-600">
              <span>Скидки</span>
              <span className="tabular-nums">−{formatUzs(cart.discountUzs)}</span>
            </p>
          )}
          <p className="flex items-baseline justify-between">
            <span className="text-sm text-cocoa-600">Итого</span>
            <span className="font-display text-2xl font-semibold tabular-nums text-cocoa-900">{formatUzs(cart.totalUzs)}</span>
          </p>
          {cart.hasStockProblems && <p className="rounded-xl bg-terracotta-50 p-2.5 text-xs text-terracotta-700">Некоторых товаров не хватает на складе — уменьшите количество в корзине.</p>}
          <PayButton totalUzs={cart.totalUzs} disabled={cart.items.length === 0 || cart.hasStockProblems} />
          <button type="button" onClick={onClose} className="w-full rounded-full py-2 text-sm font-medium text-cocoa-600 transition hover:bg-cream-200">
            Продолжить покупки
          </button>
        </div>
      </div>
    </div>
  );
}

export function Hint({ k, children }) {
  return (
    <li className="flex items-center gap-3">
      <kbd className="min-w-[6.5rem] rounded-lg bg-cream-200 px-2 py-1 text-center font-sans text-xs font-semibold text-cocoa-800 shadow-[inset_0_-2px_0_rgba(0,0,0,0.06)] sm:min-w-[7.5rem]">{k}</kbd>
      <span>{children}</span>
    </li>
  );
}
