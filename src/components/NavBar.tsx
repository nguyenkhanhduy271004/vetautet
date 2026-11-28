"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Headphones,
  LogOut,
  Search,
  ShieldCheck,
  Ticket,
  TicketCheck,
  TrainFront,
  User as UserIcon,
  Zap,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { resolveApiUrl } from "@/lib/api-client";
import { cn } from "@/components/ui/cn";
import { ThemeToggle } from "@/components/ThemeToggle";

const navItems = [
  { href: "/", label: "Tìm vé tàu", icon: Search, authOnly: false },
  { href: "/tickets", label: "Vé Flash Sale", icon: Zap, authOnly: false },
  { href: "/orders", label: "Đơn hàng", icon: TicketCheck, authOnly: true },
  { href: "/profile", label: "Tài khoản", icon: UserIcon, authOnly: true },
  { href: "/admin", label: "Quản trị", icon: ShieldCheck, authOnly: true, adminOnly: true },
];

export function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, user, role, logout, isLoading } = useAuth();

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
    <header className="sticky top-0 z-30 bg-navy text-white shadow-sm">
      <div className="hidden border-b border-white/10 bg-navy-dark/60 text-xs text-white/80 sm:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-1.5 sm:px-6">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <Ticket className="h-3.5 w-3.5 text-accent" />
              Đặt vé tàu Tết &amp; hành trình Bắc - Nam chính hãng
            </span>
            <span className="hidden md:inline text-white/40">|</span>
            <span className="hidden md:inline">Giá vé minh bạch · Giữ chỗ tức thì</span>
          </div>
          <div className="flex items-center gap-1.5 font-medium text-white/90">
            <Headphones className="h-3.5 w-3.5 text-accent" />
            <span>Hỗ trợ đặt vé 24/7</span>
          </div>
        </div>
      </div>

      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-white shadow-sm">
            <TrainFront className="h-5 w-5" />
          </span>
          <div className="flex flex-col leading-none">
            <span className="text-lg font-bold tracking-tight text-white">
              vetautet<span className="text-accent">.vn</span>
            </span>
            <span className="hidden text-[10px] font-medium tracking-wide text-white/70 sm:block">
              VÉ TÀU TRỰC TUYẾN
            </span>
          </div>
        </Link>

        <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pl-2">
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
                  "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-white/15 text-white shadow-inner"
                    : "text-white/80 hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon className={cn("h-4 w-4", active ? "text-accent" : "text-white/75")} />
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2.5">
          <div className="[&_button]:border-white/20 [&_button]:bg-white/10 [&_button]:text-white [&_button]:hover:bg-white/20 [&_button]:hover:text-white">
            <ThemeToggle />
          </div>
          {isLoading ? null : isAuthenticated ? (
            <>
              <Link
                href="/profile"
                className="flex items-center gap-2 rounded-lg px-2 py-1 transition-colors hover:bg-white/10"
              >
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={user?.username ?? "Avatar"}
                    className="h-8 w-8 rounded-full object-cover ring-2 ring-white/30"
                  />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-xs font-bold text-white ring-2 ring-white/30">
                    {(user?.username ?? "?").slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="hidden text-sm font-semibold text-white md:inline">
                  {user?.username ?? "..."}
                </span>
              </Link>
              <button
                onClick={handleLogout}
                title="Đăng xuất"
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Đăng xuất</span>
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium text-white/90 transition-colors hover:bg-white/10 hover:text-white"
              >
                Đăng nhập
              </Link>
              <Link
                href="/register"
                className="inline-flex h-9 items-center rounded-lg bg-accent px-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent-hover"
              >
                Đăng ký
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
