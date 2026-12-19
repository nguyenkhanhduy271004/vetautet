"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TrainFront } from "lucide-react";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";

const FOOTER_LINKS: [string, MessageKey][] = [
  ["/", "nav.footer.findTrips"],
  ["/tickets", "nav.footer.flashSale"],
  ["/orders", "nav.footer.myOrders"],
  ["/profile", "nav.footer.account"],
];

export function SiteFooter() {
  const pathname = usePathname();
  const { t } = useI18n();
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
              {t("nav.footer.tagline")}
            </p>
          </div>

          <div>
            <h3 className="mb-4 font-medium text-foreground">{t("nav.footer.booking")}</h3>
            <ul className="flex flex-col gap-2">
              {FOOTER_LINKS.map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="transition-colors hover:text-foreground">
                    {t(label)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="mb-4 font-medium text-foreground">{t("nav.footer.payment")}</h3>
            <p className="leading-relaxed">{t("nav.footer.paymentMethods")}</p>
          </div>
        </div>

        <div className="mt-12 border-t border-border pt-6 text-xs">
          &copy; {new Date().getFullYear()} vetautet.vn
        </div>
      </div>
    </footer>
  );
}
