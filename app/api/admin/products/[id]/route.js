import { after } from "next/server";
import { adminRoute, readJson } from "../../guard";
import { touchesKnowledge, updateProduct } from "@/lib/tools/admin";
import { refreshKnowledge } from "../refresh";

/** PATCH /api/admin/products/:id — изменить любые поля товара (только переданные): цену, остаток, название, картинку… */
export const PATCH = adminRoute(async (request, { params }) => {
  const { id } = await params;
  const input = await readJson(request);
  const product = await updateProduct(id, input);
  if (touchesKnowledge(input)) after(refreshKnowledge);
  return { product };
});
