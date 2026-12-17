"use client";

// Плавающий чат с ИИ-помощником покупателя (POST /api/agent/shopper).
// История — в sessionStorage (живёт, пока открыта вкладка), отправляем последние 10 сообщений.

import { Fragment, useEffect, useRef, useState } from "react";
import { formatQuantity } from "@/lib/tools/pricing";
import { useCart } from "./CartProvider";

const STORAGE_KEY = "bz_shopper_chat";
const MAX_HISTORY = 10;

const SUGGESTIONS = [
  "Собери продукты на плов на 4 человека до 250 000 сум",
  "Где лежит шоколад Milka?",
  "Какие сейчас скидки?",
  "Сколько стоит доставка?",
];

// Плашки под ответом: что помощник сделал с корзиной и где искать товар.
function chipsFrom(actions = []) {
  const chips = [];
  for (const a of actions) {
    const name = a.product?.name ?? `товар #${a.product?.id ?? a.args?.product_id}`;
    if (a.tool === "add_to_cart") {
      chips.push(
        a.ok
          ? { tone: "success", text: `Добавлено в корзину: ${name} × ${formatQuantity(a.quantity, a.unit ?? "")}`.trim() }
          : { tone: "error", text: `Не добавлено: ${a.error ?? name}` }
      );
    } else if (a.tool === "remove_from_cart" && a.ok && a.cartChanged) {
      chips.push({ tone: "neutral", text: `Убрано из корзины: ${name}` });
    } else if (a.tool === "locate_product" && a.ok && a.location) {
      chips.push({ tone: "info", text: `${a.location.name}: ${a.location.hint}` });
    }
  }
  return chips;
}

// Минимальная разметка: **жирный** и переносы строк.
function MessageText({ text }) {
  return text.split("\n").map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {line.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
        part.startsWith("**") && part.endsWith("**") ? <strong key={j}>{part.slice(2, -2)}</strong> : part
      )}
    </Fragment>
  ));
}

const CHIP_STYLES = {
  success: "bg-sage-50 text-sage-800 ring-sage-200",
  error: "bg-red-50 text-red-700 ring-red-200",
  info: "bg-sky-50 text-sky-800 ring-sky-200",
  neutral: "bg-cream-200 text-cocoa-700 ring-cream-300",
};

