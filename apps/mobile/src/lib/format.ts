import { getLocale } from "./i18n";

// Formatting helpers for the current app language. Date math is done on local calendar days.
// A component using them must also call useI18n(), so that it re-renders when the language changes.

const isEn = () => getLocale() === "en";

export function formatVnd(amount: number | string | null | undefined): string {
  const n = typeof amount === "string" ? parseFloat(amount) : amount ?? NaN;
  if (Number.isNaN(n)) return String(amount ?? "-");
  const digits = Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, isEn() ? "," : ".");
  return isEn() ? `₫${digits}` : `${digits}₫`;
}

/** 1150000 -> "1,15tr" ("1.15M" in English), 790000 -> "790k" (compact chips / calendar). */
export function formatVndShort(amount: number): string {
  if (!amount) return "-";
  if (amount >= 1_000_000) {
    const v = Math.round((amount / 1_000_000) * 100) / 100;
    return isEn() ? `${v}M` : `${v.toString().replace(".", ",")}tr`;
  }
  return `${Math.round(amount / 1000)}k`;
}

const WEEKDAYS = {
  vi: ["CN", "T2", "T3", "T4", "T5", "T6", "T7"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
};
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Calendar column headers, Monday first. */
export function weekdayHeaders(): string[] {
  const [sunday, ...rest] = WEEKDAYS[getLocale()];
  return [...rest, sunday];
}

/** "2027-02" -> "Tháng 2/2027" or "February 2027" */
export function formatMonth(month: string): string {
  const [y, m] = month.split("-");
  return isEn() ? `${MONTHS_EN[Number(m) - 1]} ${y}` : `Tháng ${Number(m)}/${y}`;
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function toDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  // "yyyy-MM-dd" must be read as a local day, not UTC midnight.
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatTime(iso: string | null | undefined): string {
  const d = toDate(iso);
  return d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : "-";
}

export function formatDayMonth(iso: string | null | undefined): string {
  const d = toDate(iso);
  return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}` : "-";
}

export function formatDate(iso: string | null | undefined): string {
  const d = toDate(iso);
  return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : "-";
}

export function formatDateTime(iso: string | null | undefined): string {
  const d = toDate(iso);
  return d ? `${formatTime(iso)} · ${formatDate(iso)}` : "-";
}

export function weekday(iso: string | null | undefined): string {
  const d = toDate(iso);
  return d ? WEEKDAYS[getLocale()][d.getDay()] : "";
}

/** "T3, 02/02/2027" */
export function formatLongDay(iso: string | null | undefined): string {
  const d = toDate(iso);
  return d ? `${weekday(iso)}, ${formatDate(iso)}` : "-";
}

export function formatDuration(startIso: string, endIso: string): string {
  const s = toDate(startIso)?.getTime();
  const e = toDate(endIso)?.getTime();
  if (!s || !e || e < s) return "-";
  const total = Math.round((e - s) / 60000);
  const h = Math.floor(total / 60);
  const m = total % 60;
  const [hour, minute] = isEn() ? ["h", "m"] : ["g", "p"];
  if (h <= 0) return `${m}${minute}`;
  return m ? `${h}${hour} ${m}${minute}` : `${h}${hour}`;
}

/** Number of calendar days the arrival is after the departure (for the "+1" marker). */
export function dayOffset(startIso: string, endIso: string): number {
  const s = toDate(startIso);
  const e = toDate(endIso);
  if (!s || !e) return 0;
  const a = new Date(s.getFullYear(), s.getMonth(), s.getDate()).getTime();
  const b = new Date(e.getFullYear(), e.getMonth(), e.getDate()).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function toIsoDay(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(isoDay: string, n: number): string {
  const d = toDate(isoDay) ?? new Date();
  d.setDate(d.getDate() + n);
  return toIsoDay(d);
}

export function todayIso(): string {
  return toIsoDay(new Date());
}

export function formatCountdown(ms: number): string {
  if (ms <= 0) return "00:00";
  const total = Math.floor(ms / 1000);
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

// Lunar New Year (Mùng 1 Tết) dates, for the home-screen countdown.
const TET_DAYS = ["2026-02-17", "2027-02-06", "2028-01-26", "2029-02-13", "2030-02-03"];
const CAN_CHI: Record<string, string> = {
  "2026": "Bính Ngọ",
  "2027": "Đinh Mùi",
  "2028": "Mậu Thân",
  "2029": "Kỷ Dậu",
  "2030": "Canh Tuất",
};

export function nextTet(now = new Date()): { date: string; daysLeft: number; name: string } | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  for (const iso of TET_DAYS) {
    const t = toDate(iso)!.getTime();
    if (t >= today) {
      return { date: iso, daysLeft: Math.round((t - today) / 86_400_000), name: CAN_CHI[iso.slice(0, 4)] ?? "" };
    }
  }
  return null;
}

// The API names seat classes in Vietnamese; those names are also the values its filters expect.
const SEAT_CLASSES: Record<string, { short: string; en: string; shortEn: string }> = {
  "Ghế ngồi mềm": { short: "Ghế mềm", en: "Soft seat", shortEn: "Soft seat" },
  "Giường nằm khoang 4": { short: "Nằm K4", en: "4-berth sleeper", shortEn: "4-berth" },
  "Giường nằm khoang 6": { short: "Nằm K6", en: "6-berth sleeper", shortEn: "6-berth" },
};

export function seatClassName(raw: string): string {
  return (isEn() && SEAT_CLASSES[raw?.trim()]?.en) || raw;
}

export function shortSeatClass(raw: string): string {
  return SEAT_CLASSES[raw?.trim()]?.[isEn() ? "shortEn" : "short"] ?? raw;
}

interface Fare {
  priceFlash: number;
  priceOriginal: number;
  promotionName?: string;
  regularPrice?: number;
  promotionTicketsLeft?: number;
}

/** An order gets the promotion price for all of its tickets or for none: same rule as the order service. */
export function promotionApplies(sc: Fare, quantity = 1): boolean {
  return Boolean(sc.promotionName) && (!sc.promotionTicketsLeft || quantity <= sc.promotionTicketsLeft);
}

/** What one ticket costs in an order for `quantity`. */
export function effectivePrice(sc: Fare, quantity = 1): number {
  if (sc.promotionName && !promotionApplies(sc, quantity)) return sc.regularPrice || sc.priceOriginal;
  return sc.priceFlash > 0 ? sc.priceFlash : sc.priceOriginal;
}

/** The higher price to compare with: the everyday price during a promotion, else the list price; null when there is no saving. */
export function comparePrice(sc: Fare, quantity = 1): number | null {
  const higher = (promotionApplies(sc, quantity) && sc.regularPrice) || sc.priceOriginal;
  return effectivePrice(sc, quantity) < higher ? higher : null;
}
