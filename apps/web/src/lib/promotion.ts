import type { Promotion } from "@/types/api";

export type PromotionPhase = "draft" | "scheduled" | "running" | "ended";

export const MAX_DISCOUNT_PERCENT = 90;

/** The back end stores Vietnam wall-clock times without an offset; Vietnam has no daylight saving. */
export function vietnamTime(local: string): number {
  return new Date(`${local}+07:00`).getTime();
}

/** A time as the Vietnam wall-clock string the back end and <input type="datetime-local"> use. */
export function toVietnamLocal(time: number): string {
  return new Date(time + 7 * 3600_000).toISOString().slice(0, 16);
}

export function promotionPhase(p: Pick<Promotion, "published" | "startsAt" | "endsAt">, now = Date.now()): PromotionPhase {
  if (!p.published) return "draft";
  if (now >= vietnamTime(p.endsAt)) return "ended";
  return now < vietnamTime(p.startsAt) ? "scheduled" : "running";
}

/** Same rule as Promotion.salePriceOf in the order service, for the preview; the saved price is computed there. */
export function salePrice(regular: number, percent: number): number {
  return Math.max(1000, Math.floor(Math.floor((regular * (100 - percent)) / 100) / 1000) * 1000);
}

/** Days, hours, minutes and seconds left; zeros once the time has passed. */
export function timeLeft(until: number, now: number) {
  const seconds = Math.max(0, Math.floor((until - now) / 1000));
  return {
    days: Math.floor(seconds / 86400),
    hours: Math.floor((seconds % 86400) / 3600),
    minutes: Math.floor((seconds % 3600) / 60),
    seconds: seconds % 60,
  };
}
