import Image from "next/image";
import Link from "next/link";
import credits from "@/data/photo-credits.json";

export const metadata = {
  title: "Источники фото — Bazaar3D",
  description: "Авторы и лицензии фотографий товаров.",
};

// Свободные лицензии требуют указать автора, лицензию и источник каждого фото.
export default function PhotosPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
      <h1 className="font-display text-4xl font-semibold tracking-tight text-cocoa-900 sm:text-5xl">Источники фото</h1>
      <p className="mt-3 max-w-2xl text-sm text-cocoa-600">
        Фотографии товаров — со свободными лицензиями (Creative Commons и общественное достояние) из Wikimedia Commons,
        Flickr и Open Food Facts. Фото иллюстрируют вид продукта; упаковка в магазине может отличаться. Изображения уменьшены и обрезаны до квадрата.
      </p>
      <ul className="mt-8 divide-y divide-cream-300/70 rounded-[24px] bg-cream-50 px-4 shadow-soft ring-1 ring-cream-300/80 sm:px-6">
        {credits.map((c) => (
          <li key={c.file} className="flex items-center gap-4 py-3">
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-cream-200">
              <Image src={c.file} alt="" fill unoptimized className="object-cover" />
            </div>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold text-cocoa-900">{c.product}</p>
              <p className="truncate text-cocoa-600">
                <a href={c.source} target="_blank" rel="noopener noreferrer" className="underline decoration-cream-300 underline-offset-2 hover:text-terracotta-600">
                  {c.title}
                </a>
                {" · "}
                {c.author}
                {" · "}
                {c.licenseUrl ? (
                  <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline decoration-cream-300 underline-offset-2 hover:text-terracotta-600">
                    {c.license}
                  </a>
                ) : (
                  c.license
                )}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <Link href="/catalog" className="mt-8 inline-block text-sm font-semibold text-sage-700 hover:text-sage-800">
        ← В каталог
      </Link>
    </main>
  );
}
