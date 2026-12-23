"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { statusLabel } from "@/components/PaymentDeliverySelector";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Table, TableBody, TableContainer, TableHead, TableRow, Td, Th } from "@/components/ui/Table";
import { useI18n } from "@/i18n/i18n-provider";
import { useFormat } from "@/i18n/use-format";
import type { AdminOrderSummary } from "@/types/api";

const TONES: Record<string, BadgeVariant> = {
  COMPLETED: "success",
  CREATED: "warning",
  PAYMENT_PROCESSING: "warning",
  FAILED: "danger",
};

/** Expired and cancelled orders are everyday business, so only failures are painted as a problem. */
export function OrderStatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  return <Badge variant={TONES[status] ?? "neutral"}>{statusLabel(t, status)}</Badge>;
}

export function OrderTable({ orders }: { orders: AdminOrderSummary[] }) {
  const router = useRouter();
  const { t } = useI18n();
  const { formatDate, formatVnd } = useFormat();

  return (
    <TableContainer>
      <Table className="min-w-[820px]">
        <TableHead>
          <tr>
            <Th>{t("admin.orders.columns.order")}</Th>
            <Th>{t("admin.orders.columns.buyer")}</Th>
            <Th>{t("admin.orders.columns.trip")}</Th>
            <Th className="text-right">{t("admin.orders.columns.amount")}</Th>
            <Th>{t("admin.orders.columns.status")}</Th>
          </tr>
        </TableHead>
        <TableBody>
          {orders.map((order) => {
            const href = `/admin/orders/${order.orderNumber}`;
            return (
              <TableRow key={order.orderNumber} onClick={() => router.push(href)} className="cursor-pointer">
                <Td>
                  <Link href={href} onClick={(e) => e.stopPropagation()} className="font-mono text-xs font-semibold text-primary hover:underline">
                    {order.orderNumber}
                  </Link>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{formatDate(order.orderDate)}</span>
                </Td>
                <Td>{order.username || t("admin.orders.unknownBuyer", { id: order.userId })}</Td>
                <Td>
                  {order.trainName ? (
                    <>
                      <span className="block">
                        {order.trainName} · {order.originName} → {order.destinationName}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">{formatDate(order.departureTime)}</span>
                    </>
                  ) : (
                    order.ticketName || "-"
                  )}
                </Td>
                <Td className="text-right tabular-nums">
                  {formatVnd(order.totalAmount)}
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {t("admin.orders.tickets", { count: order.quantity })}
                  </span>
                </Td>
                <Td>
                  <OrderStatusBadge status={order.status} />
                </Td>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
