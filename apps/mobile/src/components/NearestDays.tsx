import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useI18n } from "@/context/i18n";
import { api, qs } from "@/lib/api";
import { formatDayMonth, formatVndShort, todayIso, weekday } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { PriceCalendarResponse } from "@/lib/types";
import { Button, Text } from "./ui";

const MONTHS_BEFORE = 5;
const MONTHS_AFTER = 2;
const MAX_DAYS = 3;

/** The months to look through, before and after `date`; months that are over are left out. */
function monthsAround(date: string, today: string): string[] {
  const index = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
  const first = Math.max(index(today), index(date) - MONTHS_BEFORE);
  const last = Math.max(first, index(date) + MONTHS_AFTER);
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const month = first + i;
    return `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, "0")}`;
  });
}

/** Shown when a day has no trains: the closest days that do, with their lowest fare. */
export function NearestDays({ origin, destination, date, onPick }: { origin: string; destination: string; date: string; onPick: (date: string) => void }) {
  const { t } = useI18n();
  const key = `${origin}:${destination}:${date}`;
  const [found, setFound] = useState<{ key: string; days: { date: string; price: number }[] | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const today = todayIso();
    const gap = (d: string) => Math.abs(Date.parse(d) - Date.parse(date));
    Promise.all(monthsAround(date, today).map((month) => api.get<PriceCalendarResponse>(`/trips/search/price-calendar${qs({ origin, destination, month })}`)))
      .then((months) => {
        const days = months
          .flatMap((m) => m.entries ?? [])
          .map((e) => ({ date: e.date.slice(0, 10), price: e.lowestPrice }))
          .filter((d) => d.date >= today && d.date !== date && d.price > 0)
          .sort((a, b) => gap(a.date) - gap(b.date))
          .slice(0, MAX_DAYS)
          .sort((a, b) => a.date.localeCompare(b.date));
        if (!cancelled) setFound({ key, days });
      })
      // Only a hint: when the calendar cannot be read, say nothing rather than "no trains".
      .catch(() => !cancelled && setFound({ key, days: null }));
    return () => {
      cancelled = true;
    };
  }, [key, origin, destination, date]);

  if (found?.key !== key) return <ActivityIndicator color={colors.navy} />;
  if (!found.days) return null;
  if (!found.days.length)
    return (
      <Text v="small" color={colors.text2} style={{ textAlign: "center" }}>
        {t("trips.noDays")}
      </Text>
    );
  return (
    <View style={{ gap: 8, alignSelf: "stretch" }}>
      <Text v="small" color={colors.text2} style={{ textAlign: "center" }}>
        {t("trips.nearDays")}
      </Text>
      {found.days.map((d) => (
        <Button key={d.date} kind="secondary" title={`${weekday(d.date)} ${formatDayMonth(d.date)} · ${t("trip.from", { price: formatVndShort(d.price) })}`} onPress={() => onPick(d.date)} />
      ))}
    </View>
  );
}
