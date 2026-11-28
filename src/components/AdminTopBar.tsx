"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, LogOut, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { resolveApiUrl } from "@/lib/api-client";
import { ThemeToggle } from "@/components/ThemeToggle";

export function AdminTopBar() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const avatarUrl = resolveApiUrl(user?.avatarPath);

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  return (
    <header className="sticky top-0 z-30 bg-navy text-white shadow-sm">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
        <Link href="/admin" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div className="flex flex-col leading-none">
            <span className="text-lg font-bold tracking-tight text-white">
              vetautet<span className="text-accent">.vn</span>
            </span>
            <span className="hidden text-[10px] font-medium tracking-wide text-white/70 sm:block">
              QUẢN TRỊ HỆ THỐNG
            </span>
          </div>
        </Link>

        <div className="flex-1" />

        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            href="/"
            className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
          >
            <ArrowLeftRight className="h-4 w-4" />
            Về trang người dùng
          </Link>
          <div className="[&_button]:border-white/20 [&_button]:bg-white/10 [&_button]:text-white [&_button]:hover:bg-white/20 [&_button]:hover:text-white">
            <ThemeToggle />
          </div>
          <div className="flex items-center gap-2 rounded-lg px-2 py-1">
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
          </div>
          <button
            onClick={handleLogout}
            title="Đăng xuất"
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Đăng xuất</span>
          </button>
        </div>
      </div>
    </header>
  );
}
