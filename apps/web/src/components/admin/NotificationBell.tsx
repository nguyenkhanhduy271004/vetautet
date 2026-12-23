"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, BellOff, CheckCheck } from "lucide-react";
import { useAdminNotifications } from "@/context/admin-notifications-context";
import { NotificationItem } from "@/components/admin/NotificationItem";
import { cn } from "@/components/ui/cn";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";

const statusLabel = {
  open: "admin.bell.status.open",
  connecting: "admin.bell.status.connecting",
  reconnecting: "admin.bell.status.reconnecting",
  closed: "admin.bell.status.closed",
} as const satisfies Record<string, MessageKey>;

export function NotificationBell() {
  const { recent, unreadCount, status, isRead, markRead, markAllRead } = useAdminNotifications();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const BellIcon = status === "open" ? Bell : BellOff;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={t("admin.bell.ariaLabel", { count: unreadCount })}
        title={t(statusLabel[status])}
        className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
      >
        <BellIcon className="h-[18px] w-[18px]" strokeWidth={1.5} />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-none text-accent-foreground">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-40 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--shadow-search)]">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-foreground">{t("admin.bell.title")}</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    status === "open" ? "bg-success" : status === "closed" ? "bg-muted-foreground" : "bg-warning",
                  )}
                />
                {t(statusLabel[status])}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void markAllRead()}
              disabled={unreadCount === 0}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
              <CheckCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
              {t("admin.bell.readAll")}
            </button>
          </div>

          <div className="max-h-[26rem] divide-y divide-border overflow-y-auto">
            {recent.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted-foreground">{t("admin.bell.empty")}</p>
            ) : (
              recent.slice(0, 8).map((n) => (
                <NotificationItem
                  key={n.id}
                  notification={n}
                  read={isRead(n)}
                  compact
                  onClick={() => !isRead(n) && void markRead(n.id)}
                />
              ))
            )}
          </div>

          <Link
            href="/admin/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-border px-4 py-2.5 text-center text-sm font-medium text-foreground transition-colors hover:bg-surface-hover"
          >
            {t("common.viewAll")}
          </Link>
        </div>
      )}
    </div>
  );
}
