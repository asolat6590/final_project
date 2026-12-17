import Link from "next/link";
import { Blob, Leaf, ProduceStillLife, Sparkle } from "@/components/Decor";

export default function Home() {
  return (
    <main className="relative flex flex-1 items-center overflow-hidden paper-grain">
      {/* фоновые органические пятна */}
      <Blob className="pointer-events-none absolute -left-40 -top-32 h-[520px] w-[520px] text-sage-100 animate-float-slow" variant={0} />
      <Blob className="pointer-events-none absolute -bottom-48 right-[-140px] h-[560px] w-[560px] text-apricot-100" variant={1} />
      <Leaf className="pointer-events-none absolute left-[8%] top-[18%] hidden h-8 w-8 rotate-12 text-sage-300 animate-float md:block" />
      <Sparkle className="pointer-events-none absolute right-[12%] top-[14%] hidden h-5 w-5 text-apricot-400 animate-float md:block" />

      <div className="relative mx-auto grid w-full max-w-6xl items-center gap-12 px-6 py-16 md:grid-cols-[1.1fr_1fr] md:py-24">
        <div className="flex flex-col items-center gap-7 text-center md:items-start md:text-left">
          <span className="inline-flex animate-fade-up items-center gap-2 rounded-full border border-sage-200 bg-cream-50/80 px-4 py-1.5 text-sm font-medium text-sage-800 shadow-soft">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-terracotta-300 opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-terracotta-500" />
            </span>
            3D-зал уже открыт
          </span>

          <h1
            className="animate-fade-up font-display text-6xl font-semibold leading-[0.95] tracking-tight text-cocoa-900 sm:text-7xl lg:text-8xl"
            style={{ animationDelay: "80ms" }}
          >
            Bazaar<span className="font-normal italic text-terracotta-500">3D</span>
          </h1>

          <p
            className="max-w-xl animate-fade-up text-lg leading-relaxed text-cocoa-600 sm:text-xl"
            style={{ animationDelay: "160ms" }}
          >
            Онлайн-супермаркет, где можно{" "}
            <em className="marker font-display italic text-cocoa-900">пройтись по 3D-залу</em>,
            сложить продукты в корзину и оплатить на кассе. Цены в сумах, доставка по Узбекистану.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/catalog"
              className="group inline-flex animate-fade-up items-center gap-3 rounded-full bg-sage-700 py-3.5 pl-7 pr-3.5 text-base font-semibold text-cream-50 shadow-float transition duration-300 hover:-translate-y-0.5 hover:bg-sage-800"
              style={{ animationDelay: "240ms" }}
            >
              Открыть каталог
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-cream-50/15 transition duration-300 group-hover:translate-x-1 group-hover:bg-apricot-300 group-hover:text-cocoa-900">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </span>
            </Link>
            <Link
              href="/store"
              className="inline-flex animate-fade-up items-center gap-2 rounded-full px-6 py-3.5 text-base font-semibold text-cocoa-800 ring-1 ring-cocoa-300/60 transition duration-300 hover:-translate-y-0.5 hover:bg-cream-50 hover:ring-cocoa-400"
              style={{ animationDelay: "300ms" }}
            >
              Войти в 3D-зал
            </Link>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-md animate-fade-up md:max-w-none" style={{ animationDelay: "200ms" }}>
          <Blob className="absolute inset-0 m-auto h-full w-full scale-110 text-cream-200" variant={2} />
          <div className="absolute inset-[8%] rounded-[46%_54%_42%_58%/55%_45%_55%_45%] border-2 border-dashed border-sage-300/70" />
          <ProduceStillLife className="relative w-full drop-shadow-[0_20px_30px_rgba(72,55,44,0.18)] transition duration-700 ease-out hover:-rotate-2 hover:scale-[1.02]" />
        </div>
      </div>
    </main>
  );
}
