// Сессия покупателя: случайный id в httpOnly-cookie. Корзина привязана к нему.
// Только для Next.js (использует next/headers).

import { cookies } from "next/headers";

export const SESSION_COOKIE = "bz_session";
const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 30, // 30 дней
};

// Допустимый id сессии: тот же формат, что принимает MCP-сервер.
export function isValidSessionId(id) {
  return typeof id === "string" && /^[A-Za-z0-9_-]{8,100}$/.test(id);
}

// Прочитать id сессии (или null). Подходит для страниц и GET-запросов.
export async function readSessionId() {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value ?? null;
}

// Получить id сессии, создав cookie при первом обращении. Только в Route Handler / Server Function.
export async function getOrCreateSessionId() {
  const store = await cookies();
  const existing = store.get(SESSION_COOKIE)?.value;
  if (existing) return existing;

  const id = crypto.randomUUID();
  store.set(SESSION_COOKIE, id, COOKIE_OPTIONS);
  return id;
}

// Сделать браузер владельцем корзины с этим id (например, собранной через MCP). Только в Server Function / Route Handler.
export async function adoptSessionId(id) {
  if (!isValidSessionId(id)) throw new Error("Некорректный id корзины");
  const store = await cookies();
  store.set(SESSION_COOKIE, id, COOKIE_OPTIONS);
}
