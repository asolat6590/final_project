import { checkPassword, isAdminConfigured, startAdminSession } from "@/lib/admin-auth";

// Простая защита от подбора: не больше 10 неудачных попыток за 15 минут с одного адреса.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;
const failures = new Map();

function clientKey(request) {
  return (request.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
}

/** POST /api/admin/login { password } → ставит httpOnly-cookie входа. */
export async function POST(request) {
  if (!isAdminConfigured()) {
    return Response.json(
      { error: "Админка не настроена: задайте ADMIN_PASSWORD (не короче 8 символов) в .env.local" },
      { status: 503 }
    );
  }
  const key = clientKey(request);
  const now = Date.now();
  const recent = (failures.get(key) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_FAILURES) {
    return Response.json({ error: "Слишком много попыток. Попробуйте через 15 минут." }, { status: 429 });
  }

  let password = "";
  try {
    ({ password = "" } = await request.json());
  } catch {
    // пустой пароль — обычная ошибка входа
  }

  if (!checkPassword(password)) {
    failures.set(key, [...recent, now]);
    await new Promise((r) => setTimeout(r, 500));
    return Response.json({ error: "Неверный пароль" }, { status: 401 });
  }
  failures.delete(key);
  await startAdminSession();
  return Response.json({ ok: true });
}
