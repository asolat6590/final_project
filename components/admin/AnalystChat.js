"use client";

// Чат с ИИ-аналитиком владельца (POST /api/agent/analyst).
// История — в sessionStorage, отправляем последние 10 сообщений. Если аналитик изменил магазин
// (скидка, остаток) — показываем плашку и обновляем данные страниц админки.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ChatText from "@/components/ChatText";

const STORAGE_KEY = "bz_analyst_chat";
const MAX_HISTORY = 10;

const SUGGESTIONS = [
  "Как прошла неделя по сравнению с прошлой?",
  "Что скоро закончится и сколько докупить?",
  "Какие товары продаются хуже всего за месяц?",
  "Какой отдел приносит больше всего выручки?",
  "Какой был лучший день за последние 2 недели?",
  "Посоветуй, на что сделать скидку на выходные",
];

const TOOL_LABELS = {
  get_sales_summary: "итоги продаж",
  get_sales_by_day: "продажи по дням",
  get_top_products: "топ товаров",
  get_sales_by_category: "отделы",
  get_stock_forecast: "остатки",
  search_products: "каталог",
  list_discounts: "скидки",
  list_orders: "заказы",
};

// Плашки под ответом: какие данные смотрел аналитик и что изменил.
function chipsFrom(actions = []) {
  const chips = [];
  const looked = [...new Set(actions.filter((a) => a.ok && TOOL_LABELS[a.tool]).map((a) => TOOL_LABELS[a.tool]))];
  if (looked.length) chips.push({ tone: "neutral", text: `Данные: ${looked.join(", ")}` });
  for (const a of actions) {
    if (a.changed && a.ok) chips.push({ tone: "success", text: a.text });
    else if (["create_discount", "disable_discount", "set_stock"].includes(a.tool) && !a.ok && !a.needsConfirmation) {
      chips.push({ tone: "error", text: `Не выполнено: ${a.error}` });
    }
  }
  return chips;
}

const CHIP_STYLES = {
  success: "bg-sage-50 text-sage-800 ring-sage-200",
  error: "bg-red-50 text-red-700 ring-red-200",
  neutral: "bg-cream-200 text-cocoa-600 ring-cream-300",
};

export default function AnalystChat() {
  const router = useRouter();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [restored, setRestored] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]");
      if (Array.isArray(saved)) setMessages(saved.slice(-MAX_HISTORY));
    } catch {
      // повреждённая история — начинаем заново
    }
    setRestored(true);
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (restored) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-MAX_HISTORY)));
  }, [messages, restored]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  async function send(text) {
    const message = text.trim();
    if (!message || busy) return;

    const history = messages.slice(-MAX_HISTORY).map(({ role, text }) => ({ role, text }));
    setMessages((m) => [...m, { role: "user", text: message }].slice(-MAX_HISTORY));
    setInput("");
    setBusy(true);

    try {
      const res = await fetch("/api/agent/analyst", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        router.push("/admin/login");
        return;
      }
      if (!res.ok) throw new Error(data.error || "Аналитик временно недоступен");
      setMessages((m) => [...m, { role: "assistant", text: data.reply, chips: chipsFrom(data.actions) }].slice(-MAX_HISTORY));
      if (data.changed) router.refresh();
    } catch (error) {
      setMessages((m) => [...m, { role: "assistant", text: error.message, error: true }].slice(-MAX_HISTORY));
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  return (
    <section className="flex h-[calc(100dvh-11rem)] min-h-[480px] flex-col overflow-hidden rounded-[22px] bg-cream-50 shadow-soft ring-1 ring-cream-300/80 lg:h-[calc(100dvh-9.5rem)]">
      <header className="flex items-center justify-between gap-3 border-b border-cream-300/70 bg-sage-50 px-5 py-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sage-700 text-cream-50">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
              <path d="M4 19V9m6 10V5m6 14v-7m4 7H3" />
            </svg>
          </span>
          <div>
            <p className="font-display text-base font-semibold text-cocoa-900">ИИ-аналитик</p>
            <p className="text-xs text-cocoa-500">Отвечает по данным продаж и склада. Изменения — только после вашего «да»</p>
          </div>
        </div>
        {messages.length > 0 && (
          <button type="button" onClick={() => setMessages([])} className="rounded-full px-3 py-1.5 text-xs text-cocoa-500 transition hover:bg-cream-200">
            Новый разговор
          </button>
        )}
      </header>

      <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto px-5 py-5" aria-live="polite">
        {messages.length === 0 && (
          <div className="mx-auto max-w-2xl space-y-4 pt-4">
            <div className="rounded-[20px] rounded-tl-md bg-cream-200 px-4 py-3 text-sm leading-relaxed text-cocoa-800">
              Здравствуйте! Я смотрю продажи, заказы, остатки и скидки магазина и отвечаю цифрами из базы. Могу сравнить периоды,
              найти, что заканчивается, и предложить скидку. Если попросите, сам создам или выключу скидку и обновлю остаток,
              но только после вашего подтверждения.
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="rounded-2xl bg-cream-50 px-4 py-3 text-left text-sm font-medium text-sage-800 ring-1 ring-sage-200 transition hover:-translate-y-0.5 hover:bg-sage-50"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex justify-end">
              <div className="max-w-[80%] animate-fade-up rounded-[20px] rounded-tr-md bg-sage-700 px-4 py-2.5 text-sm text-cream-50">{m.text}</div>
            </div>
          ) : (
            <div key={i} className="space-y-1.5">
              <div
                className={`max-w-[85%] animate-fade-up rounded-[20px] rounded-tl-md px-4 py-3 text-sm leading-relaxed ${
                  m.error ? "bg-red-50 text-red-700" : "bg-cream-200 text-cocoa-800"
                }`}
              >
                <ChatText text={m.text} />
              </div>
              {m.chips?.length > 0 && (
                <div className="flex max-w-[85%] flex-wrap gap-1.5">
                  {m.chips.map((chip, j) => (
                    <span key={j} className={`rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ${CHIP_STYLES[chip.tone]}`}>
                      {chip.text}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )
        )}

        {busy && (
          <div className="flex w-fit items-center gap-2 rounded-[20px] rounded-tl-md bg-cream-200 px-4 py-3 text-xs text-cocoa-500" aria-label="Аналитик думает">
            {[0, 150, 300].map((d) => (
              <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-cocoa-300" style={{ animationDelay: `${d}ms` }} />
            ))}
            <span className="ml-1">смотрю данные…</span>
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="flex items-center gap-2 border-t border-cream-200 p-3"
      >
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Спросите о продажах, остатках, скидках…"
          maxLength={2000}
          className="h-11 flex-1 rounded-full bg-cream-200 px-4 text-sm text-cocoa-900 outline-none transition placeholder:text-cocoa-400 focus:bg-cream-50 focus:ring-2 focus:ring-sage-500"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          aria-label="Отправить"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-sage-700 text-cream-50 transition hover:bg-sage-800 active:scale-90 disabled:bg-cream-300 disabled:text-cocoa-400"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      </form>
    </section>
  );
}
