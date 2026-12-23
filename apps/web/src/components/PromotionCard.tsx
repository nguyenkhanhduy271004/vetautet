"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { seatClassLabel } from "@/components/SeatMap";
import { useI18n } from "@/i18n/i18n-provider";
import { useFormat } from "@/i18n/use-format";
import { promotionPhase, timeLeft, vietnamTime } from "@/lib/promotion";
import type { Promotion, PromotionItem } from "@/types/api";

const SHOWN = 4;

function Countdown({ until, onEnd }: { until: number; onEnd: () => void }) {
  const { t } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  const over = now >= until;

  useEffect(() => {
    if (over) {
      onEnd();
      return;
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [over, onEnd]);

  const { days, hours, minutes, seconds } = timeLeft(until, now);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <span className="font-mono text-3xl font-semibold tabular-nums">
      {days > 0 && <span className="mr-2">{t("home.promo.days", { count: days })}</span>}
      {pad(hours)}:{pad(minutes)}:{pad(seconds)}
    </span>
  );
}

/**
 * One promotion: what it is and how long it lasts on the left, the discounted departures on the right, each a link
 * straight to its seats. `onChange` runs when it starts or ends, so the page can fetch what is true now.
 */
export function PromotionCard({ promotion, onChange }: { promotion: Promotion; onChange: () => void }) {
  const { t } = useI18n();
  const { formatDate, formatVnd } = useFormat();
  const running = promotionPhase(promotion) === "running";
  const items = promotion.items.slice(0, SHOWN);

  const href = (item: PromotionItem) =>
    `/trips/${item.tripId}?${new URLSearchParams({
      origin: item.originCode,
      destination: item.destinationCode,
      date: item.departureTime.slice(0, 10),
      ticketItemId: String(item.ticketItemId),
    })}`;

  return (
    <article className="grid grid-cols-1 overflow-hidden rounded-2xl border border-border bg-surface md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="flex flex-col bg-[#c2410c] p-6 text-white">
        <p className="text-sm">{t(`home.promo.kind.${promotion.kind}`)}</p>
        <h2 className="mt-1 text-2xl font-semibold leading-snug">{promotion.name}</h2>
        {promotion.description && <p className="mt-2 text-sm leading-relaxed">{promotion.description}</p>}
        <div className="mt-auto pt-6">
          <p className="text-sm">{t(running ? "home.promo.endsIn" : "home.promo.startsIn")}</p>
          <Countdown until={vietnamTime(running ? promotion.endsAt : promotion.startsAt)} onEnd={onChange} />
          <p className="mt-1 text-sm">
            {t(running ? "home.promo.until" : "home.promo.from", { time: formatDate(running ? promotion.endsAt : promotion.startsAt) })}
          </p>
        </div>
      </div>

      {items.length > 0 ? (
        <div className="flex flex-col">
          <ul className="flex-1 divide-y divide-border">
            {items.map((item) => (
              <li key={item.ticketItemId}>
                <Link href={href(item)} className="group flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-surface-hover">
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block font-medium text-foreground">
                      {item.originName} → {item.destinationName}
                    </span>
                    <span className="block text-muted-foreground">
                      {item.trainName}, {formatDate(item.departureTime)} · {seatClassLabel(t, item.seatClass)}
                    </span>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    <span className="block text-xs text-muted-foreground line-through">{formatVnd(item.regularPrice)}</span>
                    <span className="block font-semibold text-accent">{formatVnd(item.salePrice)}</span>
                  </span>
                  <ArrowRight className="hidden h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground sm:block" />
                </Link>
              </li>
            ))}
          </ul>
          <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">
            {!running && <>{t("home.promo.notYet")} </>}
            {promotion.itemCount > items.length && t("home.promo.more", { count: promotion.itemCount - items.length })}
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-start justify-center gap-4 p-6">
          <p className="text-sm text-muted-foreground">{t("home.promo.searchHint")}</p>
          <Link href="/trips" className="inline-flex h-10 items-center gap-2 rounded-lg border border-border-strong px-4 text-sm font-medium text-foreground hover:bg-surface-hover">
            {t("home.promo.search")}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}
    </article>
  );
}
