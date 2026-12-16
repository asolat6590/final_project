import Link from "next/link";
import CartButton from "./CartButton";

export default function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-cream-300/70 bg-cream-100/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:h-[72px] sm:px-6">
        <Link href="/" className="group flex items-center gap-2.5">
          <span className="relative flex h-10 w-10 items-center justify-center rounded-[14px] bg-sage-700 font-display text-sm font-semibold italic text-cream-50 shadow-soft transition duration-300 group-hover:-rotate-6 group-hover:bg-sage-800">
            B3
            <svg viewBox="0 0 20 20" className="absolute -right-1.5 -top-2 h-4 w-4 text-sage-500 transition duration-300 group-hover:rotate-12" aria-hidden="true">
              <path fill="currentColor" d="M3 17C3 8 9 3 18 2c0 9-5 15-15 15Z" />
              <path d="M5 15 13 7" stroke="#fffbf3" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
          </span>
          <span className="font-display text-[22px] font-semibold tracking-tight text-cocoa-900">
            Bazaar<span className="italic text-terracotta-500">3D</span>
          </span>
        </Link>
        <nav className="flex items-center gap-1.5 sm:gap-3">
          <Link
            href="/catalog"
            className="relative rounded-full px-4 py-2 text-sm font-medium text-cocoa-700 transition after:absolute after:inset-x-4 after:bottom-1 after:h-px after:origin-left after:scale-x-0 after:bg-terracotta-500 after:transition-transform after:duration-300 hover:text-cocoa-900 hover:after:scale-x-100"
          >
            Каталог
          </Link>
          <CartButton />
        </nav>
      </div>
    </header>
  );
}
