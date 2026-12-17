import { adminRoute } from "../guard";
import { listOrders } from "@/lib/tools/admin";

/** GET /api/admin/orders?status=paid|pending|cancelled&q=<номер>&limit=50&offset=0 — заказы с составом. */
export const GET = adminRoute(async (request) => {
  const q = new URL(request.url).searchParams;
  return listOrders({ status: q.get("status"), search: q.get("q"), limit: q.get("limit"), offset: q.get("offset") });
});
