"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarDays, PackageOpen, Receipt, TrainFront } from "lucide-react";
import { apiGet, getErrorMessage } from "@/lib/api-client";
import type { OrderDetail, OrdersResponse } from "@/types/api";
import { useFormat } from "@/i18n/use-format";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Badge, statusBadgeVariant } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn } from "@/components/ui/cn";
import { paymentMethodLabel, statusLabel } from "@/components/PaymentDeliverySelector";
import { useI18n } from "@/i18n/i18n-provider";

type OrderTab = "ALL" | "PENDING" | "COMPLETED" | "FAILED";

const FAILED_SET = new Set(["CANCELLED", "CANCELED", "EXPIRED", "FAILED"]);

function SkeletonOrderRow() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-5 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-2">
        <div className="skeleton h-5 w-44 rounded-md" />
        <div className="skeleton h-4 w-56 rounded-md" />
      </div>
      <div className="skeleton h-6 w-28 rounded-md" />
      <div className="skeleton h-8 w-28 rounded-lg" />
    </div>
  );
}

export default function OrdersPage() {
  const { t } = useI18n();
  const { formatDate, formatVnd } = useFormat();
  const [orders, setOrders] = useState<OrderDetail[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<OrderTab>("ALL");

  useEffect(() => {
    let cancelled = false;
    apiGet<OrdersResponse>("/users/me/orders?months=3&limit=20")
      .then((data) => {
        if (!cancelled) setOrders(data.orders ?? []);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredOrders = useMemo(() => {
    if (!orders) return null;
    return orders.filter((order) => {
      const st = (order.status ?? "").toUpperCase();
      if (activeTab === "COMPLETED") return st === "COMPLETED";
      if (activeTab === "FAILED") return FAILED_SET.has(st);
      if (activeTab === "PENDING") return st !== "COMPLETED" && !FAILED_SET.has(st);
      return true;
    });
  }, [orders, activeTab]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">{t("orders.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("orders.subtitle")}
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex h-10 shrink-0 items-center gap-1.5 self-start rounded-lg bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover sm:self-auto"
        >
          <TrainFront className="h-4 w-4" />
          {t("orders.bookNew")}
        </Link>
      </div>

      {/* Status filter tabs */}
      <div className="mb-5 flex flex-wrap gap-1.5 rounded-xl border border-border bg-surface p-2 shadow-[var(--shadow-card)]">
        {(
          [
            { key: "ALL", label: t("orders.tabs.all") },
            { key: "PENDING", label: t("orders.tabs.pending") },
            { key: "COMPLETED", label: t("orders.tabs.completed") },
            { key: "FAILED", label: t("orders.tabs.failed") },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              "cursor-pointer rounded-lg px-3 h-9 text-sm font-medium transition-colors",
              activeTab === tab.key
                ? "bg-surface-hover text-foreground"
                : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <ErrorBanner message={error} />

      {!filteredOrders && !error && (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonOrderRow key={i} />
          ))}
        </div>
      )}

      {filteredOrders && filteredOrders.length === 0 && (
        <EmptyState
          icon={PackageOpen}
          title={t("orders.emptyTitle")}
          description={t("orders.emptyDescription")}
          action={
            <Link
              href="/"
              className="mt-2 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              {t("orders.findTrains")}
            </Link>
          }
        />
      )}

      <div className="flex flex-col gap-3.5">
        {filteredOrders?.map((order) => {
          const firstPax = order.passengers?.[0];
          const routeLabel =
            firstPax?.departureStation && firstPax?.arrivalStation
              ? `${firstPax.departureStation} → ${firstPax.arrivalStation}`
              : null;
          const isCreated = order.status?.toUpperCase() === "CREATED";

          return (
            <Link
              key={order.orderNumber}
              href={`/checkout/${order.orderNumber}`}
              className="group flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 shadow-[var(--shadow-card)] transition-colors duration-200 hover:border-border-strong sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface-hover text-muted-foreground">
                  <Receipt className="h-5 w-5" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-base font-semibold text-foreground">
                      {order.orderNumber}
                    </span>
                    <Badge variant={statusBadgeVariant(order.status)}>
                      {statusLabel(t, order.status)}
                    </Badge>
                  </div>
                  {routeLabel && (
                    <p className="mt-1 text-sm font-semibold text-foreground">{routeLabel}</p>
                  )}
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {formatDate(order.orderDate)}
                    </span>
                    <span>&middot;</span>
                    <span>{t("orders.ticketCount", { count: order.quantity })}</span>
                    {order.paymentMethod && (
                      <>
                        <span>&middot;</span>
                        <span>{paymentMethodLabel(t, order.paymentMethod)}</span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 border-t border-border pt-3 sm:border-t-0 sm:pt-0">
                <div className="sm:text-right">
                  <p className="text-xs text-muted-foreground">{t("orders.total")}</p>
                  <p className="text-lg font-medium tabular-nums text-foreground">
                    {formatVnd(order.totalAmount)}
                  </p>
                </div>
                <span
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors",
                    isCreated
                      ? "bg-accent text-white group-hover:bg-accent-hover"
                      : "border border-border-strong bg-surface-muted text-foreground group-hover:border-primary",
                  )}
                >
                  {isCreated ? t("orders.pay") : t("orders.details")}
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
