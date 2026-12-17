import { endAdminSession } from "@/lib/admin-auth";

/** POST /api/admin/logout — выйти из админки. */
export async function POST() {
  await endAdminSession();
  return Response.json({ ok: true });
}
