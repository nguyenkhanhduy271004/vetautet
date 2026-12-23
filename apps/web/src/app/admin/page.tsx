"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { AdminHeader } from "@/components/AdminHeader";
import { OrderTable } from "@/components/admin/OrderTable";
import { RevenueChart } from "@/components/admin/RevenueChart";
import { ErrorBanner } from "@/components/ErrorBanner";
import { statusLabel } from "@/components/PaymentDeliverySelector";
import { Card } from "@/components/ui/Card";
import { cn } from "@/components/ui/cn";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { useApi } from "@/hooks/use-api";
import { INTL_LOCALE } from "@/i18n/config";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";
import { useFormat } from "@/i18n/use-format";
import { isoDay, lastDays, readRange } from "@/lib/date-range";
import type { AdminOrdersResponse, AdminOverview } from "@/types/api";

const PRESETS = [7, 30, 90];

export default function AdminHomePage() {
  return (
    <Suspense>
      <Dashboard />
    </Suspense>
  );
}

function Dashboard() {
  const router = useRouter();
  const params = useSearchParams();
  const { t } = useI18n();
  const range = readRange(new URLSearchParams(params.toString()), lastDays(30));
  const today = isoDay(new Date());

  const overview = useApi<AdminOverview>(`/admin/overview?from=${range.from}&to=${range.to}`);
  const recent = useApi<AdminOrdersResponse>("/admin/orders?limit=6");
  const data = overview.data;

  const setRange = (from: string, to: string) => {
    if (from && to && from <= to) router.replace(`/admin?from=${from}&to=${to}`, { scroll: false });
  };

  return (
    <div className="mx-auto w-full max-w-[84rem] px-4 py-6 sm:px-6 sm:py-8">
      <AdminHeader
        title={t("admin.home.title")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label={t("admin.home.range.label")} className="flex rounded-lg border border-border-strong bg-surface p-0.5">
              {PRESETS.map((days) => {
                const preset = lastDays(days);
                const active = preset.from === range.from && preset.to === range.to;
                return (
                  <button
                    key={days}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRange(preset.from, preset.to)}
                    className={cn(
                      "h-9 cursor-pointer rounded-md px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      active ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-surface-hover",
                    )}
                  >
                    {t("admin.home.range.days", { count: days })}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="date"
                aria-label={t("admin.home.range.from")}
                value={range.from}
                max={range.to}
                onChange={(e) => setRange(e.target.value, range.to)}
                className="w-36"
              />
              <span className="text-muted-foreground">–</span>
              <Input
                type="date"
                aria-label={t("admin.home.range.to")}
                value={range.to}
                min={range.from}
                max={today}
                onChange={(e) => setRange(range.from, e.target.value)}
                className="w-36"
              />
            </div>
          </div>
        }
      />

      <ErrorBanner message={overview.error} />

      {!data ? (
        !overview.error && <DashboardSkeleton />
      ) : (
        <div className={cn("flex flex-col gap-5 transition-opacity", overview.loading && "opacity-60")} aria-busy={overview.loading}>
          <Attention attention={data.attention} />
          <Kpis data={data} />
          <Card className="overflow-hidden">
            <RevenueChart daily={data.daily} />
          </Card>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <UpcomingTrips trips={data.upcomingTrips} />
            <div className="flex flex-col gap-5">
              <Routes routes={data.routes} />
              <Statuses statuses={data.statuses} range={range} />
            </div>
          </div>
          <section>
            <div className="mb-3 flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-foreground">{t("admin.home.recent")}</h2>
              <Link href="/admin/orders" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                {t("admin.home.allOrders")}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <ErrorBanner message={recent.error} />
            {recent.data && <OrderTable orders={recent.data.orders} />}
          </section>
        </div>
      )}
    </div>
  );
}

/** Shown only when something needs a person; money taken without a ticket comes first. */
function Attention({ attention }: { attention: AdminOverview["attention"] }) {
  const { t } = useI18n();
  const items: [number, MessageKey][] = [
    [attention.paidWithoutTicket, "admin.home.attention.paidWithoutTicket"],
    [attention.compensationFailed, "admin.home.attention.compensationFailed"],
    [attention.stuck, "admin.home.attention.stuck"],
  ];
  const open = items.filter(([count]) => count > 0);
  if (open.length === 0) return null;
  return (
    <div className="flex flex-wrap items-start gap-x-6 gap-y-3 rounded-xl border border-danger/40! bg-danger-light px-5 py-4 text-sm">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-semibold text-foreground">{t("admin.home.attention.title")}</p>
        <ul className="mt-1 flex flex-col gap-0.5 text-foreground">
          {open.map(([count, key]) => (
            <li key={key}>{t(key, { count })}</li>
          ))}
        </ul>
        <p className="mt-1 text-muted-foreground">{t("admin.home.attention.scope")}</p>
      </div>
      <Link href="/admin/orders?attention=1" className="inline-flex items-center gap-1 font-semibold text-danger hover:underline">
        {t("admin.home.attention.open")}
        <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  );
}

function Kpis({ data: { current, previous } }: { data: AdminOverview }) {
  const { t, locale } = useI18n();
  const { formatVnd } = useFormat();
  const number = new Intl.NumberFormat(INTL_LOCALE[locale]);
  const percent = new Intl.NumberFormat(INTL_LOCALE[locale], { style: "percent", maximumFractionDigits: 1 });
  const rate = (s: { paidOrders: number; placedOrders: number }) => (s.placedOrders ? s.paidOrders / s.placedOrders : 0);

  const items: { label: MessageKey; value: string; now: number; before: number; beforeText: string; hint?: string }[] = [
    { label: "admin.home.kpi.revenue", value: formatVnd(current.revenue), now: current.revenue, before: previous.revenue, beforeText: formatVnd(previous.revenue) },
    { label: "admin.home.kpi.tickets", value: number.format(current.ticketsSold), now: current.ticketsSold, before: previous.ticketsSold, beforeText: number.format(previous.ticketsSold) },
    { label: "admin.home.kpi.paidOrders", value: number.format(current.paidOrders), now: current.paidOrders, before: previous.paidOrders, beforeText: number.format(previous.paidOrders) },
    {
      label: "admin.home.kpi.payRate",
      value: percent.format(rate(current)),
      now: rate(current),
      // A percentage of a percentage misleads, so this one only shows the earlier rate.
      before: 0,
      beforeText: percent.format(rate(previous)),
      hint: t("admin.home.kpi.payRateHint", { count: number.format(current.placedOrders) }),
    },
  ];

  return (
    <dl className="grid grid-cols-1 overflow-hidden rounded-xl border border-border bg-surface sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item, i) => {
        const change = item.before > 0 ? item.now / item.before - 1 : null;
        return (
          <div
            key={item.label}
            className={cn("border-border px-5 py-4", i > 0 && "border-t", i === 1 && "sm:border-t-0", i > 1 && "xl:border-t-0", i % 2 === 1 && "sm:border-l", i === 2 && "xl:border-l")}
          >
            <dt className="text-sm text-muted-foreground">{t(item.label)}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{item.value}</dd>
            <dd className="mt-1 text-xs text-muted-foreground">
              {/* Against an almost empty period a percentage is noise, so only the earlier value is shown. */}
              {change !== null && Math.abs(change) < 10 && (
                <span className={cn("mr-1.5 font-semibold", change > 0 ? "text-success" : change < 0 ? "text-danger" : "")}>
                  {change > 0 ? "+" : ""}
                  {percent.format(change)}
                </span>
              )}
              {t("admin.home.kpi.previous", { value: item.beforeText })}
            </dd>
            {item.hint && <dd className="text-xs text-muted-foreground">{item.hint}</dd>}
          </div>
        );
      })}
    </dl>
  );
}

