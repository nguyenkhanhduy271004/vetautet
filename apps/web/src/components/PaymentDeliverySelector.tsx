"use client";

import { Banknote, CheckCircle2, CreditCard, Mail, QrCode, Smartphone, Truck } from "lucide-react";
import type { DeliveryMethod, PaymentMethod } from "@/types/api";
import { useDisabledPaymentMethods } from "@/hooks/use-disabled-payment-methods";
import { cn } from "@/components/ui/cn";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";

export const PAYMENT_OPTIONS: Array<{
  value: PaymentMethod;
  label: MessageKey;
  description: MessageKey;
  icon: typeof Banknote;
}> = [
  {
    value: "VNPAY",
    label: "checkout.payment.methods.VNPAY.label",
    description: "checkout.payment.methods.VNPAY.description",
    icon: QrCode,
  },
  {
    value: "MOMO",
    label: "checkout.payment.methods.MOMO.label",
    description: "checkout.payment.methods.MOMO.description",
    icon: Smartphone,
  },
  {
    value: "CREDIT_CARD",
    label: "checkout.payment.methods.CREDIT_CARD.label",
    description: "checkout.payment.methods.CREDIT_CARD.description",
    icon: CreditCard,
  },
  {
    value: "CASH",
    label: "checkout.payment.methods.CASH.label",
    description: "checkout.payment.methods.CASH.description",
    icon: Banknote,
  },
];

export const DELIVERY_OPTIONS: Array<{
  value: DeliveryMethod;
  label: MessageKey;
  description: MessageKey;
  icon: typeof Mail;
}> = [
  {
    value: "E_TICKET",
    label: "checkout.payment.delivery.E_TICKET.label",
    description: "checkout.payment.delivery.E_TICKET.description",
    icon: Mail,
  },
  {
    value: "POSTAL",
    label: "checkout.payment.delivery.POSTAL.label",
    description: "checkout.payment.delivery.POSTAL.description",
    icon: Truck,
  },
];

/** Human label for a payment method code; unknown codes are shown as-is. */
export function paymentMethodLabel(
  t: (key: MessageKey) => string,
  method: string | null | undefined,
): string {
  if (!method) return "-";
  const opt = PAYMENT_OPTIONS.find((o) => o.value === method.toUpperCase());
  return opt ? t(opt.label) : method;
}

const STATUS_KEYS: Record<string, MessageKey> = {
  CREATED: "orders.status.CREATED",
  PAYMENT_PROCESSING: "orders.status.PAYMENT_PROCESSING",
  PAID: "orders.status.PAID",
  INVENTORY_CONFIRMED: "orders.status.INVENTORY_CONFIRMED",
  SHIPPING_ARRANGED: "orders.status.SHIPPING_ARRANGED",
  COMPLETED: "orders.status.COMPLETED",
  CANCELLED: "orders.status.CANCELLED",
  CANCELED: "orders.status.CANCELED",
  FAILED: "orders.status.FAILED",
  EXPIRED: "orders.status.EXPIRED",
  PENDING: "orders.status.PENDING",
  PROCESSING: "orders.status.PROCESSING",
  CAPTURED: "orders.status.CAPTURED",
  REFUNDED: "orders.status.REFUNDED",
  ARRANGED: "orders.status.ARRANGED",
  SHIPPED: "orders.status.SHIPPED",
  DELIVERED: "orders.status.DELIVERED",
  SUCCESS: "orders.status.SUCCESS",
};

/** Human label for an order / payment / shipping status code; unknown codes are shown as-is. */
export function statusLabel(
  t: (key: MessageKey) => string,
  status: string | null | undefined,
): string {
  if (!status) return "-";
  const key = STATUS_KEYS[status.toUpperCase()];
  return key ? t(key) : status;
}

export function PaymentMethodSelector({
  value,
  onChange,
  columns = 2,
}: {
  value: PaymentMethod;
  onChange: (next: PaymentMethod) => void;
  columns?: 2 | 4;
}) {
  const { t } = useI18n();
  const disabledMethods = useDisabledPaymentMethods();
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-2.5",
        columns === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2",
      )}
    >
      {PAYMENT_OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const selected = value === opt.value;
        const disabled = disabledMethods.includes(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60",
              selected
                ? "border-foreground/50 bg-surface-muted"
                : "border-border bg-surface hover:border-border-strong hover:bg-surface-hover",
            )}
          >
            <span
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                selected ? "bg-surface-hover text-foreground" : "bg-surface-muted text-muted-foreground",
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-1 text-sm font-semibold text-foreground">
                {t(opt.label)}
                {selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-muted-foreground" />}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{t(disabled ? "checkout.payment.unavailable" : opt.description)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function DeliveryMethodSelector({
  value,
  onChange,
}: {
  value: DeliveryMethod;
  onChange: (next: DeliveryMethod) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {DELIVERY_OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition-colors",
              selected
                ? "border-foreground/50 bg-surface-muted"
                : "border-border bg-surface hover:border-border-strong hover:bg-surface-hover",
            )}
          >
            <span
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                selected ? "bg-surface-hover text-foreground" : "bg-surface-muted text-muted-foreground",
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-1 text-sm font-semibold text-foreground">
                {t(opt.label)}
                {selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-muted-foreground" />}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{t(opt.description)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
