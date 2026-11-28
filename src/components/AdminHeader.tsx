"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GitBranch, LayoutDashboard, ShieldCheck, Ticket, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/cn";

const adminTabs = [
  { href: "/admin", label: "Tổng quan", icon: LayoutDashboard, exact: true },
  { href: "/admin/users", label: "Người dùng", icon: Users, exact: false },
  { href: "/admin/saga", label: "Saga & Tồn kho", icon: GitBranch, exact: false },
  { href: "/tickets", label: "Vé mở bán", icon: Ticket, exact: false },
];

export function AdminHeader({
  title,
  description,
  icon: Icon = ShieldCheck,
}: {
  title: string;
  description: string;
  icon?: LucideIcon;
}) {
  const pathname = usePathname();

  return (
    <div className="mb-6 flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5 shadow-[var(--shadow-card)]">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy text-white shadow-sm">
            <Icon className="h-5 w-5 text-accent" />
          </span>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-accent-hover">
              Khu vực quản trị
            </span>
            <h1 className="text-xl font-bold text-foreground sm:text-2xl">{title}</h1>
            <p className="text-xs text-muted-foreground sm:text-sm">{description}</p>
          </div>
        </div>
      </div>

      <nav className="flex flex-wrap gap-1.5 border-t border-border pt-3">
        {adminTabs.map((tab) => {
          const TabIcon = tab.icon;
          const active = tab.exact
            ? pathname === tab.href
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-surface-muted text-muted-foreground hover:bg-surface-hover hover:text-foreground",
              )}
            >
              <TabIcon className="h-3.5 w-3.5" />
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
