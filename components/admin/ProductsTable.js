"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { formatUzs } from "@/lib/tools/pricing";
import { Card } from "./ui";
import ProductEditor from "./ProductEditor";

const LOW_STOCK = 10;

// Поиск по названию, бренду и категории; правка цены и остатка в строке;
// «Добавить товар» и «Изменить» открывают окно со всеми полями и фото.
export default function ProductsTable({ products, categories }) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null); // null | "new" | товар
  const [notice, setNotice] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);
  const q = query.trim().toLowerCase();
  const rows = useMemo(
    () =>
      products.filter(
        (p) =>
          (!onlyLow || p.stock < LOW_STOCK) &&
          (!q || `${p.name} ${p.brand} ${p.category.name} ${p.id}`.toLowerCase().includes(q))
      ),
    [products, q, onlyLow]
  );

  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center gap-3 border-b border-cream-200 p-4">
        <label className="relative min-w-60 flex-1">
          <span className="sr-only">Поиск товаров</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cocoa-400" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Название, бренд, категория или id"
            className="h-11 w-full rounded-full border border-cream-300 bg-cream-100 pl-10 pr-4 text-sm outline-none transition focus:border-sage-500 focus:bg-cream-50 focus:ring-4 focus:ring-sage-100"
          />
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-cocoa-600">
          <input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} className="h-4 w-4 accent-sage-700" />
          Только заканчивающиеся
        </label>
        <span className="text-sm text-cocoa-400">{rows.length} из {products.length}</span>
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="ml-auto inline-flex h-11 items-center gap-2 rounded-full bg-sage-700 px-5 text-sm font-semibold text-cream-50 shadow-soft transition hover:bg-sage-800"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Добавить товар
        </button>
      </div>
      {notice && (
        <div role="status" className="flex animate-fade-in items-center justify-between gap-3 border-b border-cream-200 bg-sage-50 px-4 py-2.5 text-sm text-sage-800">
          <span>✓ {notice}</span>
          <button type="button" onClick={() => setNotice("")} className="text-xs text-sage-700 hover:underline">
            Скрыть
          </button>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-cocoa-400">
              <th className="px-4 py-3 font-medium">Товар</th>
              <th className="px-3 py-3 font-medium">Категория</th>
              <th className="px-3 py-3 font-medium">Цена, сум</th>
              <th className="px-3 py-3 font-medium">Со скидкой</th>
              <th className="px-3 py-3 font-medium">Остаток</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-cream-200">
            {rows.map((p) => (
              <ProductRow key={p.id} product={p} onEdit={() => setEditing(p)} />
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="px-4 py-12 text-center text-sm text-cocoa-400">Ничего не нашлось</p>}
      </div>
      {editing && (
        <ProductEditor
          key={editing === "new" ? "new" : editing.id}
          product={editing === "new" ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onDone={(message) => {
            setEditing(null);
            setNotice(message);
          }}
        />
      )}
    </Card>
  );
}

function ProductRow({ product, onEdit }) {
  const router = useRouter();
  const [price, setPrice] = useState(String(product.priceUzs));
  const [stock, setStock] = useState(String(product.stock));
  const [state, setState] = useState({ saving: false, error: "", saved: false });
  const dirty = price !== String(product.priceUzs) || stock !== String(product.stock);

  async function save() {
    setState({ saving: true, error: "", saved: false });
    const body = {};
    if (price !== String(product.priceUzs)) body.priceUzs = Number(price.replace(/\s/g, ""));
    if (stock !== String(product.stock)) body.stock = Number(stock);
    const response = await fetch(`/api/admin/products/${product.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const data = await response?.json().catch(() => ({}));
    if (!response?.ok) {
      setState({ saving: false, error: data?.error || "Не удалось сохранить", saved: false });
      return;
    }
    setPrice(String(data.product.priceUzs));
    setStock(String(data.product.stock));
    setState({ saving: false, error: "", saved: true });
    router.refresh();
    setTimeout(() => setState((s) => ({ ...s, saved: false })), 2000);
  }

  const reset = () => {
    setPrice(String(product.priceUzs));
    setStock(String(product.stock));
    setState({ saving: false, error: "", saved: false });
  };

  const input =
    "h-9 rounded-xl border border-cream-300 bg-cream-100 px-3 tabular-nums outline-none transition focus:border-sage-500 focus:bg-cream-50 focus:ring-4 focus:ring-sage-100";

  return (
    <tr className={`transition ${dirty ? "bg-apricot-100/40" : "hover:bg-cream-100/70"}`}>
      <td className="px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-cream-200">
            <Image src={product.imageUrl} alt="" fill unoptimized className="object-cover" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium text-cocoa-900">{product.name}</p>
            <p className="text-xs text-cocoa-400">
              #{product.id} · {product.brand}
            </p>
          </div>
        </div>
      </td>
      <td className="px-3 py-2.5 text-cocoa-600">
        <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ backgroundColor: product.category.color }} />
        {product.category.name}
      </td>
      <td className="px-3 py-2.5">
        <input
          inputMode="numeric"
          value={price}
          onChange={(e) => setPrice(e.target.value.replace(/[^\d\s]/g, ""))}
          onKeyDown={(e) => e.key === "Enter" && dirty && save()}
          aria-label={`Цена: ${product.name}`}
          className={`${input} w-28`}
        />
        <span className="ml-1 text-xs text-cocoa-400">/ {product.unit}</span>
      </td>
      <td className="px-3 py-2.5 tabular-nums">
        {product.discount ? (
          <span className="text-terracotta-600">
            {formatUzs(product.finalPriceUzs)} <span className="text-xs">−{product.discount.percent}%</span>
          </span>
        ) : (
          <span className="text-cocoa-300">—</span>
        )}
      </td>
      <td className="px-3 py-2.5">
        <input
          inputMode="numeric"
          value={stock}
          onChange={(e) => setStock(e.target.value.replace(/\D/g, ""))}
          onKeyDown={(e) => e.key === "Enter" && dirty && save()}
          aria-label={`Остаток: ${product.name}`}
          className={`${input} w-20 ${Number(stock) < LOW_STOCK ? "border-apricot-300 text-terracotta-700" : ""}`}
        />
        <span className="ml-1 text-xs text-cocoa-400">{product.unit}</span>
      </td>
      <td className="px-4 py-2.5 text-right">
        <div className="flex items-center justify-end gap-2">
          {state.error && <span className="max-w-48 text-xs text-terracotta-700">{state.error}</span>}
          {state.saved && <span className="animate-fade-in text-xs font-medium text-sage-700">Сохранено ✓</span>}
          {!dirty && !state.saved && (
            <button
              type="button"
              onClick={onEdit}
              className="rounded-full px-3 py-1.5 text-xs font-medium text-sage-700 transition hover:bg-sage-50"
            >
              Изменить
            </button>
          )}
          {dirty && (
            <>
              <button type="button" onClick={reset} className="rounded-full px-3 py-1.5 text-xs text-cocoa-500 transition hover:bg-cream-200">
                Отмена
              </button>
              <button
                type="button"
                onClick={save}
                disabled={state.saving}
                className="animate-fade-in rounded-full bg-sage-700 px-4 py-1.5 text-xs font-semibold text-cream-50 transition hover:bg-sage-800 disabled:opacity-60"
              >
                {state.saving ? "…" : "Сохранить"}
              </button>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}
