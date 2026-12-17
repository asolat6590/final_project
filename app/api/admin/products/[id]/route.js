import { adminRoute, readJson } from "../../guard";
import { updateProduct } from "@/lib/tools/admin";

/** PATCH /api/admin/products/:id { priceUzs?, stock? } — изменить цену и/или остаток. */
export const PATCH = adminRoute(async (request, { params }) => {
  const { id } = await params;
  const { priceUzs, stock } = await readJson(request);
  return { product: await updateProduct(id, { priceUzs, stock }) };
});
