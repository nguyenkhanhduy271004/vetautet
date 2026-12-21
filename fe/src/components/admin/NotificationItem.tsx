"use client";

import { CircleCheck, CircleX, Clock, CreditCard, ShoppingCart, type LucideIcon } from "lucide-react";
import type { AdminNotification, AdminNotificationType } from "@/types/api";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/components/ui/cn";
import { useI18n } from "@/i18n/i18n-provider";

const typeStyle: Record<AdminNotificationType, { icon: LucideIcon; tone: string }> = {
  ORDER_PLACED: { icon: ShoppingCart, tone: "bg-accent-light text-accent-hover" },
  ORDER_PAYMENT_SUBMITTED: { icon: CreditCard, tone: "bg-accent-light text-accent-hover" },
  ORDER_PAID: { icon: CircleCheck, tone: "bg-success-light text-success" },
  ORDER_CANCELLED: { icon: CircleX, tone: "bg-danger-light text-danger" },
  ORDER_EXPIRED: { icon: Clock, tone: "bg-warning-light text-warning" },
};

export function NotificationItem({
  notification,
  read,
  onClick,
  compact = false,
}: {
  notification: AdminNotification;
  read: boolean;
  onClick?: () => void;
  compact?: boolean;
}) {
  const { t, intlLocale } = useI18n();
  const { formatRelativeTime } = useFormat();
  const { icon: Icon, tone } = typeStyle[notification.type] ?? typeStyle.ORDER_PLACED;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full cursor-pointer items-start gap-3 text-left transition-colors hover:bg-surface-hover",
        compact ? "px-4 py-3" : "px-5 py-4",
        !read && "bg-primary-light/40",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
          tone,
        )}
      >
        <Icon className="h-4 w-4" strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cn("truncate text-sm text-foreground", read ? "font-normal" : "font-semibold")}>
            {notification.title}
          </span>
          <time
            dateTime={notification.createdAt}
            title={new Date(notification.createdAt).toLocaleString(intlLocale)}
            className="shrink-0 text-xs text-muted-foreground"
          >
            {formatRelativeTime(notification.createdAt)}
          </time>
        </span>
        <span className="mt-0.5 block text-sm text-muted-foreground">{notification.message}</span>
      </span>
      {!read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-accent" aria-label={t("admin.bell.unread")} />}
    </button>
  );
}
