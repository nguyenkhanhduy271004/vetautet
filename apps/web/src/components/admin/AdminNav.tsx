"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BookOpenText,
  LayoutDashboard,
  Languages,
  ReceiptText,
  TicketPercent,
  TrainFront,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/components/ui/cn";
import { useAdminNotifications } from "@/context/admin-notifications-context";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";

/** Ordered by how often they are opened during a sale; the plumbing comes last. */
const GROUPS: { title: MessageKey; links: { href: string; label: MessageKey; icon: LucideIcon }[] }[] = [
  {
    title: "admin.nav.sales",
    links: [
      { href: "/admin", label: "admin.tabs.overview", icon: LayoutDashboard },
      { href: "/admin/orders", label: "admin.tabs.orders", icon: ReceiptText },
      { href: "/admin/trips", label: "admin.tabs.trips", icon: TrainFront },
      { href: "/admin/promotions", label: "admin.tabs.promotions", icon: TicketPercent },
    ],
  },
  {
    title: "admin.nav.customers",
    links: [
      { href: "/admin/users", label: "admin.tabs.users", icon: Users },
      { href: "/admin/notifications", label: "admin.tabs.notifications", icon: Bell },
      { href: "/admin/knowledge", label: "admin.tabs.knowledge", icon: BookOpenText },
    ],
  },
  {
    title: "admin.nav.system",
    links: [
      { href: "/admin/i18n", label: "admin.tabs.i18n", icon: Languages },
      { href: "/admin/saga", label: "admin.tabs.saga", icon: Wrench },
    ],
  },
];

export function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { t } = useI18n();
  const { unreadCount } = useAdminNotifications();

  return (
    <nav aria-label={t("admin.nav.label")} className="flex flex-col gap-6">
      {GROUPS.map((group) => (
        <div key={group.title}>
          <p className="px-3 pb-1.5 text-xs font-medium text-muted-foreground">{t(group.title)}</p>
          <ul className="flex flex-col gap-0.5">
            {group.links.map(({ href, label, icon: Icon }) => {
              const active = href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      active
                        ? "bg-primary-light font-semibold text-primary"
                        : "font-medium text-foreground hover:bg-surface-hover",
                    )}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
                    <span className="min-w-0 flex-1 truncate">{t(label)}</span>
                    {href === "/admin/notifications" && unreadCount > 0 && (
                      <span className="text-xs font-semibold tabular-nums text-accent">{unreadCount > 99 ? "99+" : unreadCount}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
