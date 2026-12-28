"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, TrainFront } from "lucide-react";
import { AdminHeader } from "@/components/AdminHeader";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Table, TableBody, TableContainer, TableHead, TableRow, Td, Th } from "@/components/ui/Table";
import { useApi } from "@/hooks/use-api";
import { useI18n } from "@/i18n/i18n-provider";
import { useFormat } from "@/i18n/use-format";
import { isoDay } from "@/lib/date-range";
import { vietnamTime } from "@/lib/promotion";
import type { AdminTrip, StationsResponse } from "@/types/api";

const DAYS_AHEAD = 30;

export default function AdminTripsPage() {
  const router = useRouter();
  const { t } = useI18n();
  const { formatDate, formatVnd } = useFormat();
  const [filter, setFilter] = useState(() => {
    const today = new Date();
    return {
      from: isoDay(today),
      to: isoDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() + DAYS_AHEAD)),
      origin: "",
      destination: "",
    };
  });
  const [now] = useState(() => Date.now());
  const stations = useApi<StationsResponse>("/stations");
  const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => value));
  const { data, error, loading } = useApi<{ trips: AdminTrip[] }>(filter.from && filter.to ? `/admin/trips?${query}` : null);
  const set = (change: Partial<typeof filter>) => setFilter((f) => ({ ...f, ...change }));

  const create = (
    <Link href="/admin/trips/new" className={buttonClasses("primary")}>
      <Plus className="h-4 w-4" />
      {t("admin.trips.create")}
    </Link>
  );
  const stationSelect = (id: "origin" | "destination") => (
    <div>
      <Label htmlFor={`trips-${id}`}>{t(`admin.trips.${id}`)}</Label>
      <Select id={`trips-${id}`} value={filter[id]} onChange={(e) => set({ [id]: e.target.value })}>
        <option value="">{t("admin.trips.anyStation")}</option>
        {stations.data?.stations.map((s) => (
          <option key={s.code} value={s.code}>
            {s.name}
          </option>
        ))}
      </Select>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[84rem] px-4 py-6 sm:px-6 sm:py-8">
      <AdminHeader title={t("admin.trips.title")} description={t("admin.trips.description")} actions={create} />
      <div className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label htmlFor="trips-from">{t("admin.trips.from")}</Label>
          <Input id="trips-from" type="date" value={filter.from} max={filter.to} onChange={(e) => set({ from: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="trips-to">{t("admin.trips.to")}</Label>
          <Input id="trips-to" type="date" value={filter.to} min={filter.from} onChange={(e) => set({ to: e.target.value })} />
        </div>
        {stationSelect("origin")}
        {stationSelect("destination")}
      </div>

      <ErrorBanner message={error} />
      {!data && loading && <Skeleton className="h-72 rounded-xl" />}
      {data?.trips.length === 0 && (
        <EmptyState icon={TrainFront} title={t("admin.trips.empty")} description={t("admin.trips.emptyHint")} action={create} />
      )}
      {data && data.trips.length > 0 && (
        <TableContainer>
          <Table className="min-w-[760px]">
            <TableHead>
              <tr>
                <Th>{t("admin.trips.train")}</Th>
                <Th>{t("admin.trips.route")}</Th>
                <Th>{t("admin.trips.departure")}</Th>
                <Th className="text-right">{t("admin.trips.seats")}</Th>
                <Th className="text-right">{t("admin.trips.price")}</Th>
                <Th>{t("admin.trips.status")}</Th>
              </tr>
            </TableHead>
            <TableBody>
              {data.trips.map((trip) => {
                const sum = (pick: "seatsHeld" | "seatsTotal") => trip.seatClasses.reduce((total, c) => total + c[pick], 0);
                const state = trip.cancelled ? "cancelled" : vietnamTime(trip.departureTime) <= now ? "left" : "onSale";
                return (
                  <TableRow key={trip.id} onClick={() => router.push(`/admin/trips/${trip.id}`)} className="cursor-pointer">
                    <Td>
                      <Link
                        href={`/admin/trips/${trip.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-semibold text-primary hover:underline"
                      >
                        {trip.trainName}
                      </Link>
                    </Td>
                    <Td>
                      {trip.originName} → {trip.destinationName}
                    </Td>
                    <Td className="tabular-nums">{formatDate(trip.departureTime)}</Td>
                    <Td className="text-right tabular-nums">
                      {sum("seatsHeld")}/{sum("seatsTotal")}
                    </Td>
                    <Td className="text-right tabular-nums">
                      {trip.seatClasses.length > 0 ? formatVnd(Math.min(...trip.seatClasses.map((c) => c.price))) : "-"}
                    </Td>
                    <Td>
                      <Badge variant={state === "cancelled" ? "danger" : state === "onSale" ? "success" : "neutral"}>
                        {t(`admin.trips.${state}`)}
                      </Badge>
                    </Td>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </div>
  );
}
