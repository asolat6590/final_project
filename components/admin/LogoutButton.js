"use client";

import { useRouter } from "next/navigation";

export default function LogoutButton({ compact = false }) {
  const router = useRouter();
  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.replace("/admin/login");
    router.refresh();
  }
  return (
    <button
      type="button"
      onClick={logout}
      className={
        compact
          ? "rounded-full px-3 py-1.5 text-sm text-cocoa-500 ring-1 ring-cream-300 transition hover:bg-cream-200"
          : "w-full rounded-xl px-3 py-2 text-left text-sm text-cocoa-500 transition hover:bg-terracotta-50 hover:text-terracotta-700"
      }
    >
      Выйти
    </button>
  );
}
