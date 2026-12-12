"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { resolveApiUrl } from "@/lib/api-client";
import { ThemeToggle } from "@/components/ThemeToggle";
import { cn } from "@/components/ui/cn";

const adminTabs = [
  { href: "/admin", label: "Tổng quan", exact: true },
  { href: "/admin/users", label: "Người dùng", exact: false },
  { href: "/admin/saga", label: "Saga và tồn kho", exact: false },
];

export function AdminTopBar() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const avatarUrl = resolveApiUrl(user?.avatarPath);

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/85">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-4 sm:px-6">
        <Link href="/admin" className="flex shrink-0 items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy text-white">
            <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </span>
          <span className="hidden text-base font-semibold text-foreground sm:inline">
            vetautet<span className="text-muted-foreground">.vn</span>
          </span>
          <span className="hidden rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground md:inline">
            Quản trị
          </span>
        </Link>

        <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto sm:pl-4">
          {adminTabs.map((tab) => {
            const active = tab.exact
              ? pathname === tab.href
              : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-9 shrink-0 items-center rounded-lg px-3 text-sm font-medium transition-colors",
                  active
                    ? "bg-surface-hover text-foreground"
                    : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle />
          <div className="flex h-9 items-center gap-2 px-2">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt={user?.username ?? "Avatar"}
                className="h-7 w-7 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-hover text-xs font-medium text-foreground">
                {(user?.username ?? "?").slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="hidden text-sm font-medium text-foreground md:inline">
              {user?.username ?? "…"}
            </span>
          </div>
          <button
            onClick={handleLogout}
            title="Đăng xuất"
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.5} />
            <span className="hidden sm:inline">Đăng xuất</span>
          </button>
        </div>
      </div>
    </header>
  );
}
