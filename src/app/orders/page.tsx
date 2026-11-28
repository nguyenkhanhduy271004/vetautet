"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays, PackageOpen, Receipt } from "lucide-react";
import { apiGet, getErrorMessage } from "@/lib/api-client";
import type { OrderDetail, OrdersResponse } from "@/types/api";
import { formatDate, formatVnd } from "@/lib/format";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Badge, statusBadgeVariant } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";

function SkeletonOrderRow() {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:justify-between">
      <div className="skeleton h-5 w-40 rounded-md" />
      <div className="skeleton h-5 w-32 rounded-md" />
      <div className="skeleton h-6 w-24 rounded-full" />
    </div>
  );
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderDetail[] | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">My Orders</h1>
        <p className="text-sm text-muted-foreground">
          Track the status of your ticket orders.
        </p>
      </div>
      <ErrorBanner message={error} />
      {!orders && !error && (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonOrderRow key={i} />
          ))}
        </div>
      )}
      {orders && orders.length === 0 && (
        <EmptyState
          icon={PackageOpen}
          title="You have no orders yet"
          description="Tickets you order will show up here."
        />
      )}
      <div className="flex flex-col gap-3">
        {orders?.map((order) => (
          <Link
            key={order.orderNumber}
            href={`/checkout/${order.orderNumber}`}
            className="group flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 shadow-[var(--shadow-card)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)] sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary">
                <Receipt className="h-5 w-5" />
              </span>
              <div>
                <p className="font-semibold text-foreground">{order.orderNumber}</p>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {formatDate(order.orderDate)}
                </p>
              </div>
            </div>
            <div className="text-sm text-muted-foreground">
              {order.quantity} ticket(s) &middot;{" "}
              <span className="font-medium text-foreground">
                {formatVnd(order.totalAmount)}
              </span>
            </div>
            <Badge variant={statusBadgeVariant(order.status)} className="sm:self-center">
              {order.status}
            </Badge>
          </Link>
        ))}
      </div>
    </div>
  );
}
