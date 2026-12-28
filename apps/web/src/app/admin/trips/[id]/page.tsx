"use client";

import { use } from "react";
import { TripEditor } from "@/components/admin/TripEditor";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApi } from "@/hooks/use-api";
import type { AdminTrip } from "@/types/api";

export default function EditAdminTripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error } = useApi<AdminTrip>(`/admin/trips/${encodeURIComponent(id)}`);
  if (data) return <TripEditor trip={data} />;
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      {error ? <ErrorBanner message={error} /> : <Skeleton className="h-96 rounded-xl" />}
    </div>
  );
}
