import type { OrderDetail, PaymentMethod } from "./types";
import { t, type MessageKey } from "./i18n";
import { colors } from "./theme";

export const ORDER_STEPS = ["progress.created", "progress.paid", "progress.reserved", "progress.issuing", "progress.done"] as const satisfies readonly MessageKey[];

const TERMINAL = new Set(["COMPLETED", "CANCELLED", "EXPIRED", "FAILED"]);
const FAILED = new Set(["CANCELLED", "EXPIRED", "FAILED"]);

export const isTerminal = (status?: string) => TERMINAL.has((status ?? "").toUpperCase());
export const isFailed = (status?: string) => FAILED.has((status ?? "").toUpperCase());
export const isCompleted = (status?: string) => (status ?? "").toUpperCase() === "COMPLETED";
export const isAwaitingPayment = (status?: string) => (status ?? "").toUpperCase() === "CREATED";

/** Same heuristic as the web checkout page: which of ORDER_STEPS the saga has reached. */
export function stepIndex(order: OrderDetail): number {
  const status = order.status?.toUpperCase() ?? "";
  if (status === "COMPLETED") return ORDER_STEPS.length - 1;
  let idx = 0;
  const paymentDone = (order.paymentStatus && !/pending/i.test(order.paymentStatus)) || status !== "CREATED";
  if (paymentDone) idx = 1;
  const saga = `${order.sagaStep ?? ""} ${order.sagaStatus ?? ""}`.toLowerCase();
  const inventoryDone =
    paymentDone && (/invent|stock|reserved|shipping|ship|complete/.test(saga) || !!order.shippingStatus || !!order.trackingCode);
  if (inventoryDone) idx = 2;
  if (inventoryDone && (!!order.shippingStatus || !!order.trackingCode)) idx = 3;
  return idx;
}

export function statusBadge(order: OrderDetail): { label: string; bg: string; fg: string } {
  const s = order.status?.toUpperCase() ?? "";
  if (s === "COMPLETED") return { label: t("ticket.issued"), bg: colors.successLight, fg: colors.success };
  if (s === "CREATED") return { label: t("status.CREATED"), bg: colors.goldLight, fg: colors.warning };
  if (s === "EXPIRED") return { label: t("status.EXPIRED"), bg: colors.dangerLight, fg: colors.danger };
  if (s === "CANCELLED") return { label: t("status.CANCELLED"), bg: colors.dangerLight, fg: colors.danger };
  if (s === "FAILED") return { label: t("status.FAILED"), bg: colors.dangerLight, fg: colors.danger };
  return { label: t("status.processing"), bg: colors.warningLight, fg: colors.warning };
}

export const PAYMENT_METHODS: { value: PaymentMethod; icon: string }[] = [
  { value: "VNPAY", icon: "qr-code-outline" },
  { value: "MOMO", icon: "wallet-outline" },
  { value: "CREDIT_CARD", icon: "card-outline" },
  { value: "CASH", icon: "cash-outline" },
];

export function paymentLabel(m?: string): string {
  const known = PAYMENT_METHODS.find((p) => p.value === m);
  return known ? t(`pay.${known.value}`) : (m ?? "-");
}

const HALF_HOUR = 30 * 60_000;

/**
 * Hold deadline of an order awaiting payment, as an epoch ms.
 *
 * The API sends orderDate/paymentDeadline as zone-less wall-clock times in the server JVM's zone
 * (UTC in the docker setup), unlike trip times which are Vietnam schedule times. An unpaid order is
 * always younger than the hold window (well under 30 min), so the server's zone offset is recovered
 * from orderDate: it is the multiple of 30 min that puts the order's age in [0, 30 min).
 */
export function holdDeadlineMs(order: { orderDate: string; paymentDeadline: string }, now: number): number | null {
  const created = Date.parse(`${order.orderDate}Z`);
  const deadline = Date.parse(`${order.paymentDeadline}Z`);
  if (!order.paymentDeadline || Number.isNaN(created) || Number.isNaN(deadline)) return null;
  const hasZone = /([zZ]|[+-]\d\d:?\d\d)$/.test(order.paymentDeadline);
  if (hasZone) return Date.parse(order.paymentDeadline);
  const zoneOffset = Math.ceil((created - now) / HALF_HOUR) * HALF_HOUR;
  return deadline - zoneOffset;
}
