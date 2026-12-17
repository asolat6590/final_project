import { adminRoute, readJson } from "../guard";
import { createDiscount, listDiscounts } from "@/lib/tools/admin";

/** GET /api/admin/discounts — все скидки (действующие, запланированные, завершённые). */
export const GET = adminRoute(async () => ({ discounts: await listDiscounts() }));

/** POST /api/admin/discounts { productId, percent, title?, startsAt?, endsAt } — создать скидку. */
export const POST = adminRoute(async (request) => ({ discount: await createDiscount(await readJson(request)) }));
