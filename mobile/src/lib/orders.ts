import type { OrderDetail, PaymentMethod } from "./types";
import { colors } from "./theme";

export const ORDER_STEPS = ["Tạo đơn", "Thanh toán", "Giữ chỗ", "Phát hành", "Hoàn tất"] as const;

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
  if (s === "COMPLETED") return { label: "Đã xuất vé", bg: colors.successLight, fg: colors.success };
  if (s === "CREATED") return { label: "Chờ thanh toán", bg: colors.goldLight, fg: colors.warning };
  if (s === "EXPIRED") return { label: "Hết hạn giữ chỗ", bg: colors.dangerLight, fg: colors.danger };
  if (s === "CANCELLED") return { label: "Đã hủy", bg: colors.dangerLight, fg: colors.danger };
  if (s === "FAILED") return { label: "Thất bại", bg: colors.dangerLight, fg: colors.danger };
  return { label: "Đang xử lý", bg: colors.warningLight, fg: colors.warning };
}

export const PAYMENT_METHODS: { value: PaymentMethod; label: string; hint: string; icon: string }[] = [
  { value: "VNPAY", label: "VNPAY / QR ngân hàng", hint: "Miễn phí · xác nhận tức thì", icon: "qr-code-outline" },
  { value: "MOMO", label: "Ví MoMo", hint: "Miễn phí", icon: "wallet-outline" },
  { value: "CREDIT_CARD", label: "Thẻ ATM / Visa / Master", hint: "Thẻ nội địa & quốc tế", icon: "card-outline" },
  { value: "CASH", label: "Tiền mặt tại ga", hint: "Thanh toán tại quầy trước hạn giữ chỗ", icon: "cash-outline" },
];

export function paymentLabel(m?: string): string {
  return PAYMENT_METHODS.find((p) => p.value === m)?.label ?? m ?? "-";
}
