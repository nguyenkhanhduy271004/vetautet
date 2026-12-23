"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bell, BellRing, CheckCheck } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { useAdminNotifications } from "@/context/admin-notifications-context";
import { apiGet, getErrorMessage } from "@/lib/api-client";
import type { AdminNotification, AdminNotificationListResponse } from "@/types/api";
import { AdminHeader } from "@/components/AdminHeader";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Spinner } from "@/components/Spinner";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { NotificationItem } from "@/components/admin/NotificationItem";
import { cn } from "@/components/ui/cn";
import { useI18n } from "@/i18n/i18n-provider";

const PAGE_SIZE = 20;
type Filter = "all" | "unread";

export default function AdminNotificationsPage() {
  const { role, isLoading: authLoading } = useAuth();
  const { t } = useI18n();
  const {
    recent,
    unreadCount,
    status,
    isRead,
    markRead,
    markAllRead,
    desktopPermission,
    requestDesktopPermission,
  } = useAdminNotifications();

  const [filter, setFilter] = useState<Filter>("all");
  const [pages, setPages] = useState<AdminNotification[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (beforeId: number | null) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ limit: String(PAGE_SIZE), unreadOnly: String(filter === "unread") });
        if (beforeId) params.set("beforeId", String(beforeId));
        const data = await apiGet<AdminNotificationListResponse>(`/admin/notifications?${params}`);
        setPages((prev) => (beforeId ? [...prev, ...data.items] : data.items));
        setHasMore(data.hasMore);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [filter],
  );

  useEffect(() => {
    if (role !== "ADMIN") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- (re)load the first page when the filter changes
    void load(null);
  }, [role, load]);

  // Live items from the SSE context merged with the pages fetched here, newest first, no dupes.
  const items = useMemo(() => {
    const byId = new Map<number, AdminNotification>();
    for (const n of [...recent, ...pages]) if (!byId.has(n.id)) byId.set(n.id, n);
    const oldestLoaded = pages.length ? pages[pages.length - 1].id : 0;
    return [...byId.values()]
      .filter((n) => !hasMore || n.id >= oldestLoaded) // don't show a gap before "load more"
      .filter((n) => filter === "all" || !isRead(n))
      .sort((a, b) => b.id - a.id);
  }, [recent, pages, hasMore, filter, isRead]);

  if (authLoading) return <Spinner label={t("common.loadingAdmin")} />;
  if (role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <ErrorBanner message={t("common.adminOnly")} />
      </div>
    );
  }

  const oldestId = pages.length ? pages[pages.length - 1].id : null;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <AdminHeader
        title={t("admin.notifications.title")}
        description={t("admin.notifications.description")}
        icon={Bell}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
          {(["all", "unread"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                "h-8 cursor-pointer rounded-md px-3 text-sm font-medium transition-colors",
                filter === f ? "bg-surface-hover text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f === "all" ? t("admin.notifications.filterAll") : t("admin.notifications.filterUnread", { count: unreadCount })}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                status === "open" ? "bg-success" : status === "closed" ? "bg-muted-foreground" : "bg-warning",
              )}
            />
            {status === "open"
              ? t("admin.notifications.statusLive")
              : status === "closed"
                ? t("admin.notifications.statusClosed")
                : t("admin.notifications.statusReconnecting")}
          </span>
          {desktopPermission === "default" && (
            <Button variant="outline" size="sm" onClick={() => void requestDesktopPermission()}>
              <BellRing className="h-3.5 w-3.5" strokeWidth={1.75} />
              {t("admin.notifications.enableDesktop")}
            </Button>
          )}
          <Button variant="secondary" size="sm" disabled={unreadCount === 0} onClick={() => void markAllRead()}>
            <CheckCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
            {t("admin.notifications.markAllRead")}
          </Button>
        </div>
      </div>

      <ErrorBanner message={error} />

      {items.length === 0 && !loading ? (
        <EmptyState
          icon={Bell}
          title={filter === "unread" ? t("admin.notifications.emptyUnread") : t("admin.notifications.empty")}
          description={t("admin.notifications.emptyDescription")}
        />
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {items.map((n) => (
            <NotificationItem
              key={n.id}
              notification={n}
              read={isRead(n)}
              onClick={() => !isRead(n) && void markRead(n.id)}
            />
          ))}
        </div>
      )}

      {loading && <Spinner label={t("common.loading")} />}
      {hasMore && !loading && (
        <div className="mt-4 flex justify-center">
          <Button variant="outline" onClick={() => void load(oldestId)}>
            {t("common.loadMore")}
          </Button>
        </div>
      )}
    </div>
  );
}
