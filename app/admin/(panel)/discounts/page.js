import { Suspense } from "react";
import { requireAdminPage } from "@/lib/admin-auth";
import { listDiscounts } from "@/lib/tools/admin";
import { listProducts } from "@/lib/tools/catalog";
import DiscountsManager from "@/components/admin/DiscountsManager";
import { PageTitle, Skeleton } from "@/components/admin/ui";

export default function AdminDiscountsPage() {
  return (
    <>
      <PageTitle title="Скидки" accent="и акции" />
      <Suspense fallback={<Skeleton className="h-[600px]" />}>
        <Discounts />
      </Suspense>
    </>
  );
}

async function Discounts() {
  await requireAdminPage();
  const [discounts, products] = await Promise.all([listDiscounts(), listProducts({})]);
  const options = products.map((p) => ({ id: p.id, name: p.name, priceUzs: p.priceUzs, category: p.category.name }));
  return <DiscountsManager discounts={discounts} products={options} />;
}
