"use client";

import { use } from "react";
import { PromotionEditor } from "@/components/admin/PromotionEditor";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApi } from "@/hooks/use-api";
import type { Promotion } from "@/types/api";

export default function EditPromotionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error } = useApi<Promotion>(`/admin/promotions/${encodeURIComponent(id)}`);
  if (data) return <PromotionEditor promotion={data} />;
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      {error ? <ErrorBanner message={error} /> : <Skeleton className="h-96 rounded-xl" />}
    </div>
  );
}
