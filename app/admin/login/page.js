import LoginForm from "@/components/admin/LoginForm";
import { Blob, Leaf } from "@/components/Decor";

export const metadata = { title: "Вход — админка Bazaar3D", robots: { index: false } };

export default function AdminLoginPage() {
  return (
    <main className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-16 paper-grain">
      <Blob className="pointer-events-none absolute -left-40 -top-32 h-[480px] w-[480px] text-sage-100" variant={0} />
      <Blob className="pointer-events-none absolute -bottom-48 -right-32 h-[440px] w-[440px] text-apricot-100" variant={1} />
      <div className="relative w-full max-w-sm animate-fade-up rounded-[28px] bg-cream-50 p-8 shadow-lift ring-1 ring-cream-300">
        <div className="mb-6 flex items-center gap-3">
          <span className="relative flex h-11 w-11 items-center justify-center rounded-[14px] bg-sage-700 font-display text-sm font-semibold italic text-cream-50">
            B3
            <Leaf className="absolute -right-1.5 -top-2 h-4 w-4 text-sage-500" />
          </span>
          <div>
            <p className="font-display text-xl font-semibold text-cocoa-900">
              Bazaar<span className="italic text-terracotta-500">3D</span>
            </p>
            <p className="text-xs text-cocoa-500">Кабинет владельца</p>
          </div>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
