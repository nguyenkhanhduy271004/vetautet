"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/context/auth-context";
import { apiGet, apiPatchNoBody, apiPost } from "@/lib/api-client";
import { connectAuthedSse, type SseStatus } from "@/lib/sse-client";
import type { AdminNotification, AdminNotificationListResponse } from "@/types/api";

const RECENT_LIMIT = 20;
const TOAST_TTL_MS = 6_000;

interface Toast {
  key: number;
  notification: AdminNotification;
}

interface AdminNotificationsValue {
  /** Most recent notifications, newest first; live-updated from the SSE stream. */
  recent: AdminNotification[];
  unreadCount: number;
  status: SseStatus;
  toasts: Toast[];
  isRead: (n: AdminNotification) => boolean;
  markRead: (id: number) => Promise<void>;
  markAllRead: () => Promise<void>;
  dismissToast: (key: number) => void;
  desktopPermission: NotificationPermission | "unsupported";
  requestDesktopPermission: () => Promise<void>;
}

const AdminNotificationsContext = createContext<AdminNotificationsValue | undefined>(undefined);

export function AdminNotificationsProvider({ children }: { children: ReactNode }) {
  const { role, isLoading } = useAuth();
  const enabled = !isLoading && role === "ADMIN";

  const [recent, setRecent] = useState<AdminNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [status, setStatus] = useState<SseStatus>("closed");
  const [toasts, setToasts] = useState<Toast[]>([]);
  // Read state learned after items were loaded (own clicks + other admins via SSE).
  const [readIds, setReadIds] = useState<Set<number>>(() => new Set());
  const [readAllUpTo, setReadAllUpTo] = useState(0);
  const [desktopPermission, setDesktopPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const toastKey = useRef(0);

  const isRead = useCallback(
    (n: AdminNotification) => !!n.readAt || readIds.has(n.id) || n.id <= readAllUpTo,
    [readIds, readAllUpTo],
  );

  const refreshCount = useCallback(async () => {
    try {
      const { unreadCount: count } = await apiGet<{ unreadCount: number }>("/admin/notifications/unread-count");
      setUnreadCount(count);
    } catch {
      // keep the last known value; the next SSE "ready" corrects it
    }
  }, []);

  const dismissToast = useCallback((key: number) => {
    setToasts((prev) => prev.filter((t) => t.key !== key));
  }, []);

  const showDesktop = useCallback((n: AdminNotification) => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted" || !document.hidden) return;
    const desktop = new Notification(n.title, { body: n.message, tag: `admin-notification-${n.id}` });
    desktop.onclick = () => {
      window.focus();
      desktop.close();
    };
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only API, read after mount
      setDesktopPermission(Notification.permission);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let close: (() => void) | null = null;
    let cancelled = false;

    (async () => {
      // Load the snapshot first, then resume the stream right after its newest id, so anything
      // created in between is replayed by the server instead of lost.
      let lastEventId = "";
      try {
        const data = await apiGet<AdminNotificationListResponse>(`/admin/notifications?limit=${RECENT_LIMIT}`);
        if (cancelled) return;
        setRecent(data.items);
        setUnreadCount(data.unreadCount);
        lastEventId = data.items[0] ? String(data.items[0].id) : "";
      } catch {
        // stream still connects; the list fills from live events
      }
      if (cancelled) return;

      close = connectAuthedSse("/admin/notifications/stream", {
        lastEventId,
        onStatus: setStatus,
        onMessage: ({ event, data }) => {
          const payload = JSON.parse(data);
          switch (event) {
            case "ready":
              setUnreadCount(payload.unreadCount);
              break;
            case "notification": {
              const n = payload as AdminNotification;
              setRecent((prev) =>
                prev.some((p) => p.id === n.id) ? prev : [n, ...prev].slice(0, RECENT_LIMIT),
              );
              if (!n.readAt) setUnreadCount((c) => c + 1);
              const key = ++toastKey.current;
              setToasts((prev) => [...prev.slice(-3), { key, notification: n }]);
              setTimeout(() => dismissToast(key), TOAST_TTL_MS);
              showDesktop(n);
              break;
            }
            case "read":
              setReadIds((prev) => new Set([...prev, ...(payload.ids as number[])]));
              void refreshCount();
              break;
            case "read_all":
              setReadAllUpTo((prev) => Math.max(prev, payload.upToId as number));
              void refreshCount();
              break;
          }
        },
      });
    })();

    return () => {
      cancelled = true;
      close?.();
      setStatus("closed");
    };
  }, [enabled, dismissToast, refreshCount, showDesktop]);

  // "(3) vetautet.vn ..." in the tab title so a background tab still signals new orders.
  useEffect(() => {
    if (!enabled) return;
    const base = document.title.replace(/^\(\d+\)\s*/, "");
    document.title = unreadCount > 0 ? `(${unreadCount}) ${base}` : base;
  }, [enabled, unreadCount]);

  const markRead = useCallback(
    async (id: number) => {
      setReadIds((prev) => new Set(prev).add(id));
      await apiPatchNoBody(`/admin/notifications/${id}/read`);
      await refreshCount();
    },
    [refreshCount],
  );

  const markAllRead = useCallback(async () => {
    const top = recent[0]?.id ?? 0;
    setReadAllUpTo((prev) => Math.max(prev, top));
    setUnreadCount(0);
    await apiPost("/admin/notifications/read-all");
    await refreshCount();
  }, [recent, refreshCount]);

  const requestDesktopPermission = useCallback(async () => {
    if (!("Notification" in window)) return;
    setDesktopPermission(await Notification.requestPermission());
  }, []);

  const value = useMemo<AdminNotificationsValue>(
    () => ({
      recent,
      unreadCount,
      status,
      toasts,
      isRead,
      markRead,
      markAllRead,
      dismissToast,
      desktopPermission,
      requestDesktopPermission,
    }),
    [recent, unreadCount, status, toasts, isRead, markRead, markAllRead, dismissToast, desktopPermission, requestDesktopPermission],
  );

  return <AdminNotificationsContext.Provider value={value}>{children}</AdminNotificationsContext.Provider>;
}

export function useAdminNotifications(): AdminNotificationsValue {
  const ctx = useContext(AdminNotificationsContext);
  if (!ctx) throw new Error("useAdminNotifications must be used within AdminNotificationsProvider");
  return ctx;
}
