"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useI18n } from "@/i18n/i18n-provider";
import { useFormat } from "@/i18n/use-format";
import { apiGet } from "@/lib/api-client";
import { isoDay } from "@/lib/date-range";
import { monthsAround, nearestDays, swapDayAndMonth, type TripDay } from "@/lib/trip-dates";
import type { PriceCalendarResponse } from "@/types/api";

/** Shown when a day has no trains: the date with day and month swapped if that one has, and the closest days. */
export function NearestDays({ origin, destination, date, onPick }: { origin: string; destination: string; date: string; onPick: (date: string) => void }) {
  const { t } = useI18n();
  const { formatDay, formatVnd } = useFormat();
  const key = `${origin}:${destination}:${date}`;
  const [found, setFound] = useState<{ key: string; days: TripDay[]; swapped?: TripDay } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const today = isoDay(new Date());
    const qs = `origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}`;
    Promise.all(monthsAround(date, today).map((month) => apiGet<PriceCalendarResponse>(`/trips/search/price-calendar?${qs}&month=${month}`)))
      .then((months) => {
        if (cancelled) return;
        const entries = months.flatMap((m) => m.entries ?? []);
        const swappedDate = swapDayAndMonth(date);
        const swapped = nearestDays(entries, date, today, entries.length).find((d) => d.date === swappedDate);
        setFound({ key, swapped, days: nearestDays(entries, date, today) });
      })
      // Only a hint: when the calendar cannot be read, the empty state stands on its own.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [key, origin, destination, date]);

  if (found?.key !== key || !found.days.length) return null;
  const pick = (d: TripDay) => (
    <Button key={d.date} variant="outline" size="sm" onClick={() => onPick(d.date)}>
      {formatDay(d.date)} · {t("trips.results.fromPrice", { price: formatVnd(d.price) })}
    </Button>
  );
  return (
    <div className="flex flex-col items-center gap-4 text-sm text-muted-foreground">
      {found.swapped && (
        <div className="flex flex-col items-center gap-2">
          <p>{t("trips.results.didYouMean")}</p>
          {pick(found.swapped)}
        </div>
      )}
      <div className="flex flex-col items-center gap-2">
        <p>{t("trips.results.nearestDays")}</p>
        <div className="flex flex-wrap justify-center gap-2">{found.days.filter((d) => d.date !== found.swapped?.date).map(pick)}</div>
      </div>
    </div>
  );
}
