// Вход в админку по паролю из ADMIN_PASSWORD. Только для Next.js (использует next/headers).
// В httpOnly-cookie лежит «срок.подпись», подпись — HMAC-SHA256 от срока ключом из пароля.
// Сменили пароль — все прежние входы перестают действовать.

import crypto from "node:crypto";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { redirect } from "next/navigation";

export const ADMIN_COOKIE = "bz_admin";
const SESSION_SECONDS = 12 * 60 * 60; // 12 часов
const MIN_PASSWORD_LENGTH = 8;

function adminPassword() {
  return (process.env.ADMIN_PASSWORD || "").trim();
}

export function isAdminConfigured() {
  return adminPassword().length >= MIN_PASSWORD_LENGTH;
}

const sign = (expires) =>
  crypto.createHmac("sha256", `bazaar3d-admin:${adminPassword()}`).update(String(expires)).digest("base64url");

function safeEqual(a, b) {
  const x = crypto.createHash("sha256").update(String(a)).digest();
  const y = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

export function checkPassword(input) {
  return isAdminConfigured() && typeof input === "string" && safeEqual(input, adminPassword());
}

export function verifyAdminToken(token) {
  if (!isAdminConfigured() || typeof token !== "string") return false;
  const [expires, signature] = token.split(".");
  const exp = Number(expires);
  if (!Number.isInteger(exp) || exp * 1000 < Date.now() || !signature) return false;
  return safeEqual(signature, sign(exp));
}

/** Залогинен ли владелец (по cookie текущего запроса). */
export async function isAdmin() {
  const store = await cookies();
  await io(); // дальше проверяется срок по текущему времени — только во время запроса, не при пререндере
  return verifyAdminToken(store.get(ADMIN_COOKIE)?.value);
}

/** Для страниц админки: без входа — на /admin/login. Вызывать внутри <Suspense>. */
export async function requireAdminPage() {
  if (!(await isAdmin())) redirect("/admin/login");
}

/** Выдать cookie входа. Только в Route Handler / Server Function. */
export async function startAdminSession() {
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const store = await cookies();
  store.set(ADMIN_COOKIE, `${expires}.${sign(expires)}`, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function endAdminSession() {
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
}
