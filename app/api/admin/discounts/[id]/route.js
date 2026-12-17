import { adminRoute, readJson } from "../../guard";
import { disableDiscount, updateDiscount } from "@/lib/tools/admin";

/** PATCH /api/admin/discounts/:id { percent?, title?, startsAt?, endsAt? } — изменить скидку. */
export const PATCH = adminRoute(async (request, { params }) => {
  const { id } = await params;
  return { discount: await updateDiscount(id, await readJson(request)) };
});

/** DELETE /api/admin/discounts/:id — выключить скидку сейчас (запись остаётся в истории). */
export const DELETE = adminRoute(async (request, { params }) => {
  const { id } = await params;
  return { discount: await disableDiscount(id) };
});
