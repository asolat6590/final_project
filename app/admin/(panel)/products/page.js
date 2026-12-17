import { Suspense } from "react";
import { requireAdminPage } from "@/lib/admin-auth";
import { listProducts } from "@/lib/tools/catalog";
import ProductsTable from "@/components/admin/ProductsTable";
import { PageTitle, Skeleton } from "@/components/admin/ui";

export default function AdminProductsPage() {
  return (
    <>
      <PageTitle title="Товары" accent="и остатки" />
      <Suspense fallback={<Skeleton className="h-[600px]" />}>
        <Products />
      </Suspense>
    </>
  );
}

async function Products() {
  await requireAdminPage();
  const products = await listProducts({});
  return <ProductsTable products={products} />;
}
