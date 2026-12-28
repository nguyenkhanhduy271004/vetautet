"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { TrainFront } from "lucide-react";
import { apiGet, getErrorMessage } from "@/lib/api-client";
import { discountRoutes, discounts, promotionPhase } from "@/lib/promotion";
import type { HomeResponse, Promotion } from "@/types/api";
import { ErrorBanner } from "@/components/ErrorBanner";
import { PromotionCard } from "@/components/PromotionCard";
import { Coach, Locomotive } from "@/components/TrainArt";
import { EmptyState } from "@/components/ui/EmptyState";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { useI18n } from "@/i18n/i18n-provider";

const ON_NAVY = { windows: "fill-navy", wheels: "fill-white/60" };

/** Every discounted departure, now or announced. Each one leads to the seats of a real trip. */
export default function FlashSalePage() {
  const { t } = useI18n();
  const [promotions, setPromotions] = useState<Promotion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [route, setRoute] = useState("");

  const load = useCallback(() => {
    apiGet<HomeResponse>("/home")
      .then((data) => {
        setPromotions(data.promotions);
        setError(null);
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, []);
  useEffect(load, [load]);

  const routes = discountRoutes(promotions ?? []);
  // A route can disappear when its promotion ends while the page is open.
  const chosen = routes.some((r) => r.key === route) ? route : "";
  const shown = discounts(promotions ?? [], chosen);

  return (
    <div className="flex flex-col">
      <section className="overflow-hidden bg-navy text-white">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-8 px-4 pt-8 sm:px-6 lg:flex-row lg:items-end lg:pt-12">
          <div className="lg:pb-12">
            <h1 className="text-3xl font-semibold sm:text-4xl">{t("tickets.title")}</h1>
            <p className="mt-2 text-white/80">{t("tickets.subtitle")}</p>
          </div>
          {/* The train stands on the lower edge of the band; its tail runs out of the picture on small screens. */}
          <div className="-mb-1 flex shrink-0 justify-end gap-0.5 text-[#a9cbea]">
            <Coach sleeper className="h-14 md:h-16" {...ON_NAVY} />
            <Coach sleeper className="h-14 md:h-16" {...ON_NAVY} />
            <Coach className="h-14 md:h-16" {...ON_NAVY} />
            <Locomotive className="h-14 text-[#e2622c] md:h-16" {...ON_NAVY} />
          </div>
        </div>
      </section>

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-8 sm:px-6">
        {routes.length > 1 && (
          <div className="w-full sm:w-72">
            <Label htmlFor="sale-route">{t("tickets.route")}</Label>
            <Select id="sale-route" value={chosen} onChange={(e) => setRoute(e.target.value)}>
              <option value="">{t("tickets.allRoutes")}</option>
              {routes.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </Select>
          </div>
        )}
        <ErrorBanner message={error} />
        {!promotions && !error && <SkeletonCard />}
        {promotions && shown.length === 0 && (
          <EmptyState
            icon={TrainFront}
            title={t("tickets.emptyTitle")}
            description={t("tickets.emptyDescription")}
            action={
              <Link
                href="/"
                className="mt-2 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
              >
                {t("home.promo.search")}
              </Link>
            }
          />
        )}
        {shown.map((promotion) => (
          <PromotionCard key={`${promotion.id}:${promotionPhase(promotion)}:${chosen}`} promotion={promotion} onChange={load} full />
        ))}
      </div>
    </div>
  );
}
