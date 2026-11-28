"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LogOut,
  Search,
  ShieldCheck,
  Ticket,
  TicketCheck,
  TrainFront,
  User as UserIcon,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { resolveApiUrl } from "@/lib/api-client";
import { cn } from "@/components/ui/cn";
import { buttonClasses } from "@/components/ui/Button";
import { ThemeToggle } from "@/components/ThemeToggle";

const navItems = [
  { href: "/", label: "Tìm chuyến", icon: Search, authOnly: false },
  { href: "/tickets", label: "Vé lẻ", icon: Ticket, authOnly: false },
  { href: "/orders", label: "My Orders", icon: TicketCheck, authOnly: true },
  { href: "/profile", label: "Profile", icon: UserIcon, authOnly: true },
  { href: "/admin", label: "Admin", icon: ShieldCheck, authOnly: true, adminOnly: true },
];

export function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, user, role, logout, isLoading } = useAuth();

  if (pathname === "/login" || pathname === "/register") {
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
    <header className="sticky top-0 z-20 border-b border-border bg-surface">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <TrainFront className="h-4 w-4" />
          </span>
          <span className="text-lg font-bold tracking-tight text-foreground">
            vetautet
          </span>
        </Link>

        <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {navItems.map((item) => {
            if (item.authOnly && !isAuthenticated) return null;
            if (item.adminOnly && role !== "ADMIN") return null;
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary-light text-primary"
                    : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-3">
          <ThemeToggle />
          {isLoading ? null : isAuthenticated ? (
            <>
              <div className="flex items-center gap-2">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={user?.username ?? "Avatar"}
                    className="h-8 w-8 rounded-full object-cover ring-2 ring-border"
                  />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-light text-xs font-semibold text-primary ring-2 ring-border">
                    {(user?.username ?? "?").slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="hidden text-sm font-medium text-foreground md:inline">
                  {user?.username ?? "..."}
                </span>
              </div>
              <button
                onClick={handleLogout}
                title="Logout"
                className={buttonClasses("outline", "sm", "gap-1.5")}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className={buttonClasses("ghost", "sm")}>
                Login
              </Link>
              <Link href="/register" className={buttonClasses("primary", "sm")}>
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
