"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { applyDiscount, formatUzs } from "@/lib/tools/pricing";
import { Card, CardTitle, StatusBadge, formatDateTime } from "./ui";

// <input type="datetime-local"> работает в местном времени браузера — переводим туда и обратно.
const toLocalInput = (iso) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocalInput = (value) => (value ? new Date(value).toISOString() : undefined);
const inDays = (days) => toLocalInput(new Date(Date.now() + days * 86_400_000).toISOString());

async function send(url, method, body) {
  const response = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  const data = await response?.json().catch(() => ({}));
  if (!response?.ok) throw new Error(data?.error || "Не удалось сохранить");
  return data;
}

const field =
  "h-10 w-full rounded-xl border border-cream-300 bg-cream-100 px-3 text-sm outline-none transition focus:border-sage-500 focus:bg-cream-50 focus:ring-4 focus:ring-sage-100";

export default function DiscountsManager({ discounts, products }) {
  const [filter, setFilter] = useState("current");
  const shown = discounts.filter((d) => (filter === "current" ? d.status !== "ended" : filter === "ended" ? d.status === "ended" : true));
  const counts = {
    current: discounts.filter((d) => d.status !== "ended").length,
    ended: discounts.filter((d) => d.status === "ended").length,
    all: discounts.length,
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
      <CreateDiscount products={products} />
      <Card className="p-0">
        <div className="flex flex-wrap gap-1.5 border-b border-cream-200 p-4">
          {[
            ["current", "Действующие и запланированные"],
            ["ended", "Выключенные"],
            ["all", "Все"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-full px-3.5 py-1.5 text-sm transition ${
                filter === key ? "bg-cocoa-800 text-cream-50" : "text-cocoa-600 ring-1 ring-cream-300 hover:bg-cream-200"
              }`}
            >
              {label} <span className="opacity-60">{counts[key]}</span>
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <p className="px-4 py-12 text-center text-sm text-cocoa-400">Здесь пока пусто</p>
        ) : (
          <ul className="divide-y divide-cream-200">
            {shown.map((d) => (
              <DiscountRow key={`${d.id}-${d.percent}-${d.endsAt}-${d.title}`} discount={d} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function CreateDiscount({ products }) {
  const router = useRouter();
  const [form, setForm] = useState({ productId: "", percent: "15", title: "", startsAt: "", endsAt: inDays(7) });
  const [state, setState] = useState({ saving: false, error: "", done: "" });
  const product = products.find((p) => String(p.id) === form.productId);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(event) {
    event.preventDefault();
    setState({ saving: true, error: "", done: "" });
    try {
      const { discount } = await send("/api/admin/discounts", "POST", {
        productId: Number(form.productId),
        percent: Number(form.percent),
        title: form.title,
        startsAt: fromLocalInput(form.startsAt),
        endsAt: fromLocalInput(form.endsAt),
      });
      setState({ saving: false, error: "", done: `Скидка −${discount.percent}% на «${discount.productName}» создана` });
      setForm({ productId: "", percent: "15", title: "", startsAt: "", endsAt: inDays(7) });
      router.refresh();
    } catch (error) {
      setState({ saving: false, error: error.message, done: "" });
    }
  }

  return (
    <Card className="h-fit xl:sticky xl:top-6">
      <CardTitle>Новая скидка</CardTitle>
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm">
          <span className="mb-1 block text-cocoa-600">Товар</span>
          <select required value={form.productId} onChange={set("productId")} className={field}>
            <option value="">Выберите товар…</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {formatUzs(p.priceUzs)}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-[96px_1fr] gap-3">
          <label className="block text-sm">
            <span className="mb-1 block text-cocoa-600">Скидка, %</span>
            <input required type="number" min="1" max="90" value={form.percent} onChange={set("percent")} className={field} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-cocoa-600">Название</span>
            <input value={form.title} onChange={set("title")} maxLength={120} placeholder="Неделя сладостей" className={field} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="mb-1 block text-cocoa-600">Начало</span>
            <input type="datetime-local" value={form.startsAt} onChange={set("startsAt")} className={field} />
            <span className="mt-0.5 block text-[11px] text-cocoa-400">пусто — сразу</span>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-cocoa-600">Конец</span>
            <input required type="datetime-local" value={form.endsAt} onChange={set("endsAt")} className={field} />
          </label>
        </div>
        {product && Number(form.percent) > 0 && (
          <p className="animate-fade-in rounded-xl bg-sage-50 px-3 py-2 text-sm text-sage-800">
            {formatUzs(product.priceUzs)} → <b>{formatUzs(applyDiscount(product.priceUzs, Number(form.percent)))}</b>
          </p>
        )}
        {state.error && <p className="rounded-xl bg-terracotta-50 p-3 text-sm text-terracotta-700">{state.error}</p>}
        {state.done && <p className="animate-fade-in rounded-xl bg-sage-100 p-3 text-sm text-sage-800">{state.done}</p>}
        <button
          type="submit"
          disabled={state.saving}
          className="h-11 w-full rounded-full bg-terracotta-500 text-sm font-semibold text-cream-50 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:bg-terracotta-600 disabled:opacity-60"
        >
          {state.saving ? "Создаём…" : "Создать скидку"}
        </button>
      </form>
    </Card>
  );
}

function DiscountRow({ discount }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ percent: String(discount.percent), title: discount.title, endsAt: toLocalInput(discount.endsAt) });
  const [state, setState] = useState({ busy: false, error: "" });
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function run(action) {
    setState({ busy: true, error: "" });
    try {
      await action();
      setEditing(false);
      setState({ busy: false, error: "" });
      router.refresh();
    } catch (error) {
      setState({ busy: false, error: error.message });
    }
  }

  const save = () =>
    run(() =>
      send(`/api/admin/discounts/${discount.id}`, "PATCH", {
        percent: Number(form.percent),
        title: form.title,
        endsAt: fromLocalInput(form.endsAt),
      })
    );
  const disable = () => {
    if (window.confirm(`Выключить скидку −${discount.percent}% на «${discount.productName}»?`)) {
      run(() => send(`/api/admin/discounts/${discount.id}`, "DELETE"));
    }
  };

  return (
    <li className={`px-4 py-3.5 transition ${discount.status === "ended" ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 -rotate-6 items-center justify-center rounded-full bg-terracotta-500 font-display text-sm font-semibold italic text-cream-50">
          −{discount.percent}%
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium text-cocoa-900">
            {discount.productName}
            {discount.title && <span className="ml-2 font-normal text-cocoa-400">«{discount.title}»</span>}
          </p>
          <p className="text-xs text-cocoa-500">
            {formatUzs(discount.priceUzs)} → {formatUzs(applyDiscount(discount.priceUzs, discount.percent))} ·{" "}
            {formatDateTime(discount.startsAt)} — {formatDateTime(discount.endsAt)}
          </p>
        </div>
        <StatusBadge status={discount.status} />
        {discount.status !== "ended" && !editing && (
          <div className="flex gap-1.5">
            <button type="button" onClick={() => setEditing(true)} className="rounded-full px-3 py-1.5 text-xs font-medium text-cocoa-600 ring-1 ring-cream-300 transition hover:bg-cream-200">
              Изменить
            </button>
            <button
              type="button"
              onClick={disable}
              disabled={state.busy}
              className="rounded-full px-3 py-1.5 text-xs font-medium text-terracotta-700 ring-1 ring-terracotta-100 transition hover:bg-terracotta-50 disabled:opacity-60"
            >
              Выключить
            </button>
          </div>
        )}
      </div>
      {editing && (
        <div className="mt-3 grid animate-fade-in gap-2 rounded-2xl bg-cream-100 p-3 sm:grid-cols-[90px_1fr_200px_auto]">
          <input type="number" min="1" max="90" value={form.percent} onChange={set("percent")} aria-label="Скидка, %" className={field} />
          <input value={form.title} onChange={set("title")} maxLength={120} aria-label="Название" placeholder="Название" className={field} />
          <input type="datetime-local" value={form.endsAt} onChange={set("endsAt")} aria-label="Конец" className={field} />
          <div className="flex gap-1.5">
            <button type="button" onClick={() => setEditing(false)} className="rounded-full px-3 text-xs text-cocoa-500 hover:bg-cream-200">
              Отмена
            </button>
            <button type="button" onClick={save} disabled={state.busy} className="rounded-full bg-sage-700 px-4 text-xs font-semibold text-cream-50 hover:bg-sage-800 disabled:opacity-60">
              {state.busy ? "…" : "Сохранить"}
            </button>
          </div>
        </div>
      )}
      {state.error && <p className="mt-2 text-xs text-terracotta-700">{state.error}</p>}
    </li>
  );
}
