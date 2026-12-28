"use client";

import { useMemo } from "react";
import {
  formatDate,
  formatDay,
  formatDayMonth,
  formatDuration,
  formatRelativeTime,
  formatTime,
  formatVnd,
  formatWeekday,
} from "@/lib/format";
import { useI18n } from "./i18n-provider";

/** The lib/format formatters, bound to the current request's locale. */
export function useFormat() {
  const { locale } = useI18n();
  return useMemo(
    () => ({
      formatVnd: (amount: number | string) => formatVnd(amount, locale),
      formatDate: (iso: string | null | undefined) => formatDate(iso, locale),
      formatDay: (iso: string | null | undefined) => formatDay(iso, locale),
      formatWeekday: (iso: string) => formatWeekday(iso, locale),
      formatTime: (iso: string | null | undefined) => formatTime(iso, locale),
      formatDayMonth: (iso: string | null | undefined) => formatDayMonth(iso, locale),
      formatDuration: (startIso: string, endIso: string) => formatDuration(startIso, endIso, locale),
      formatRelativeTime: (iso: string | null | undefined, now?: number) => formatRelativeTime(iso, locale, now),
    }),
    [locale],
  );
}
