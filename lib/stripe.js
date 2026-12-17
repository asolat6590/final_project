// Stripe через REST API (как в прошлом проекте unimatch: fetch + form-urlencoded, без SDK).
// Только тестовый режим: живые ключи (sk_live_) отклоняются.

import crypto from "node:crypto";

const STRIPE_API = "https://api.stripe.com/v1";
const REQUEST_TIMEOUT_MS = 20_000;

// UZS в Stripe — обычная двухзнаковая валюта: сумма передаётся в тийинах (1 сум = 100 тийин).
// Проверено по https://docs.stripe.com/currencies: UZS есть в списке presentment-валют,
// в списке zero-decimal её нет, звёздочки (нет Amex) тоже нет.
export const STRIPE_CURRENCY = "uzs";
export const toStripeAmount = (uzs) => Math.round(uzs) * 100;
export const fromStripeAmount = (minor) => Math.round(minor / 100);

export class StripeError extends Error {
  constructor(message, { status = 500, code = "stripe_error" } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function secretKey() {
  const key = (process.env.STRIPE_SECRET_KEY || "").trim();
  if (key.startsWith("sk_live_") || key.startsWith("rk_live_")) {
    throw new StripeError("Нужен тестовый ключ Stripe (sk_test_…), живые ключи запрещены", {
      status: 503,
      code: "live_key_forbidden",
    });
  }
  if (!key.startsWith("sk_test_") || key.length < 20) {
    throw new StripeError("Оплата не настроена: добавьте STRIPE_SECRET_KEY (sk_test_…) в .env.local", {
      status: 503,
      code: "stripe_not_configured",
    });
  }
  return key;
}

// Бросает StripeError (503), если тестовый ключ не задан.
export function assertStripeConfigured() {
  secretKey();
}

export function isStripeConfigured() {
  try {
    secretKey();
    return true;
  } catch {
    return false;
  }
}

// Плоские параметры Stripe: { "line_items[0][quantity]": "1", ... }
export async function stripeRequest(endpoint, { method = "GET", params, idempotencyKey } = {}) {
  const headers = { Authorization: `Bearer ${secretKey()}` };
  if (params) headers["Content-Type"] = "application/x-www-form-urlencoded";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

  let response;
  try {
    response = await fetch(`${STRIPE_API}${endpoint}`, {
      method,
      headers,
      body: params ? new URLSearchParams(params).toString() : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new StripeError(`Stripe недоступен: ${error.message}`, { status: 502, code: "stripe_unreachable" });
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new StripeError(data?.error?.message || "Ошибка Stripe API", {
      status: response.status >= 500 ? 502 : 400,
      code: data?.error?.code || "stripe_error",
    });
  }
  return data;
}

// Допуск по времени подписи вебхука (защита от повторной отправки старых событий), как рекомендует Stripe.
export const WEBHOOK_TOLERANCE_SECONDS = 300;

// Проверка заголовка Stripe-Signature: t=<время>,v1=<HMAC-SHA256(t + "." + тело)>.
export function verifyStripeSignature(rawBody, sigHeader, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!secret) return false;
  let timestamp = null;
  const signatures = [];
  for (const item of String(sigHeader || "").split(",")) {
    const idx = item.indexOf("=");
    if (idx === -1) continue;
    const key = item.slice(0, idx).trim();
    const value = item.slice(idx + 1).trim();
    if (key === "t") timestamp = Number(value);
    if (key === "v1" && value) signatures.push(value);
  }
  if (!Number.isFinite(timestamp) || signatures.length === 0) return false;
  if (Math.abs(nowSeconds - timestamp) > WEBHOOK_TOLERANCE_SECONDS) return false;

  const expected = Buffer.from(crypto.createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex"));
  // При смене секрета Stripe может прислать несколько подписей v1.
  return signatures.some((sig) => {
    const actual = Buffer.from(sig);
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  });
}
