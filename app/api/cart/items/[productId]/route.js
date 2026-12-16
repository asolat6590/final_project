import { updateCartItem, removeFromCart } from "@/lib/tools/cart";
import { getOrCreateSessionId } from "@/lib/session";
import { respond, readJson } from "../../respond";

// PATCH /api/cart/items/:productId  { quantity } — задать количество (0 — убрать).
export async function PATCH(request, { params }) {
  return respond(async () => {
    const { productId } = await params;
    const { quantity } = await readJson(request);
    return updateCartItem(await getOrCreateSessionId(), productId, quantity);
  });
}

// DELETE /api/cart/items/:productId — убрать товар.
export async function DELETE(request, { params }) {
  return respond(async () => {
    const { productId } = await params;
    return removeFromCart(await getOrCreateSessionId(), productId);
  });
}
