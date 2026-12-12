"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TrainFront } from "lucide-react";

export function SiteFooter() {
  const pathname = usePathname();
  if (pathname === "/login" || pathname === "/register" || pathname.startsWith("/admin")) {
    return null;
  }

  return (
    <footer className="mt-24 border-t border-border bg-surface text-sm text-muted-foreground">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <Link href="/" className="inline-flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy text-white">
                <TrainFront className="h-[18px] w-[18px]" strokeWidth={1.5} />
              </span>
              <span className="text-base font-semibold text-foreground">
                vetautet<span className="text-muted-foreground">.vn</span>
              </span>
            </Link>
            <p className="mt-4 max-w-md leading-relaxed">
              Đặt vé tàu hỏa trực tuyến cho mùa Tết và hành trình xuyên Việt. Tìm chuyến theo ga,
              giữ chỗ ngay khi đặt và theo dõi trạng thái đơn hàng.
            </p>
          </div>

          <div>
            <h3 className="mb-4 font-medium text-foreground">Đặt vé</h3>
            <ul className="flex flex-col gap-2">
              {[
                ["/", "Tìm chuyến tàu"],
                ["/tickets", "Vé Flash Sale"],
                ["/orders", "Đơn hàng của tôi"],
                ["/profile", "Tài khoản"],
              ].map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="transition-colors hover:text-foreground">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="mb-4 font-medium text-foreground">Thanh toán</h3>
            <p className="leading-relaxed">VNPay, MoMo, thẻ tín dụng, tiền mặt</p>
          </div>
        </div>

        <div className="mt-12 border-t border-border pt-6 text-xs">
          &copy; {new Date().getFullYear()} vetautet.vn
        </div>
      </div>
    </footer>
  );
}