export default function ShopperChat() {
  const { refreshCart, highlightProducts, guideTo } = useCart();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [restored, setRestored] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  // Восстановить историю вкладки (после монтирования — sessionStorage есть только в браузере).
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]");
      if (Array.isArray(saved)) setMessages(saved.slice(-MAX_HISTORY));
    } catch {
      // повреждённая история — начинаем заново
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (restored) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-MAX_HISTORY)));
  }, [messages, restored]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  async function send(text) {
    const message = text.trim();
    if (!message || busy) return;

    const history = messages.slice(-MAX_HISTORY).map(({ role, text }) => ({ role, text }));
    setMessages((m) => [...m, { role: "user", text: message }].slice(-MAX_HISTORY));
    setInput("");
    setBusy(true);

    try {
      const res = await fetch("/api/agent/shopper", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Помощник временно недоступен");

      const actions = data.actions ?? [];
      setMessages((m) =>
        [...m, { role: "assistant", text: data.reply, chips: chipsFrom(actions) }].slice(-MAX_HISTORY)
      );
      if (data.cartChanged) await refreshCart();

      // Подсветить в каталоге товары, которые помощник положил в корзину или показал на полке.
      const ids = actions
        .filter((a) => a.ok && ["add_to_cart", "locate_product", "get_product"].includes(a.tool))
        .flatMap((a) => a.productIds ?? []);
      if (ids.length) highlightProducts(ids);
      // В 3D-зале: что помощник нашёл на полке (locate_product) или положил в корзину — подсветить и проводить.
      const guideIds = actions
        .filter((a) => a.ok && ["add_to_cart", "locate_product"].includes(a.tool))
        .flatMap((a) => a.productIds ?? []);
      if (guideIds.length) guideTo(guideIds);
    } catch (error) {
      setMessages((m) => [...m, { role: "assistant", text: error.message, error: true }].slice(-MAX_HISTORY));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Открыть чат с помощником"
          className="group fixed bottom-5 right-5 z-40 flex animate-fade-up items-center gap-2 rounded-full bg-cocoa-800 py-3 pl-4 pr-5 text-sm font-semibold text-cream-50 shadow-float transition duration-300 hover:-translate-y-0.5 hover:bg-cocoa-900"
        >
          <span className="transition-transform duration-300 group-hover:-rotate-12">
            <ChatIcon />
          </span>
          Помощник
        </button>
      )}

      {open && (
        <section
          aria-label="Чат с помощником покупателя"
          className="fixed inset-0 z-40 flex origin-bottom-right animate-slide-up flex-col overflow-hidden bg-cream-50 sm:inset-auto sm:bottom-5 sm:right-5 sm:h-[600px] sm:max-h-[calc(100vh-6rem)] sm:w-[400px] sm:rounded-[28px] sm:shadow-lift sm:ring-1 sm:ring-cream-300"
        >
          <header className="flex items-center justify-between border-b border-cream-300/70 bg-sage-50 px-4 py-3 paper-grain">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sage-700 text-cream-50">
                <ChatIcon />
              </span>
              <div>
                <p className="font-display text-base font-semibold text-cocoa-900">
                  Помощник <span className="italic text-terracotta-500">Bazaar3D</span>
                </p>
                <p className="text-xs text-cocoa-500">Найдёт продукты и соберёт корзину</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  className="rounded-full px-2.5 py-1 text-xs text-cocoa-500 transition hover:bg-cream-200"
                >
                  Очистить
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Свернуть чат"
                className="flex h-9 w-9 items-center justify-center rounded-full text-xl text-cocoa-500 transition hover:bg-cream-200"
              >
                ×
              </button>
            </div>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
            {messages.length === 0 && (
              <div className="space-y-3">
                <div className="max-w-[85%] rounded-[20px] rounded-tl-md bg-cream-200 px-4 py-2.5 text-sm text-cocoa-800">
                  Ассалому алейкум! Я помогу найти продукты, подскажу, где они лежат, и соберу корзину под блюдо и бюджет.
                  Можно писать по-русски или по-узбекски.
                </div>
                <div className="flex flex-wrap gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => send(s)}
                      className="rounded-full bg-cream-50 px-3 py-1.5 text-left text-xs font-medium text-sage-800 ring-1 ring-sage-200 transition hover:bg-sage-50"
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
                  <div className="max-w-[85%] animate-fade-up rounded-[20px] rounded-tr-md bg-sage-700 px-4 py-2.5 text-sm text-cream-50">
                    {m.text}
                  </div>
                </div>
              ) : (
                <div key={i} className="space-y-1.5">
                  <div
                    className={`max-w-[90%] animate-fade-up rounded-[20px] rounded-tl-md px-4 py-2.5 text-sm leading-relaxed ${
                      m.error ? "bg-red-50 text-red-700" : "bg-cream-200 text-cocoa-800"
                    }`}
                  >
                    <MessageText text={m.text} />
                  </div>
                  {m.chips?.length > 0 && (
                    <div className="flex max-w-[90%] flex-wrap gap-1.5">
                      {m.chips.map((chip, j) => (
                        <span
                          key={j}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ${CHIP_STYLES[chip.tone]}`}
                        >
                          {chip.text}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )
            )}

            {busy && (
              <div className="flex w-fit items-center gap-1.5 rounded-[20px] rounded-tl-md bg-cream-200 px-4 py-3" aria-label="Помощник печатает">
                {[0, 150, 300].map((d) => (
                  <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-cocoa-300" style={{ animationDelay: `${d}ms` }} />
                ))}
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
              placeholder="Спросите о продуктах…"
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
      )}
    </>
  );
}

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
      <path d="M8.5 11h.01M12 11h.01M15.5 11h.01" />
    </svg>
  );
}
