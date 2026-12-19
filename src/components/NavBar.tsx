"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LogOut,
  Search,
  TicketCheck,
  TrainFront,
  User as UserIcon,
  Zap,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { resolveApiUrl } from "@/lib/api-client";
import { cn } from "@/components/ui/cn";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";

const navItems: { href: string; label: MessageKey; icon: typeof Search; authOnly: boolean }[] = [
  { href: "/", label: "nav.searchTrips", icon: Search, authOnly: false },
  { href: "/tickets", label: "nav.flashSale", icon: Zap, authOnly: false },
  { href: "/orders", label: "nav.orders", icon: TicketCheck, authOnly: true },
  { href: "/profile", label: "nav.account", icon: UserIcon, authOnly: true },
];

export function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, user, logout, isLoading } = useAuth();
  const { t } = useI18n();

  if (pathname === "/login" || pathname === "/register" || pathname.startsWith("/admin")) {
    return null;
  }

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/" || pathname.startsWith("/trips")
      : pathname === href || pathname.startsWith(`${href}/`);
  const avatarUrl = resolveApiUrl(user?.avatarPath);

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/85">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label={t("nav.homeAria")}>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy text-white">
            <TrainFront className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </span>
          <span className="hidden text-base font-semibold text-foreground sm:inline">
            vetautet<span className="text-muted-foreground">.vn</span>
          </span>
        </Link>

        <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto sm:pl-4">
          {navItems.map((item) => {
            if (item.authOnly && !isAuthenticated) return null;
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors",
                  active
                    ? "bg-surface-hover text-foreground"
                    : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4" strokeWidth={1.5} />
                <span className="hidden sm:inline">{t(item.label)}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <LanguageSwitcher />
          <ThemeToggle />
          {isLoading ? null : isAuthenticated ? (
            <>
              <Link
                href="/profile"
                className="flex h-9 items-center gap-2 rounded-lg px-2 transition-colors hover:bg-surface-hover"
              >
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={user?.username ?? t("nav.avatarAlt")}
                    className="h-7 w-7 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-hover text-xs font-medium text-foreground">
                    {(user?.username ?? "?").slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="hidden text-sm font-medium text-foreground md:inline">
                  {user?.username ?? "..."}
                </span>
              </Link>
              <button
                onClick={handleLogout}
                title={t("common.logout")}
                className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.5} />
                <span className="hidden sm:inline">{t("common.logout")}</span>
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex h-9 items-center px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {t("common.login")}
              </Link>
              <Link
                href="/register"
                className="inline-flex h-9 items-center rounded-lg bg-navy px-4 text-sm font-medium text-white transition-colors hover:bg-navy-dark"
              >
                {t("common.register")}
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
