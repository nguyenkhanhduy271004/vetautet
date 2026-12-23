export interface DateRange {
  from: string;
  to: string;
}

/** Local calendar day as yyyy-MM-dd. */
export function isoDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The last `days` days, today included. */
export function lastDays(days: number, today = new Date()): DateRange {
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days + 1);
  return { from: isoDay(from), to: isoDay(today) };
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The range in the URL, or `fallback` when it is missing or reversed. */
export function readRange(params: URLSearchParams, fallback: DateRange): DateRange {
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  return ISO_DAY.test(from) && ISO_DAY.test(to) && from <= to ? { from, to } : fallback;
}
