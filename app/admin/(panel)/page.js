import { Suspense } from "react";
import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-auth";
import {
  getLowStock,
  getSalesByCategory,
  getSalesByDay,
  getSalesSummary,
  getTopProducts,
  tashkentDayStart,
} from "@/lib/tools/stats";
import { formatUzs } from "@/lib/tools/pricing";
import { plural } from "@/lib/plural";
import { CategoryChart, RevenueChart, TopProductsChart } from "@/components/admin/Charts";
import { Card, CardTitle, PageTitle, Skeleton } from "@/components/admin/ui";

const LOW_STOCK = 10;

export default function OverviewPage() {
  return (
    <>
      <PageTitle title="Обзор" accent="продаж">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-cocoa-500">Оплаченные заказы · время Ташкента</span>
          <Link
            href="/admin/assistant"
            className="rounded-full bg-sage-700 px-4 py-2 text-sm font-semibold text-cream-50 shadow-soft transition hover:-translate-y-0.5 hover:bg-sage-800"
          >
            Спросить ИИ-аналитика →
          </Link>
        </div>
      </PageTitle>
      <Suspense fallback={<OverviewSkeleton />}>
        <Overview />
      </Suspense>
    </>
  );
}

async function Overview() {
  await requireAdminPage();
  const from30 = tashkentDayStart(-29);
  const [today, week, month, byDay, top, categories, lowStock] = await Promise.all([
    getSalesSummary(tashkentDayStart(0)),
    getSalesSummary(tashkentDayStart(-6)),
    getSalesSummary(from30),
    getSalesByDay(30),
    getTopProducts(10, from30),
    getSalesByCategory(from30),
    getLowStock(LOW_STOCK),
  ]);

  const cards = [
    { label: "Выручка сегодня", value: formatUzs(today.revenueUzs), hint: `${today.orders} ${plural(today.orders, ["заказ", "заказа", "заказов"])}`, tone: "sage" },
    { label: "Выручка за 7 дней", value: formatUzs(week.revenueUzs), hint: `${week.orders} ${plural(week.orders, ["заказ", "заказа", "заказов"])}`, tone: "apricot" },
    { label: "Заказов за 30 дней", value: month.orders.toLocaleString("ru-RU"), hint: `на ${formatUzs(month.revenueUzs)}`, tone: "cream" },
    { label: "Средний чек", value: formatUzs(month.avgCheckUzs), hint: "за 30 дней", tone: "terracotta" },
  ];
  const tones = {
    sage: "bg-sage-700 text-cream-50 [&_.hint]:text-sage-100",
    apricot: "bg-apricot-100 text-cocoa-900 [&_.hint]:text-cocoa-500",
    cream: "bg-cream-50 text-cocoa-900 ring-1 ring-cream-300/80 [&_.hint]:text-cocoa-500",
    terracotta: "bg-terracotta-50 text-cocoa-900 [&_.hint]:text-cocoa-500",
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((c, i) => (
          <div
            key={c.label}
            className={`animate-fade-up rounded-[22px] p-5 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:shadow-lift ${tones[c.tone]}`}
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <p className="text-sm opacity-80">{c.label}</p>
            <p className="mt-2 font-display text-2xl font-semibold tabular-nums sm:text-[28px]">{c.value}</p>
            <p className="hint mt-1 text-xs">{c.hint}</p>
          </div>
        ))}
      </div>

      <Card className="animate-fade-up" >
        <CardTitle hint="последние 30 дней">Выручка по дням</CardTitle>
        <RevenueChart data={byDay} />
      </Card>

      <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardTitle hint="по выручке за 30 дней">Топ-10 товаров</CardTitle>
          {top.length ? <TopProductsChart data={top} /> : <Empty text="Продаж пока нет" />}
        </Card>
        <Card>
          <CardTitle hint="каждая категория — свой ряд зала">По категориям</CardTitle>
          <CategoryChart data={categories} />
        </Card>
      </div>

      <Card>
        <CardTitle hint={`меньше ${LOW_STOCK} на складе`}>Заканчиваются</CardTitle>
        {lowStock.length === 0 ? (
          <Empty text={`Всех товаров на складе ${LOW_STOCK} и больше`} />
        ) : (
          <ul className="divide-y divide-cream-200">
            {lowStock.map((p) => (
              <li key={p.productId} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span>
                  <span className="font-medium text-cocoa-900">{p.name}</span>
                  <span className="ml-2 text-cocoa-400">
                    {p.category} · ряд {p.aisle}, полка {p.shelf}, место {p.slot}
                  </span>
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${p.stock === 0 ? "bg-terracotta-500 text-cream-50" : "bg-apricot-100 text-terracotta-700"}`}>
                  {p.stock === 0 ? "нет в наличии" : `${p.stock} ${p.unit}`}
                </span>
              </li>
            ))}
          </ul>
        )}
        <Link href="/admin/products" className="mt-3 inline-block text-sm font-medium text-sage-700 hover:underline">
          Пополнить остатки →
        </Link>
      </Card>
    </div>
  );
}

function Empty({ text }) {
  return <p className="rounded-2xl border border-dashed border-cream-300 px-4 py-8 text-center text-sm text-cocoa-400">{text}</p>;
}

function OverviewSkeleton() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-80" />
      <div className="grid gap-5 xl:grid-cols-2">
        <Skeleton className="h-96" />
        <Skeleton className="h-96" />
      </div>
    </div>
  );
}
