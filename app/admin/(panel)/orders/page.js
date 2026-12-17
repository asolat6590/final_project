import { Suspense } from "react";
import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-auth";
import { listOrders } from "@/lib/tools/admin";
import { formatQuantity, formatUzs } from "@/lib/tools/pricing";
import { plural } from "@/lib/plural";
import { Card, PageTitle, Skeleton, StatusBadge, formatDateTime } from "@/components/admin/ui";

const PAGE_SIZE = 25;
const FILTERS = [
  ["", "Все"],
  ["paid", "Оплачены"],
  ["pending", "Ждут оплаты"],
  ["cancelled", "Отменены"],
];

export default function AdminOrdersPage({ searchParams }) {
  return (
    <>
      <PageTitle title="Заказы" accent="покупателей" />
      <Suspense fallback={<Skeleton className="h-[600px]" />}>
        <Orders searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function href({ status, q, page }) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/admin/orders?${qs}` : "/admin/orders";
}

async function Orders({ searchParams }) {
  await requireAdminPage();
  const params = await searchParams;
  const one = (v) => (Array.isArray(v) ? v[0] : v) || "";
  const status = FILTERS.some(([key]) => key === one(params.status)) ? one(params.status) : "";
  const q = one(params.q).replace(/\D/g, "");
  const page = Math.max(Number.parseInt(one(params.page), 10) || 1, 1);
  const { total, orders } = await listOrders({ status, search: q, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  const pages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center gap-3 border-b border-cream-200 p-4">
        <nav className="flex flex-wrap gap-1.5" aria-label="Статус заказа">
          {FILTERS.map(([key, label]) => (
            <Link
              key={key || "all"}
              href={href({ status: key, q })}
              className={`rounded-full px-3.5 py-1.5 text-sm transition ${
                status === key ? "bg-cocoa-800 text-cream-50" : "text-cocoa-600 ring-1 ring-cream-300 hover:bg-cream-200"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
        <form action="/admin/orders" className="ml-auto flex gap-2">
          {status && <input type="hidden" name="status" value={status} />}
          <input
            name="q"
            inputMode="numeric"
            defaultValue={q}
            placeholder="№ заказа"
            className="h-9 w-32 rounded-full border border-cream-300 bg-cream-100 px-4 text-sm outline-none transition focus:border-sage-500 focus:bg-cream-50 focus:ring-4 focus:ring-sage-100"
          />
          <button className="rounded-full bg-sage-700 px-4 text-sm font-semibold text-cream-50 hover:bg-sage-800">Найти</button>
        </form>
      </div>

      {orders.length === 0 ? (
        <p className="px-4 py-14 text-center text-sm text-cocoa-400">Заказов не найдено</p>
      ) : (
        <ul className="divide-y divide-cream-200">
          {orders.map((o) => (
            <li key={o.id}>
              <details className="group">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 transition hover:bg-cream-100/70 [&::-webkit-details-marker]:hidden">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 text-cocoa-400 transition-transform duration-300 group-open:rotate-90" aria-hidden="true">
                    <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span className="w-20 font-display text-base font-semibold text-cocoa-900">№ {o.id}</span>
                  <StatusBadge status={o.status} />
                  <span className="text-sm text-cocoa-500">{formatDateTime(o.paidAt || o.createdAt)}</span>
                  <span className="text-sm text-cocoa-400">
                    {o.items.length} {plural(o.items.length, ["позиция", "позиции", "позиций"])}
                    {o.viaStripe && " · Stripe"}
                  </span>
                  <span className="ml-auto font-semibold tabular-nums text-cocoa-900">{formatUzs(o.totalUzs)}</span>
                </summary>
                <div className="animate-fade-in bg-cream-100/60 px-4 pb-4 pl-12 pt-1">
                  <table className="w-full text-sm">
                    <tbody>
                      {o.items.map((i, n) => (
                        <tr key={n} className="border-b border-cream-200/70 last:border-0">
                          <td className="py-1.5 text-cocoa-800">{i.name}</td>
                          <td className="py-1.5 text-cocoa-500 tabular-nums">
                            {formatQuantity(i.quantity, i.unit)} × {formatUzs(i.unitPriceUzs)}
                            {i.discountPercent > 0 && <span className="ml-1.5 text-terracotta-600">−{i.discountPercent}%</span>}
                          </td>
                          <td className="py-1.5 text-right font-medium tabular-nums text-cocoa-900">{formatUzs(i.lineTotalUzs)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-2 text-xs text-cocoa-400">
                    Создан {formatDateTime(o.createdAt)}
                    {o.paidAt && ` · оплачен ${formatDateTime(o.paidAt)}`}
                  </p>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center justify-between border-t border-cream-200 px-4 py-3 text-sm text-cocoa-500">
        <span>
          {total} {plural(total, ["заказ", "заказа", "заказов"])}
        </span>
        {pages > 1 && (
          <div className="flex items-center gap-2">
            {page > 1 && (
              <Link href={href({ status, q, page: page - 1 })} className="rounded-full px-3 py-1 ring-1 ring-cream-300 hover:bg-cream-200">
                ← Назад
              </Link>
            )}
            <span>
              {page} / {pages}
            </span>
            {page < pages && (
              <Link href={href({ status, q, page: page + 1 })} className="rounded-full px-3 py-1 ring-1 ring-cream-300 hover:bg-cream-200">
                Дальше →
              </Link>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
