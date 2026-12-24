import type { PriceCalendarEntry } from "@/types/api";

export interface TripDay {
  date: string;
  price: number;
}

const MONTHS_BEFORE = 5;
const MONTHS_AFTER = 2;

/** The months (yyyy-MM) to look through for trains close to `date`; months that are over are left out. */
export function monthsAround(date: string, today: string): string[] {
  const index = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
  const first = Math.max(index(today), index(date) - MONTHS_BEFORE);
  const last = Math.max(first, index(date) + MONTHS_AFTER);
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const month = first + i;
    return `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, "0")}`;
  });
}

/** The `count` days closest to `date` that have trains, in calendar order. */
export function nearestDays(entries: PriceCalendarEntry[], date: string, today: string, count = 3): TripDay[] {
  const gap = (d: string) => Math.abs(Date.parse(d) - Date.parse(date));
  return entries
    .map((e) => ({ date: e.date.slice(0, 10), price: e.lowestPrice }))
    .filter((d) => d.price > 0 && d.date >= today && d.date !== date)
    .sort((a, b) => gap(a.date) - gap(b.date))
    .slice(0, count)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** 2 May for 5 February and the other way round: people mix up dd/mm and mm/dd. Null when that is no other date. */
export function swapDayAndMonth(date: string): string | null {
  const [year, month, day] = date.split("-");
  return Number(day) > 12 || day === month ? null : `${year}-${day}-${month}`;
}
