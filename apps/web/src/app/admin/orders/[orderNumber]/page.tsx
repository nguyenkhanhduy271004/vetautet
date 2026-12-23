"use client";

import Link from "next/link";
import { use, type ReactNode } from "react";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { OrderStatusBadge } from "@/components/admin/OrderTable";
import { ErrorBanner } from "@/components/ErrorBanner";
import { paymentMethodLabel, statusLabel } from "@/components/PaymentDeliverySelector";
import { seatClassLabel } from "@/components/SeatMap";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Table, TableBody, TableContainer, TableHead, TableRow, Td, Th } from "@/components/ui/Table";
import { useApi } from "@/hooks/use-api";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";
import { useFormat } from "@/i18n/use-format";
import type { AdminOrderDetail } from "@/types/api";

const CLOSED_WITHOUT_TICKET = new Set(["CANCELLED", "FAILED", "EXPIRED"]);

const STEPS: Record<string, MessageKey> = {
  ORDER: "admin.orders.step.ORDER",
  PAYMENT: "admin.orders.step.PAYMENT",
  INVENTORY: "admin.orders.step.INVENTORY",
  SHIPPING: "admin.orders.step.SHIPPING",
  DONE: "admin.orders.step.DONE",
};

const SAGA_STATUS: Record<string, MessageKey> = {
  RUNNING: "admin.saga.status.RUNNING",
  COMPLETED: "admin.saga.status.COMPLETED",
  COMPENSATING: "admin.saga.status.COMPENSATING",
  COMPENSATED: "admin.saga.status.COMPENSATED",
  FAILED: "admin.saga.status.FAILED",
};

export default function AdminOrderPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = use(params);
  const { t } = useI18n();
  const { formatDate, formatVnd } = useFormat();
  const { data: order, error, loading, reload } = useApi<AdminOrderDetail>(`/admin/orders/${encodeURIComponent(orderNumber)}`);

  const warning: MessageKey | null = !order
    ? null
    : order.paymentStatus === "CAPTURED" && CLOSED_WITHOUT_TICKET.has(order.status)
      ? "admin.orders.warning.paidWithoutTicket"
      : order.saga?.status === "FAILED"
        ? "admin.orders.warning.compensationFailed"
        : null;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <Link href="/admin/orders" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        {t("admin.orders.title")}
      </Link>
      <ErrorBanner message={error} />
      {!order && loading && <Skeleton className="h-96 rounded-xl" />}

      {order && !error && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="flex flex-wrap items-center gap-3 text-xl font-semibold text-foreground sm:text-2xl">
                <span className="font-mono">{order.orderNumber}</span>
                <OrderStatusBadge status={order.status} />
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("admin.orders.placedBy", {
                  buyer: order.username || t("admin.orders.unknownBuyer", { id: String(order.userId) }),
                  time: formatDate(order.orderDate),
                })}
              </p>
            </div>
            <Button variant="outline" onClick={reload} loading={loading}>
              {t("admin.orders.refresh")}
            </Button>
          </div>

          {warning && (
            <div className="flex items-start gap-3 rounded-xl border border-danger/40! bg-danger-light px-5 py-4 text-sm text-foreground">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
              <p>{t(warning)}</p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <Facts title={t("admin.orders.payment")}>
              <Fact label={t("admin.orders.columns.amount")}>
                <strong className="tabular-nums">{formatVnd(order.totalAmount)}</strong>
              </Fact>
              <Fact label={t("admin.orders.method")}>{paymentMethodLabel(t, order.paymentMethod)}</Fact>
              <Fact label={t("admin.orders.columns.status")}>{statusLabel(t, order.paymentStatus)}</Fact>
              {order.status === "CREATED" && <Fact label={t("admin.orders.deadline")}>{formatDate(order.paymentDeadline)}</Fact>}
            </Facts>
            <Facts title={t("admin.orders.processing")}>
              <Fact label={t("admin.orders.currentStep")}>{order.saga ? t(STEPS[order.saga.step] ?? "admin.orders.step.ORDER") : t("admin.orders.notStarted")}</Fact>
              {order.saga && (
                <Fact label={t("admin.orders.columns.status")}>
                  {SAGA_STATUS[order.saga.status] ? t(SAGA_STATUS[order.saga.status]) : order.saga.status}
                </Fact>
              )}
              {order.saga?.lastError && <Fact label={t("admin.saga.fields.lastError")}>{order.saga.lastError}</Fact>}
              {order.trackingCode && (
                <Fact label={t("admin.orders.ticketCode")}>
                  <span className="break-all font-mono text-xs">{order.trackingCode}</span>
                </Fact>
              )}
            </Facts>
          </div>

          {order.passengers.length > 0 && <section>
            <h2 className="mb-3 text-base font-semibold text-foreground">{t("admin.orders.passengers", { count: order.quantity })}</h2>
            <TableContainer>
              <Table>
                <TableHead>
                  <tr>
                    <Th>{t("admin.orders.passenger")}</Th>
                    <Th>{t("admin.orders.columns.trip")}</Th>
                    <Th>{t("admin.orders.seat")}</Th>
                    <Th className="text-right">{t("admin.orders.fare")}</Th>
                  </tr>
                </TableHead>
                <TableBody>
                  {order.passengers.map((p, i) => (
                    <TableRow key={i}>
                      <Td>
                        <span className="block font-medium">{p.passengerName}</span>
                        <span className="text-xs text-muted-foreground">{p.passengerId}</span>
                      </Td>
                      <Td>
                        {p.departureStation && p.arrivalStation ? `${p.departureStation} → ${p.arrivalStation}` : "-"}
                        {p.departureTime && <span className="block text-xs text-muted-foreground">{formatDate(p.departureTime)}</span>}
                      </Td>
                      <Td>
                        <span className="font-semibold">{p.seatNumber || "-"}</span>
                        {p.seatClass && <span className="block text-xs text-muted-foreground">{seatClassLabel(t, p.seatClass)}</span>}
                      </Td>
                      <Td className="text-right tabular-nums">{formatVnd(p.ticketPrice)}</Td>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </section>}
        </div>
      )}
    </div>
  );
}

function Facts({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="px-5 py-4">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <dl className="mt-3 grid grid-cols-[8.5rem_minmax(0,1fr)] gap-y-2 text-sm">{children}</dl>
    </Card>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-foreground">{children}</dd>
    </>
  );
}
