import { pingDb } from "@/lib/db";

// GET /api/health — проверка, что приложение запущено и база Neon доступна.
export async function GET() {
  try {
    const db = await pingDb();
    return Response.json({ ok: true, db });
  } catch (error) {
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
}
