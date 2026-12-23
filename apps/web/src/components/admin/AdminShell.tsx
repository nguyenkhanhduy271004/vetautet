"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LogOut, Menu, X } from "lucide-react";
import { AdminNav } from "@/components/admin/AdminNav";
import { NotificationBell } from "@/components/admin/NotificationBell";
import { ErrorBanner } from "@/components/ErrorBanner";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Logo } from "@/components/Logo";
import { Spinner } from "@/components/Spinner";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useAuth } from "@/context/auth-context";
import { resolveApiUrl } from "@/lib/api-client";
import { useI18n } from "@/i18n/i18n-provider";

/** Back-office frame: fixed navigation on the left (a drop-down panel on phones), page on the right. */
export function AdminShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user, role, isLoading, logout } = useAuth();
  const { t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const avatarUrl = resolveApiUrl(user?.avatarPath);

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:grid-rows-[4rem_1fr]">
      <div className="hidden items-center border-b border-r border-border bg-surface px-6 lg:flex">
        <Link href="/admin" className="flex" aria-label={t("admin.tabs.overview")}>
          <Logo />
        </Link>
      </div>

      <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border bg-surface px-4 sm:px-6">
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="admin-menu"
          aria-label={t(menuOpen ? "admin.nav.close" : "admin.nav.open")}
          className="-ml-2 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-foreground hover:bg-surface-hover lg:hidden"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <Link href="/admin" className="flex lg:hidden" aria-label={t("admin.tabs.overview")}>
          <Logo compact />
        </Link>
        <span className="hidden text-sm text-muted-foreground lg:inline">{t("admin.brand")}</span>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <NotificationBell />
          <LanguageSwitcher />
          <ThemeToggle />
          <span className="flex items-center gap-2 pl-1">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="" className="h-7 w-7 rounded-full object-cover" />
            ) : (
              <span className="hidden h-7 w-7 items-center justify-center rounded-full bg-surface-hover text-xs font-medium sm:flex">
                {(user?.username ?? "?").slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="hidden text-sm font-medium md:inline">{user?.username ?? "…"}</span>
          </span>
          <button
            onClick={handleLogout}
            title={t("common.logout")}
            aria-label={t("common.logout")}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      </header>

      <aside className="hidden border-r border-border bg-surface lg:block">
        <div className="sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto px-3 py-6">
          <AdminNav />
        </div>
      </aside>

      {menuOpen && (
        <div id="admin-menu" className="border-b border-border bg-surface px-3 py-4 lg:hidden">
          <AdminNav onNavigate={() => setMenuOpen(false)} />
        </div>
      )}

      <div className="min-w-0 flex-1">
        {isLoading ? (
          <Spinner label={t("common.loadingAdmin")} />
        ) : role !== "ADMIN" ? (
          <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
            <ErrorBanner message={t("common.adminOnly")} />
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
