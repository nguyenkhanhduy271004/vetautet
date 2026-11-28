"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CheckCircle2, Lock, ShieldCheck, TrainFront } from "lucide-react";

export function SiteFooter() {
  const pathname = usePathname();
  if (pathname === "/login" || pathname === "/register" || pathname.startsWith("/admin")) {
    return null;
  }

  return (
    <footer className="mt-14 border-t border-border bg-surface text-sm text-muted-foreground">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy text-white">
                <TrainFront className="h-4 w-4" />
              </span>
              <span className="text-lg font-bold text-foreground">
                vetautet<span className="text-accent">.vn</span>
              </span>
            </Link>
            <p className="mt-3 max-w-md text-xs leading-relaxed text-muted-foreground">
              Nền tảng đặt vé tàu hỏa trực tuyến phục vụ cao điểm Tết và hành trình xuyên Việt.
              Tìm chuyến theo ga, giữ chỗ tức thì, theo dõi trạng thái xử lý đơn hàng theo thời gian thực.
            </p>
            <div className="mt-4 flex flex-wrap gap-3 text-xs font-medium text-foreground">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-surface-muted px-2.5 py-1 border border-border">
                <ShieldCheck className="h-3.5 w-3.5 text-success" />
                Giá niêm yết minh bạch
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-surface-muted px-2.5 py-1 border border-border">
                <Lock className="h-3.5 w-3.5 text-primary" />
                Thanh toán bảo mật
              </span>
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-foreground">
              Dịch vụ đặt vé
            </h3>
            <ul className="flex flex-col gap-2 text-xs">
              <li>
                <Link href="/" className="hover:text-primary hover:underline">
                  Tìm kiếm chuyến tàu
                </Link>
              </li>
              <li>
                <Link href="/tickets" className="hover:text-primary hover:underline">
                  Săn vé Flash Sale
                </Link>
              </li>
              <li>
                <Link href="/orders" className="hover:text-primary hover:underline">
                  Tra cứu đơn hàng
                </Link>
              </li>
              <li>
                <Link href="/profile" className="hover:text-primary hover:underline">
                  Quản lý tài khoản
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-foreground">
              Phương thức hỗ trợ
            </h3>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
              {["VNPay", "MoMo", "Thẻ tín dụng", "Tiền mặt", "Vé điện tử"].map((method) => (
                <span
                  key={method}
                  className="rounded border border-border bg-surface-muted px-2 py-1 text-foreground"
                >
                  {method}
                </span>
              ))}
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-success">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              Cập nhật tồn kho &amp; trạng thái đơn tự động
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-2 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <span>&copy; {new Date().getFullYear()} vetautet.vn — Nền tảng đặt vé tàu trực tuyến.</span>
          <span>Đặt vé nhanh · Minh bạch · An tâm hành trình</span>
        </div>
      </div>
    </footer>
  );
}
