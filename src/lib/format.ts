// Formatting helpers (Vietnamese locale). Date math is done on local calendar days.

export function formatVnd(amount: number | string | null | undefined): string {
  const n = typeof amount === "string" ? parseFloat(amount) : amount ?? NaN;
  if (Number.isNaN(n)) return String(amount ?? "-");
  return `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}₫`;
}

/** 1150000 -> "1,15tr", 790000 -> "790k" (compact chips / calendar). */
export function formatVndShort(amount: number): string {
  if (!amount) return "-";
  if (amount >= 1_000_000) {
    const v = Math.round((amount / 1_000_000) * 100) / 100;
    return `${v.toString().replace(".", ",")}tr`;
  }
  return `${Math.round(amount / 1000)}k`;
}

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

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
  return d ? WEEKDAYS[d.getDay()] : "";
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
  if (h <= 0) return `${m}p`;
  return m ? `${h}g ${m}p` : `${h}g`;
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

export const SEAT_CLASS_LABELS: Record<string, string> = {
  "Ghế ngồi mềm": "Ghế mềm",
  "Giường nằm khoang 4": "Nằm K4",
  "Giường nằm khoang 6": "Nằm K6",
};

export function shortSeatClass(raw: string): string {
  return SEAT_CLASS_LABELS[raw?.trim()] ?? raw;
}

export function effectivePrice(sc: { priceFlash: number; priceOriginal: number }): number {
  return sc.priceFlash > 0 ? sc.priceFlash : sc.priceOriginal;
}

export function isFlash(sc: { priceFlash: number; priceOriginal: number }): boolean {
  return sc.priceFlash > 0 && sc.priceFlash < sc.priceOriginal;
}
