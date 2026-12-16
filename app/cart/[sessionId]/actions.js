"use server";

import { redirect } from "next/navigation";
import { adoptSessionId, isValidSessionId } from "@/lib/session";

// «Оплатить в браузере»: привязать корзину к этому браузеру (cookie) и перейти к оформлению.
export async function takeCart(formData) {
  const sessionId = String(formData.get("sessionId") ?? "");
  if (!isValidSessionId(sessionId)) redirect("/catalog");
  await adoptSessionId(sessionId);
  redirect("/checkout");
}
