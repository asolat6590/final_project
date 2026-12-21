import { after } from "next/server";
import { adminRoute, readJson } from "../guard";
import { listProducts } from "@/lib/tools/catalog";
import { createProduct } from "@/lib/tools/admin";
import { refreshKnowledge } from "./refresh";

/** GET /api/admin/products?q= — товары с ценой, скидкой и остатком (поиск по названию, бренду, категории). */
export const GET = adminRoute(async (request) => {
  const q = new URL(request.url).searchParams.get("q") || undefined;
  return { products: await listProducts({ search: q }) };
});

/** POST /api/admin/products { name, brand, categoryId, priceUzs, unit, stock, description?, composition?, tags?, imageUrl? } */
export const POST = adminRoute(async (request) => {
  const product = await createProduct(await readJson(request));
  after(refreshKnowledge);
  return { product };
});
