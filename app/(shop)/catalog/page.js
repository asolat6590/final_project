import { Suspense } from "react";
import Link from "next/link";
import { listCategories, listProducts } from "@/lib/tools/catalog";
import ProductCard from "@/components/ProductCard";
import SearchBox from "@/components/SearchBox";
import { plural } from "@/lib/plural";
import { Blob, Leaf } from "@/components/Decor";

export const metadata = {
  title: "Каталог — Bazaar3D",
  description: "Все продукты супермаркета Bazaar3D с ценами в сумах.",
};

const TAGS = ["веган", "без глютена", "детское", "халяль", "без сахара", "местное"];

function catalogHref({ category, tag, q }) {
  const query = new URLSearchParams();
  if (category) query.set("category", category);
  if (tag) query.set("tag", tag);
  if (q) query.set("q", q);
  const qs = query.toString();
  return qs ? `/catalog?${qs}` : "/catalog";
}

export default function CatalogPage({ searchParams }) {
  return (
    <main className="flex-1">
      <section className="relative overflow-hidden border-b border-cream-300/60 bg-sage-50 paper-grain">
        <Blob className="pointer-events-none absolute -right-24 -top-40 h-[380px] w-[380px] text-apricot-100" variant={1} />
        <Blob className="pointer-events-none absolute -bottom-52 left-[30%] h-[300px] w-[300px] text-sage-100" variant={2} />
        <Leaf className="pointer-events-none absolute right-[18%] top-10 hidden h-7 w-7 -rotate-12 text-sage-300 animate-float sm:block" />
        <div className="relative mx-auto w-full max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pt-14">
          <h1 className="animate-fade-up font-display text-5xl font-semibold tracking-tight text-cocoa-900 sm:text-6xl">
            Каталог
          </h1>
          <p className="mt-3 animate-fade-up text-base text-cocoa-600" style={{ animationDelay: "80ms" }}>
            <span className="font-display italic text-sage-800">Свежие продукты</span> с доставкой по Ташкенту. Цены в сумах.
          </p>
        </div>
      </section>
      <div className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6">
        <Suspense fallback={<CatalogSkeleton />}>
          <Catalog searchParams={searchParams} />
        </Suspense>
        <p className="mt-12 text-center text-xs text-cocoa-400">
          Фото товаров — со свободными лицензиями.{" "}
          <Link href="/photos" className="underline underline-offset-2 hover:text-cocoa-600">
            Источники фото
          </Link>
        </p>
      </div>
    </main>
  );
}

async function Catalog({ searchParams }) {
  const params = await searchParams;
  const one = (v) => (Array.isArray(v) ? v[0] : v) || "";
  const category = one(params.category);
  const tag = one(params.tag);
  const q = one(params.q);

  const [categories, products] = await Promise.all([
    listCategories(),
    listProducts({ category: category || undefined, tag: tag || undefined, search: q || undefined }),
  ]);
  const current = categories.find((c) => c.slug === category);

  const chip = (active) =>
    `whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition duration-300 ${
      active
        ? "bg-cocoa-800 text-cream-50 shadow-soft"
        : "bg-cream-50 text-cocoa-700 ring-1 ring-cream-300 hover:-translate-y-0.5 hover:bg-cream-50 hover:shadow-soft hover:ring-cream-400"
    }`;

  return (
    <>
      <div className="relative -mt-7 space-y-4">
        <SearchBox initialQuery={q} params={{ category, tag }} />

        <nav aria-label="Категории" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <Link href={catalogHref({ tag, q })} className={chip(!category)} scroll={false}>
            Все товары
          </Link>
          {categories.map((c) => (
            <Link
              key={c.id}
              href={catalogHref({ category: c.slug, tag, q })}
              className={chip(c.slug === category)}
              scroll={false}
            >
              <span className="mr-2 inline-block h-2 w-2 rounded-full align-middle" style={{ backgroundColor: c.color }} />
              {c.name}
            </Link>
          ))}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-sm italic text-cocoa-400">Фильтры:</span>
          {TAGS.map((t) => (
            <Link
              key={t}
              href={catalogHref({ category, tag: t === tag ? "" : t, q })}
              scroll={false}
              className={`rounded-full px-3 py-1 text-xs font-medium transition duration-300 ${
                t === tag
                  ? "bg-sage-700 text-cream-50"
                  : "border border-dashed border-sage-300 text-sage-800 hover:border-solid hover:bg-sage-100"
              }`}
            >
              {t}
            </Link>
          ))}
        </div>
      </div>

      <p className="mb-5 mt-8 flex items-center gap-3 text-sm text-cocoa-500">
        <span className="h-px w-8 bg-cream-400" />
        {current ? <span className="font-display text-base italic text-cocoa-800">{current.name}:</span> : ""}
        найдено {products.length} {plural(products.length, ["товар", "товара", "товаров"])}
        {q && <> по запросу «{q}»</>}
      </p>

      {products.length === 0 ? (
        <div className="animate-fade-up rounded-[28px] border-2 border-dashed border-cream-300 bg-cream-50 px-6 py-16 text-center">
          <Leaf className="mx-auto mb-3 h-8 w-8 text-sage-300" />
          <p className="font-display text-2xl font-semibold text-cocoa-900">Ничего не нашлось</p>
          <p className="mt-1 text-sm text-cocoa-500">Попробуйте другой запрос или сбросьте фильтры.</p>
          <Link
            href="/catalog"
            className="mt-5 inline-block rounded-full bg-sage-700 px-5 py-2.5 text-sm font-semibold text-cream-50 shadow-soft transition hover:-translate-y-0.5 hover:bg-sage-800"
          >
            Сбросить фильтры
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {products.map((p, i) => (
            <div key={p.id} className="animate-fade-up" style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>
              <ProductCard product={p} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function CatalogSkeleton() {
  return (
    <div className="-mt-7 animate-pulse space-y-4">
      <div className="h-12 rounded-full bg-cream-300/60" />
      <div className="flex gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-9 w-32 rounded-full bg-cream-300/60" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 pt-6 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="aspect-[3/4] rounded-[24px] bg-cream-300/60" />
        ))}
      </div>
    </div>
  );
}
