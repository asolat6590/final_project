"use client";

import { useEffect, useState } from "react";

// Экран вместо упавшей страницы. Чаще всего причина — на секунду пропала связь с базой (Neon),
// поэтому главное действие — «Попробовать снова» (retry заново загружает данные страницы).
export default function ErrorScreen({ error, retry, compact = false }) {
  const [trying, setTrying] = useState(false);

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className={`flex flex-1 items-center justify-center px-4 ${compact ? "py-16" : "py-24"}`}>
      <div className="w-full max-w-md animate-fade-up rounded-[28px] bg-cream-50 p-7 text-center shadow-soft ring-1 ring-cream-300/80">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-apricot-100 text-2xl" aria-hidden="true">
          ⚡
        </div>
        <h1 className="mt-4 font-display text-2xl font-semibold text-cocoa-900">Не удалось загрузить страницу</h1>
        <p className="mt-2 text-sm text-cocoa-600">
          Скорее всего, на секунду пропала связь с сервером базы данных. Ваша корзина и заказы в сохранности — попробуйте ещё раз.
        </p>
        <button
          type="button"
          onClick={() => {
            setTrying(true);
            retry();
            setTimeout(() => setTrying(false), 4000);
          }}
          disabled={trying}
          className="mt-6 h-12 w-full rounded-full bg-sage-700 text-sm font-semibold text-cream-50 shadow-soft transition hover:bg-sage-800 disabled:opacity-60"
        >
          {trying ? "Загружаю…" : "Попробовать снова"}
        </button>
        {error?.digest && <p className="mt-3 text-xs text-cocoa-300">Код ошибки: {error.digest}</p>}
      </div>
    </div>
  );
}
