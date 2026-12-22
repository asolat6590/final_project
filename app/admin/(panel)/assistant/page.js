import { Suspense } from "react";
import { requireAdminPage } from "@/lib/admin-auth";
import AnalystChat from "@/components/admin/AnalystChat";
import { PageTitle, Skeleton } from "@/components/admin/ui";

export default function AdminAssistantPage() {
  return (
    <>
      <PageTitle title="ИИ-аналитик" accent="магазина" />
      <Suspense fallback={<Skeleton className="h-[600px]" />}>
        <Assistant />
      </Suspense>
    </>
  );
}

async function Assistant() {
  await requireAdminPage();
  return <AnalystChat />;
}
