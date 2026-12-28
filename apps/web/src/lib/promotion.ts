import type { Promotion, PromotionItem, SeatClassOption } from "@/types/api";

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

type Fare = Pick<SeatClassOption, "priceOriginal" | "priceFlash" | "promotionName" | "regularPrice" | "promotionTicketsLeft">;

/** An order gets the promotion price for all of its tickets or for none: same rule as the order service. */
export function promotionApplies(sc: Fare, quantity = 1): boolean {
  return Boolean(sc.promotionName) && (!sc.promotionTicketsLeft || quantity <= sc.promotionTicketsLeft);
}

/** What one ticket costs in an order for `quantity`. */
export function unitPrice(sc: Fare, quantity = 1): number {
  if (sc.promotionName && !promotionApplies(sc, quantity)) return sc.regularPrice || sc.priceOriginal;
  return sc.priceFlash > 0 ? sc.priceFlash : sc.priceOriginal;
}

/** The higher price to show struck through: the everyday price during a promotion, else the list price; null when there is no saving. */
export function comparePrice(sc: Fare, quantity = 1): number | null {
  const higher = (promotionApplies(sc, quantity) && sc.regularPrice) || sc.priceOriginal;
  return unitPrice(sc, quantity) < higher ? higher : null;
}

/** Tickets still at the promotion price; null without a limit. */
export function ticketsLeft(p: Pick<Promotion, "maxTickets" | "ticketsSold">): number | null {
  return p.maxTickets > 0 ? Math.max(0, p.maxTickets - p.ticketsSold) : null;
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

const routeKey = (item: PromotionItem) => `${item.originCode}-${item.destinationCode}`;

/** The routes that have a discounted departure, by name. */
export function discountRoutes(promotions: Promotion[]): { key: string; label: string }[] {
  const routes = new Map<string, string>();
  for (const item of promotions.flatMap((p) => p.items)) {
    routes.set(routeKey(item), `${item.originName} → ${item.destinationName}`);
  }
  return [...routes].map(([key, label]) => ({ key, label })).sort((a, b) => a.label.localeCompare(b.label, "vi"));
}

/** The discounted departures by time, each with its fares from the cheapest up. */
export function discountedTrips(items: PromotionItem[]): { trip: PromotionItem; fares: PromotionItem[] }[] {
  const trips = new Map<string, PromotionItem[]>();
  for (const item of items) {
    const key = String(item.tripId);
    trips.set(key, [...(trips.get(key) ?? []), item]);
  }
  return [...trips.values()]
    .map((fares) => ({ trip: fares[0], fares: fares.sort((a, b) => a.salePrice - b.salePrice) }))
    .sort((a, b) => a.trip.departureTime.localeCompare(b.trip.departureTime));
}

/** Promotions with something to buy on the route ("" = any), running ones first; announcements without a discount are left out. */
export function discounts(promotions: Promotion[], route: string, now = Date.now()): Promotion[] {
  const upcoming = (p: Promotion) => Number(vietnamTime(p.startsAt) > now);
  return promotions
    .map((p) => ({ ...p, items: p.items.filter((item) => !route || routeKey(item) === route) }))
    .filter((p) => p.items.length > 0)
    .sort((a, b) => upcoming(a) - upcoming(b));
}
