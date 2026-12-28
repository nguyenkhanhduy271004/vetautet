import { INTL_LOCALE, type Locale } from "@/i18n/config";

// Pure formatters: the locale is always passed in (components get pre-bound versions from
// useFormat()), never read from shared module state, so concurrent server renders for vi and
// en users can't leak each other's language.

export function formatVnd(amount: number | string, locale: Locale): string {
  const n = typeof amount === "string" ? parseFloat(amount) : amount;
  if (Number.isNaN(n)) return String(amount);
  return new Intl.NumberFormat(INTL_LOCALE[locale]).format(n) + " ₫";
}

export function formatDate(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(INTL_LOCALE[locale], {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Formats an ISO timestamp as just the time portion, e.g. "14:05". */
export function formatTime(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString(INTL_LOCALE[locale], { hour: "2-digit", minute: "2-digit" });
}

/** Formats an ISO timestamp as a short date, e.g. "20/12". */
export function formatDayMonth(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(INTL_LOCALE[locale], { day: "2-digit", month: "2-digit" });
}

/** A calendar day (yyyy-MM-dd) with its year, never ambiguous: "05/02/2027", in English "5 Feb 2027". */
export function formatDay(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return "-";
  const [year, month, day] = iso.slice(0, 10).split("-");
  if (locale === "vi") return `${day}/${month}/${year}`;
  return new Date(Number(year), Number(month) - 1, Number(day)).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** A calendar day with its weekday, e.g. "Thứ Năm, 28/01/2027". */
export function formatWeekday(iso: string, locale: Locale): string {
  const weekday = new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(INTL_LOCALE[locale], { weekday: "long" });
  return `${weekday}, ${formatDay(iso, locale)}`;
}

/** Computes a human-readable duration (e.g. "2h 15m") between two ISO timestamps. */
export function formatDuration(startIso: string, endIso: string, locale: Locale): string {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return "-";
  const totalMinutes = Math.round((end - start) / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const minuteUnit = locale === "vi" ? "p" : "m";
  if (hours <= 0) return `${minutes}${minuteUnit}`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}${minuteUnit}`;
}

/** "vừa xong"/"just now", "5 phút trước"/"5 minutes ago"... falls back to the full date after a week. */
export function formatRelativeTime(iso: string | null | undefined, locale: Locale, now = Date.now()): string {
  if (!iso) return "-";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return iso;
  const seconds = Math.round((t - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return locale === "vi" ? "vừa xong" : "just now";
  const relativeFormatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (abs < 3600) return relativeFormatter.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return relativeFormatter.format(Math.round(seconds / 3600), "hour");
  if (abs < 7 * 86400) return relativeFormatter.format(Math.round(seconds / 86400), "day");
  return formatDate(iso, locale);
}

const TERMINAL_STATUSES = new Set(["COMPLETED", "CANCELLED", "EXPIRED", "FAILED"]);

export function isTerminalOrderStatus(status: string | null | undefined): boolean {
  if (!status) return false;
  return TERMINAL_STATUSES.has(status.toUpperCase());
}
