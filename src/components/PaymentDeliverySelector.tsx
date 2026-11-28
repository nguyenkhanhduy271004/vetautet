"use client";

import { Banknote, CheckCircle2, CreditCard, Mail, QrCode, Smartphone, Truck } from "lucide-react";
import type { DeliveryMethod, PaymentMethod } from "@/types/api";
import { cn } from "@/components/ui/cn";

export const PAYMENT_OPTIONS: Array<{
  value: PaymentMethod;
  label: string;
  description: string;
  icon: typeof Banknote;
}> = [
  {
    value: "VNPAY",
    label: "VNPay QR / ATM",
    description: "Quét mã QR hoặc thẻ nội địa",
    icon: QrCode,
  },
  {
    value: "MOMO",
    label: "Ví MoMo",
    description: "Thanh toán nhanh qua ví điện tử",
    icon: Smartphone,
  },
  {
    value: "CREDIT_CARD",
    label: "Thẻ tín dụng / Ghi nợ",
    description: "Visa, Mastercard, JCB",
    icon: CreditCard,
  },
  {
    value: "CASH",
    label: "Tiền mặt",
    description: "Thanh toán tại quầy / khi nhận vé",
    icon: Banknote,
  },
];

export const DELIVERY_OPTIONS: Array<{
  value: DeliveryMethod;
  label: string;
  description: string;
  icon: typeof Mail;
}> = [
  {
    value: "E_TICKET",
    label: "Vé điện tử (E-Ticket)",
    description: "Nhận mã vé trực tuyến ngay sau khi hoàn tất",
    icon: Mail,
  },
  {
    value: "POSTAL",
    label: "Chuyển phát vé giấy",
    description: "Giao vé tận nơi qua đơn vị vận chuyển",
    icon: Truck,
  },
];

export function PaymentMethodSelector({
  value,
  onChange,
  columns = 2,
}: {
  value: PaymentMethod;
  onChange: (next: PaymentMethod) => void;
  columns?: 2 | 4;
}) {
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
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition-all",
              selected
                ? "border-primary bg-primary-light/70 ring-2 ring-primary/20"
                : "border-border bg-surface hover:border-border-strong hover:bg-surface-hover",
            )}
          >
            <span
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                selected ? "bg-primary text-primary-foreground" : "bg-surface-muted text-muted-foreground",
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-1 text-sm font-semibold text-foreground">
                {opt.label}
                {selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{opt.description}</span>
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
              "flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition-all",
              selected
                ? "border-primary bg-primary-light/70 ring-2 ring-primary/20"
                : "border-border bg-surface hover:border-border-strong hover:bg-surface-hover",
            )}
          >
            <span
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                selected ? "bg-primary text-primary-foreground" : "bg-surface-muted text-muted-foreground",
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-1 text-sm font-semibold text-foreground">
                {opt.label}
                {selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{opt.description}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
