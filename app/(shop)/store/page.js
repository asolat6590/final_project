import { Suspense } from "react";
import { listCategories, listProducts } from "@/lib/tools/catalog";
import StoreLoader, { StoreFallback } from "@/components/store/StoreLoader";

export const metadata = {
  title: "3D-зал — Bazaar3D",
  description: "Прогуляйтесь по залу супермаркета: стеллажи по рядам, ценники и касса.",
};

export default function StorePage() {
  return (
    <main className="relative h-[calc(100dvh-4rem)] w-full overflow-hidden sm:h-[calc(100dvh-72px)]">
      <Suspense fallback={<StoreFallback text="Расставляем товары…" />}>
        <StoreData />
      </Suspense>
    </main>
  );
}

// Цены и остатки — из базы при каждом входе в зал.
async function StoreData() {
  const [products, categories] = await Promise.all([listProducts({}), listCategories()]);
  const slim = products.map((p) => ({
    id: p.id,
    name: p.name,
    brand: p.brand,
    unit: p.unit,
    stock: p.stock,
    priceUzs: p.priceUzs,
    finalPriceUzs: p.finalPriceUzs,
    discount: p.discount ? { percent: p.discount.percent } : null,
    imageUrl: p.imageUrl,
    description: p.description,
    composition: p.composition,
    tags: p.tags,
    category: p.category,
    location: p.location,
  }));
  return <StoreLoader products={slim} categories={categories} />;
}
