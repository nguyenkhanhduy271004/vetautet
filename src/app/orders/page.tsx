"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarDays, PackageOpen, Receipt, TrainFront } from "lucide-react";
import { apiGet, getErrorMessage } from "@/lib/api-client";
import type { OrderDetail, OrdersResponse } from "@/types/api";
import { formatDate, formatVnd } from "@/lib/format";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Badge, statusBadgeVariant } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn } from "@/components/ui/cn";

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
          <h1 className="text-2xl font-bold text-foreground">Đơn đặt vé của tôi</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Theo dõi trạng thái thanh toán, giữ chỗ và lịch sử đặt vé trong 3 tháng gần đây.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex h-10 shrink-0 items-center gap-1.5 self-start rounded-lg bg-accent px-4 text-sm font-bold text-white shadow-sm hover:bg-accent-hover sm:self-auto"
        >
          <TrainFront className="h-4 w-4" />
          Đặt vé chuyến mới
        </Link>
      </div>

      {/* Status filter tabs */}
      <div className="mb-5 flex flex-wrap gap-1.5 rounded-xl border border-border bg-surface p-2 shadow-[var(--shadow-card)]">
        {(
          [
            { key: "ALL", label: "Tất cả đơn" },
            { key: "PENDING", label: "Chờ thanh toán / Đang xử lý" },
            { key: "COMPLETED", label: "Đã hoàn tất" },
            { key: "FAILED", label: "Đã hủy / Hết hạn" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              "cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
              activeTab === tab.key
                ? "bg-primary text-primary-foreground"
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
          title="Chưa có đơn hàng nào trong mục này"
          description="Các vé tàu bạn đặt sẽ hiển thị tại đây để bạn theo dõi và thanh toán."
          action={
            <Link
              href="/"
              className="mt-2 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Tìm chuyến tàu ngay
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
              className="group flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 shadow-[var(--shadow-card)] transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[var(--shadow-card-hover)] sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
                  <Receipt className="h-5 w-5" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-base font-bold text-foreground group-hover:text-primary">
                      {order.orderNumber}
                    </span>
                    <Badge variant={statusBadgeVariant(order.status)}>{order.status}</Badge>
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
                    <span>{order.quantity} vé</span>
                    {order.paymentMethod && (
                      <>
                        <span>&middot;</span>
                        <span>{order.paymentMethod}</span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 border-t border-border pt-3 sm:border-t-0 sm:pt-0">
                <div className="sm:text-right">
                  <p className="text-xs text-muted-foreground">Tổng tiền</p>
                  <p className="font-mono text-lg font-bold tabular-nums text-accent-hover">
                    {formatVnd(order.totalAmount)}
                  </p>
                </div>
                <span
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-colors",
                    isCreated
                      ? "bg-accent text-white group-hover:bg-accent-hover"
                      : "border border-border-strong bg-surface-muted text-foreground group-hover:border-primary group-hover:text-primary",
                  )}
                >
                  {isCreated ? "Thanh toán" : "Chi tiết"}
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
