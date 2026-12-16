import { addToCart } from "@/lib/tools/cart";
import { getOrCreateSessionId } from "@/lib/session";
import { respond, readJson } from "../respond";

// POST /api/cart/items  { productId, quantity = 1 } — добавить товар.
export async function POST(request) {
  return respond(async () => {
    const { productId, quantity = 1 } = await readJson(request);
    return addToCart(await getOrCreateSessionId(), productId, quantity);
  });
}
