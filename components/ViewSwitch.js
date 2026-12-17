"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const VIEWS = [
  { href: "/store", label: "3D-зал" },
  { href: "/catalog", label: "Каталог" },
];

/** Переключатель «3D-зал / Каталог» в шапке. */
export default function ViewSwitch() {
  const pathname = usePathname();
  return <SwitchLinks active={VIEWS.find((v) => pathname.startsWith(v.href))?.href} />;
}

export function SwitchLinks({ active }) {
  return (
    <div className="relative flex rounded-full bg-cream-200/80 p-1 ring-1 ring-cream-300/70">
      {VIEWS.map((v) => (
        <Link
          key={v.href}
          href={v.href}
          aria-current={active === v.href ? "page" : undefined}
          className={`whitespace-nowrap rounded-full px-2.5 py-1.5 text-[13px] font-medium transition duration-300 sm:px-4 sm:text-sm ${
            active === v.href ? "bg-cream-50 text-cocoa-900 shadow-soft" : "text-cocoa-600 hover:text-cocoa-900"
          }`}
        >
          {v.label}
        </Link>
      ))}
    </div>
  );
}
