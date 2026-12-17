import { adminRoute } from "../guard";
import { listProducts } from "@/lib/tools/catalog";

/** GET /api/admin/products?q= — товары с ценой, скидкой и остатком (поиск по названию, бренду, категории). */
export const GET = adminRoute(async (request) => {
  const q = new URL(request.url).searchParams.get("q") || undefined;
  return { products: await listProducts({ search: q }) };
});
