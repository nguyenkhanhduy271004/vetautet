"use client";

import { X } from "lucide-react";
import { useAdminNotifications } from "@/context/admin-notifications-context";
import { useI18n } from "@/i18n/i18n-provider";

/** Bottom-right stack of the notifications that just arrived over SSE. */
export function NotificationToaster() {
  const { toasts, dismissToast, markRead } = useAdminNotifications();
  const { t } = useI18n();
  if (toasts.length === 0) return null;

  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map(({ key, notification }) => (
        <div
          key={key}
          role="status"
          className="pointer-events-auto flex items-start gap-3 rounded-xl border border-border bg-surface px-4 py-3 shadow-[var(--shadow-search)]"
        >
          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" />
          <button
            type="button"
            className="min-w-0 flex-1 cursor-pointer text-left"
            onClick={() => {
              void markRead(notification.id);
              dismissToast(key);
            }}
          >
            <p className="truncate text-sm font-semibold text-foreground">{notification.title}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">{notification.message}</p>
          </button>
          <button
            type="button"
            onClick={() => dismissToast(key)}
            aria-label={t("common.close")}
            className="cursor-pointer rounded-md p-1 text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
