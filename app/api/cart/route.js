import { getCart, clearCart } from "@/lib/tools/cart";
import { readSessionId } from "@/lib/session";
import { respond } from "./respond";

// GET /api/cart — содержимое корзины с итогами.
export async function GET() {
  return respond(async () => getCart(await readSessionId()));
}

// DELETE /api/cart — очистить корзину.
export async function DELETE() {
  return respond(async () => {
    const sessionId = await readSessionId();
    return sessionId ? clearCart(sessionId) : getCart(null);
  });
}
