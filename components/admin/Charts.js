"use client";

import {
  Area,
  ComposedChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatUzs } from "@/lib/tools/pricing";

// Цвета темы (те же, что в globals.css).
const C = {
  sage: "#63804f",
  sageLight: "#d0dcbd",
  terracotta: "#c8623e",
  apricot: "#eca45e",
  cocoa: "#7b6554",
  grid: "#eadcc3",
  text: "#9c8673",
};

const AXIS = { fontSize: 12, fill: C.text };
const shortSum = (v) =>
  v >= 1_000_000 ? `${(v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1).replace(".", ",")}\u00a0млн` : v >= 1000 ? `${Math.round(v / 1000)}\u00a0тыс` : String(v);
const dayLabel = (iso) => {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"][m - 1]}`;
};

function TooltipBox({ title, rows }) {
  return (
    <div className="rounded-2xl bg-cocoa-900/95 px-3.5 py-2.5 text-xs text-cream-50 shadow-lift">
      <p className="mb-1 font-semibold">{title}</p>
      {rows.map(([label, value]) => (
        <p key={label} className="flex justify-between gap-4 tabular-nums">
          <span className="text-cream-300">{label}</span>
          <span>{value}</span>
        </p>
      ))}
    </div>
  );
}

/** Линия выручки по дням с мягкой заливкой. data: [{ date, revenueUzs, orders }] */
export function RevenueChart({ data }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={C.sage} stopOpacity={0.28} />
              <stop offset="100%" stopColor={C.sage} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={C.grid} strokeDasharray="3 6" vertical={false} />
          <XAxis dataKey="date" tickFormatter={dayLabel} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tickFormatter={shortSum} tick={AXIS} tickLine={false} axisLine={false} width={68} />
          <Tooltip
            cursor={{ stroke: C.apricot, strokeWidth: 1.5, strokeDasharray: "4 4" }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <TooltipBox
                  title={dayLabel(payload[0].payload.date)}
                  rows={[
                    ["Выручка", formatUzs(payload[0].payload.revenueUzs)],
                    ["Заказов", payload[0].payload.orders],
                  ]}
                />
              ) : null
            }
          />
          <Area type="monotone" dataKey="revenueUzs" stroke="none" fill="url(#revenueFill)" animationDuration={900} />
          <Line
            type="monotone"
            dataKey="revenueUzs"
            stroke={C.sage}
            strokeWidth={2.5}
            dot={false}
            activeDot={{ r: 5, fill: C.terracotta, stroke: "#fffbf3", strokeWidth: 2 }}
            animationDuration={900}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Горизонтальные столбики топ-товаров. data: [{ name, revenueUzs, quantity, unit, orders }] */
export function TopProductsChart({ data }) {
  const rows = data.map((p) => ({ ...p, label: p.name.length > 26 ? `${p.name.slice(0, 25)}…` : p.name }));
  return (
    <div className="w-full" style={{ height: Math.max(rows.length * 38, 120) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }} barCategoryGap={8}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="label" tick={{ ...AXIS, fill: C.cocoa }} tickLine={false} axisLine={false} width={170} />
          <Tooltip
            cursor={{ fill: "#f4ead7" }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <TooltipBox
                  title={payload[0].payload.name}
                  rows={[
                    ["Выручка", formatUzs(payload[0].payload.revenueUzs)],
                    ["Продано", `${String(payload[0].payload.quantity).replace(".", ",")} ${payload[0].payload.unit}`],
                    ["Заказов", payload[0].payload.orders],
                  ]}
                />
              ) : null
            }
          />
          <Bar dataKey="revenueUzs" radius={[0, 10, 10, 0]} animationDuration={800}>
            {rows.map((_, i) => (
              <Cell key={i} fill={i < 3 ? C.terracotta : C.apricot} fillOpacity={i < 3 ? 1 : 0.75} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Продажи по категориям (рядам зала). data: [{ name, aisle, color, revenueUzs, share, orders }] */
export function CategoryChart({ data }) {
  // Подпись на оси — первое слово категории («Мясные», «Напитки»); в одном ряду бывает две категории.
  const rows = [...data]
    .sort((a, b) => a.aisle - b.aisle || b.revenueUzs - a.revenueUzs)
    .map((c) => ({ ...c, short: c.name.split(" ")[0] }));
  return (
    <div>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={C.grid} strokeDasharray="3 6" vertical={false} />
            <XAxis dataKey="short" tick={AXIS} tickLine={false} axisLine={false} interval={0} />
            <YAxis tickFormatter={shortSum} tick={AXIS} tickLine={false} axisLine={false} width={64} />
            <Tooltip
              cursor={{ fill: "#f4ead7" }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <TooltipBox
                    title={`${payload[0].payload.name} · ряд ${payload[0].payload.aisle}`}
                    rows={[
                      ["Выручка", formatUzs(payload[0].payload.revenueUzs)],
                      ["Доля", `${String(payload[0].payload.share).replace(".", ",")}%`],
                      ["Заказов", payload[0].payload.orders],
                    ]}
                  />
                ) : null
              }
            />
            <Bar dataKey="revenueUzs" radius={[10, 10, 4, 4]} animationDuration={800}>
              {rows.map((r) => (
                <Cell key={r.slug} fill={r.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-4 space-y-2">
        {[...data].map((c) => (
          <li key={c.slug} className="flex items-center gap-3 text-sm">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
            <span className="flex-1 text-cocoa-700">
              {c.name} <span className="text-cocoa-400">· ряд {c.aisle}</span>
            </span>
            <span className="tabular-nums text-cocoa-500">{String(c.share).replace(".", ",")}%</span>
            <span className="w-32 whitespace-nowrap text-right font-semibold tabular-nums text-cocoa-900">{formatUzs(c.revenueUzs)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