function Meter({ ratio, className }: { ratio: number; className?: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-surface-hover">
      <div className={cn("h-full rounded-full bg-primary", className)} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
    </div>
  );
}

function UpcomingTrips({ trips }: { trips: AdminOverview["upcomingTrips"] }) {
  const { t } = useI18n();
  const { formatDate } = useFormat();
  return (
    <Card>
      <h2 className="px-5 pt-4 text-base font-semibold text-foreground">{t("admin.home.trips.title")}</h2>
      {trips.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted-foreground">{t("admin.home.trips.empty")}</p>
      ) : (
        <ul className="divide-y divide-border px-5 pb-2 pt-1">
          {trips.map((trip) => {
            const ratio = trip.seatsTotal > 0 ? trip.seatsHeld / trip.seatsTotal : 0;
            return (
              <li key={trip.tripId} className="grid grid-cols-[minmax(0,1fr)_8.5rem] items-center gap-4 py-3">
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-foreground">
                    {trip.trainName} · {trip.originName} → {trip.destinationName}
                  </p>
                  <p className="text-xs text-muted-foreground">{formatDate(trip.departureTime)}</p>
                </div>
                <div>
                  <p className="mb-1 text-right text-xs tabular-nums text-foreground">
                    {t("admin.home.trips.seats", { held: trip.seatsHeld, total: trip.seatsTotal })}
                  </p>
                  <Meter ratio={ratio} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function Routes({ routes }: { routes: AdminOverview["routes"] }) {
  const { t, locale } = useI18n();
  const number = new Intl.NumberFormat(INTL_LOCALE[locale]);
  const { formatVnd } = useFormat();
  const top = Math.max(1, ...routes.map((r) => r.revenue));
  return (
    <Card>
      <h2 className="px-5 pt-4 text-base font-semibold text-foreground">{t("admin.home.routes.title")}</h2>
      {routes.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted-foreground">{t("admin.home.routes.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-4 px-5 py-4 text-sm">
          {routes.map((route) => (
            <li key={`${route.originCode}-${route.destinationCode}`}>
              <div className="mb-1.5 flex items-baseline justify-between gap-4">
                <span className="min-w-0 truncate text-foreground">
                  {route.originCode ? `${route.originName} → ${route.destinationName}` : t("admin.home.routes.noTrip")}
                </span>
                <span className="shrink-0 tabular-nums text-foreground">
                  {formatVnd(route.revenue)}
                  <span className="ml-2 text-xs text-muted-foreground">{t("admin.orders.tickets", { count: number.format(route.ticketsSold) })}</span>
                </span>
              </div>
              <Meter ratio={route.revenue / top} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Statuses({ statuses, range }: { statuses: AdminOverview["statuses"]; range: { from: string; to: string } }) {
  const { t, locale } = useI18n();
  const number = new Intl.NumberFormat(INTL_LOCALE[locale]);
  const total = statuses.reduce((sum, s) => sum + s.total, 0);
  return (
    <Card>
      <h2 className="px-5 pt-4 text-base font-semibold text-foreground">{t("admin.home.statuses.title")}</h2>
      {total === 0 ? (
        <p className="px-5 py-6 text-sm text-muted-foreground">{t("admin.orders.empty")}</p>
      ) : (
        <ul className="flex flex-col px-2 py-2 text-sm">
          {statuses
            .toSorted((a, b) => b.total - a.total)
            .map(({ status, total: count }) => (
              <li key={status}>
                <Link
                  href={`/admin/orders?status=${status}&from=${range.from}&to=${range.to}`}
                  className="grid grid-cols-[8.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 rounded-lg px-3 py-2 hover:bg-surface-hover"
                >
                  <span className="truncate text-foreground">{statusLabel(t, status)}</span>
                  <Meter ratio={count / total} />
                  <span className="text-right tabular-nums text-foreground">{number.format(count)}</span>
                </Link>
              </li>
            ))}
        </ul>
      )}
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <Skeleton className="h-28 rounded-xl" />
      <Skeleton className="h-96 rounded-xl" />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}
