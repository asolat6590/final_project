"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

// Поиск по каталогу: обновляет ?q= в адресе с небольшой задержкой, сохраняя остальные фильтры.
export default function SearchBox({ initialQuery = "", params = {} }) {
  const [value, setValue] = useState(initialQuery);
  const router = useRouter();
  const [pushed, setPushed] = useState(initialQuery); // последний запрос, который мы сами записали в адрес
  const [prevInitial, setPrevInitial] = useState(initialQuery);
  const { category = "", tag = "" } = params;

  // Запрос сменился не из этого поля (например, «Сбросить фильтры») — показываем его.
  if (initialQuery !== prevInitial) {
    setPrevInitial(initialQuery);
    if (initialQuery !== pushed) {
      setPushed(initialQuery);
      setValue(initialQuery);
    }
  }

  useEffect(() => {
    const q = value.trim();
    if (q === pushed) return;
    const timer = setTimeout(() => {
      setPushed(q);
      const query = new URLSearchParams();
      if (category) query.set("category", category);
      if (tag) query.set("tag", tag);
      if (q) query.set("q", q);
      const qs = query.toString();
      router.replace(qs ? `/catalog?${qs}` : "/catalog", { scroll: false });
    }, 300);
    return () => clearTimeout(timer);
  }, [value, pushed, category, tag, router]);

  return (
    <label className="relative block w-full">
      <span className="sr-only">Поиск товаров</span>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-cocoa-400" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" strokeLinecap="round" />
      </svg>
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Найти продукты: молоко, рис, курага…"
        className="h-14 w-full rounded-full border border-cream-300 bg-cream-50 pl-12 pr-5 text-[15px] text-cocoa-900 shadow-lift outline-none transition duration-300 placeholder:text-cocoa-400 focus:border-sage-500 focus:ring-4 focus:ring-sage-100"
      />
    </label>
  );
}
