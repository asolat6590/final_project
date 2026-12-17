import { adminRoute } from "../guard";
import {
  getLowStock,
  getSalesByCategory,
  getSalesByDay,
  getSalesSummary,
  getTopProducts,
  tashkentDayStart,
} from "@/lib/tools/stats";

/**
 * GET /api/admin/stats?days=30&from=&to=&limit=10&threshold=10
 * Сводка для страницы «Обзор»: сегодня, 7 дней, период, выручка по дням, топ товаров, категории, дефицит.
 */
export const GET = adminRoute(async (request) => {
  const q = new URL(request.url).searchParams;
  const days = q.get("days") || 30;
  const from = q.get("from") || tashkentDayStart(-(Number(days) - 1 || 29));
  const to = q.get("to") || undefined;
  const [today, week, period, byDay, topProducts, byCategory, lowStock] = await Promise.all([
    getSalesSummary(tashkentDayStart(0)),
    getSalesSummary(tashkentDayStart(-6)),
    getSalesSummary(from, to),
    getSalesByDay(days),
    getTopProducts(q.get("limit") || 10, from, to),
    getSalesByCategory(from, to),
    getLowStock(q.get("threshold") || 10),
  ]);
  return { today, week, period, byDay, topProducts, byCategory, lowStock };
});
