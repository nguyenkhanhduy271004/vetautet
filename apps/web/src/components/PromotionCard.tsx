"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { seatClassLabel } from "@/components/SeatMap";
import { Coach, isSleeper } from "@/components/TrainArt";
import { useI18n } from "@/i18n/i18n-provider";
import { useFormat } from "@/i18n/use-format";
import { discountedTrips, promotionPhase, ticketsLeft, timeLeft, vietnamTime } from "@/lib/promotion";
import type { Promotion, PromotionItem } from "@/types/api";

const SHOWN = 3;
const PAGE = 10;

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
    <span className="whitespace-nowrap font-mono text-2xl font-medium tabular-nums text-foreground">
      {days > 0 && `${t("home.promo.days", { count: days })} `}
      {pad(hours)}:{pad(minutes)}:{pad(seconds)}
    </span>
  );
}

/** One seat class of a trip, drawn as its coach, linking straight to its seats. */
function Fare({ item }: { item: PromotionItem }) {
  const { t } = useI18n();
  const { formatVnd } = useFormat();
  const href = `/trips/${item.tripId}?${new URLSearchParams({
    origin: item.originCode,
    destination: item.destinationCode,
    date: item.departureTime.slice(0, 10),
    ticketItemId: String(item.ticketItemId),
  })}`;
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <Coach
        sleeper={isSleeper(item.seatClass)}
        className="w-14 text-coach-idle transition-colors group-hover:text-berth group-focus-visible:text-berth"
      />
      <span className="min-w-0">
        <span className="sr-only">{item.trainName} </span>
        <span className="block text-sm text-foreground">{seatClassLabel(t, item.seatClass)}</span>
        <span className="block whitespace-nowrap tabular-nums">
          <span className="font-semibold text-accent">{formatVnd(item.salePrice)}</span>{" "}
          <s className="ml-1 text-xs text-muted-foreground">{formatVnd(item.regularPrice)}</s>
        </span>
      </span>
    </Link>
  );
}

/**
 * One promotion as a station timetable: a line per departure, a coach per discounted seat class.
 * `full` lets the customer page through every departure; otherwise the rest is on /tickets.
 * `onChange` runs when it starts or ends, so the page can fetch what is true now.
 */
export function PromotionCard({
  promotion,
  onChange,
  full = false,
}: {
  promotion: Promotion;
  onChange: () => void;
  full?: boolean;
}) {
  const { t } = useI18n();
  const { formatDate, formatTime, formatWeekday } = useFormat();
  const running = promotionPhase(promotion) === "running";
  const left = ticketsLeft(promotion);
  const [shown, setShown] = useState(full ? PAGE : SHOWN);
  const all = discountedTrips(promotion.items);
  const trips = all.slice(0, shown);
  const hidden = all.length - trips.length;
  const more = t("home.promo.more", { count: hidden });
  const moreClass = "cursor-pointer text-sm font-medium text-primary underline-offset-4 hover:underline";

  return (
    <article>
      <header className="flex flex-col gap-4 pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-8">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-foreground sm:text-2xl">{promotion.name}</h2>
          {promotion.description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{promotion.description}</p>}
          {!running && <p className="mt-1 text-sm text-muted-foreground">{t("home.promo.notYet")}</p>}
          {left !== null && <p className="mt-1 text-sm font-medium text-accent">{t("home.promo.left", { count: left })}</p>}
        </div>
        <div className="shrink-0 text-sm text-muted-foreground sm:text-right">
          <p className="flex items-baseline gap-3 sm:justify-end">
            {t(running ? "home.promo.endsIn" : "home.promo.startsIn")}
            <Countdown until={vietnamTime(running ? promotion.endsAt : promotion.startsAt)} onEnd={onChange} />
          </p>
          <p className="tabular-nums">
            {t(running ? "home.promo.until" : "home.promo.from", { time: formatDate(running ? promotion.endsAt : promotion.startsAt) })}
          </p>
        </div>
      </header>

      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        {trips.length > 0 ? (
          <ul>
            {trips.map(({ trip, fares }, i) => {
              const day = trip.departureTime.slice(0, 10);
              const newDay = i === 0 || trips[i - 1].trip.departureTime.slice(0, 10) !== day;
              return (
                <li key={trip.tripId} className="border-t border-border first:border-t-0">
                  {newDay && (
                    <h3 className="border-b border-border bg-surface-muted px-4 py-2 text-sm font-medium text-foreground sm:px-6">
                      {formatWeekday(trip.departureTime)}
                    </h3>
                  )}
                  <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:grid-cols-[5rem_minmax(0,1fr)_33rem]">
                    <p className="font-mono text-2xl font-medium tabular-nums text-foreground">{formatTime(trip.departureTime)}</p>
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">
                        {trip.originName} → {trip.destinationName}
                      </p>
                      <p className="text-sm text-muted-foreground">{t("tickets.train", { name: trip.trainName })}</p>
                    </div>
                    <div className="col-span-2 -mx-2 grid gap-x-2 sm:grid-cols-2 lg:col-span-1 lg:mx-0">
                      {fares.map((item) => (
                        <Fare key={item.ticketItemId} item={item} />
                      ))}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">{t("home.promo.searchHint")}</p>
            <Link
              href="/trips"
              className="inline-flex h-10 shrink-0 items-center rounded-lg border border-border-strong! px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-hover"
            >
              {t("home.promo.search")}
            </Link>
          </div>
        )}
        {hidden > 0 && (
          <div className="border-t border-border px-4 py-3 sm:px-6">
            {full ? (
              <button type="button" onClick={() => setShown(shown + PAGE)} className={moreClass}>
                {more}
              </button>
            ) : (
              <Link href="/tickets" className={moreClass}>
                {more}
              </Link>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
