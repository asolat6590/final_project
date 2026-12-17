import { Suspense } from "react";
import Link from "next/link";
import AdminNav from "@/components/admin/AdminNav";
import LogoutButton from "@/components/admin/LogoutButton";

export const metadata = { title: "Админка — Bazaar3D", robots: { index: false } };

// Каркас админки. Вход проверяет каждая страница сама (requireAdminPage), а API — adminRoute.
export default function AdminPanelLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-1 flex-col lg:flex-row">
      <aside className="border-b border-cream-300/80 bg-cream-50 lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-3 px-4 py-4 lg:flex-col lg:items-stretch lg:px-5 lg:py-6">
          <Link href="/admin" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-sage-700 font-display text-xs font-semibold italic text-cream-50">
              B3
            </span>
            <span className="leading-tight">
              <span className="block font-display text-lg font-semibold text-cocoa-900">
                Bazaar<span className="italic text-terracotta-500">3D</span>
              </span>
              <span className="block text-[11px] uppercase tracking-[0.14em] text-sage-600">админка</span>
            </span>
          </Link>
          <div className="lg:hidden">
            <LogoutButton compact />
          </div>
        </div>
        <Suspense fallback={<div className="h-12 lg:h-48" />}>
          <AdminNav />
        </Suspense>
        <div className="mt-auto hidden space-y-2 px-5 pb-6 lg:absolute lg:bottom-0 lg:block lg:w-60">
          <Link href="/" className="block rounded-xl px-3 py-2 text-sm text-cocoa-500 transition hover:bg-cream-200 hover:text-cocoa-800">
            ← В магазин
          </Link>
          <LogoutButton />
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
    </div>
  );
}
