"use client";

import { useState } from "react";
import { formatUzs } from "@/lib/tools/pricing";

// Кнопка «Оплатить»: просит сервер создать заказ и Stripe Checkout Session и уходит на страницу оплаты.
// Сумму сервер считает сам из корзины в базе; totalUzs здесь — только подпись на кнопке.
export default function PayButton({ totalUzs, disabled = false, label = "Оплатить" }) {
  const [state, setState] = useState({ loading: false, error: "" });

  async function pay() {
    setState({ loading: true, error: "" });
    try {
      const response = await fetch("/api/checkout", { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.url) throw new Error(data.error || "Не удалось открыть оплату");
      window.location.assign(data.url);
    } catch (error) {
      setState({ loading: false, error: error.message });
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={pay}
        disabled={disabled || state.loading}
        className="group flex h-12 w-full items-center justify-center gap-2 rounded-full bg-terracotta-500 text-sm font-semibold text-cream-50 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:bg-terracotta-600 hover:shadow-lift active:translate-y-0 disabled:translate-y-0 disabled:cursor-not-allowed disabled:bg-cream-300 disabled:text-cocoa-500 disabled:shadow-none"
      >
        {state.loading ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-cream-50/40 border-t-cream-50" />
            Открываем оплату…
          </>
        ) : (
          <>
            {label} {formatUzs(totalUzs)}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </>
        )}
      </button>
      {state.error && (
        <p role="alert" className="animate-fade-in rounded-xl bg-terracotta-50 p-3 text-xs text-terracotta-700">
          {state.error}
        </p>
      )}
      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-cocoa-400">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5" aria-hidden="true">
          <rect x="5" y="11" width="14" height="9" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
        Оплата картой через Stripe · тестовый режим
      </p>
    </div>
  );
}
