import { describe, expect, it } from "vitest";
import type { Promotion, PromotionItem } from "@/types/api";
import { comparePrice, discountRoutes, discountedTrips, discounts, promotionPhase, salePrice, ticketsLeft, timeLeft, toVietnamLocal, unitPrice, vietnamTime } from "./promotion";

const at = (iso: string) => new Date(iso).getTime();

describe("promotion", () => {
  it("reads back-end times as Vietnam time whatever the browser's zone is", () => {
    expect(vietnamTime("2027-01-10T08:00:00")).toBe(at("2027-01-10T01:00:00Z"));
    expect(toVietnamLocal(at("2027-01-10T01:00:00Z"))).toBe("2027-01-10T08:00");
  });

  it("derives the phase from the publication and the time window", () => {
    const p = { published: true, startsAt: "2027-01-10T08:00:00", endsAt: "2027-01-10T10:00:00" };
    expect(promotionPhase({ ...p, published: false }, at("2027-01-10T02:00:00Z"))).toBe("draft");
    expect(promotionPhase(p, at("2027-01-10T00:59:59Z"))).toBe("scheduled");
    expect(promotionPhase(p, at("2027-01-10T01:00:00Z"))).toBe("running");
    expect(promotionPhase(p, at("2027-01-10T03:00:00Z"))).toBe("ended");
  });

  it("rounds sale prices down to a thousand like the order service", () => {
    expect(salePrice(850_000, 15)).toBe(722_000);
    expect(salePrice(1_400_000, 15)).toBe(1_190_000);
    expect(salePrice(5_000, 90)).toBe(1_000);
  });

  it("compares with the everyday price during a promotion and the list price otherwise", () => {
    const fare = { priceOriginal: 950_000, regularPrice: 855_000 };
    expect(comparePrice({ ...fare, priceFlash: 684_000, promotionName: "Flash Sale" })).toBe(855_000);
    expect(comparePrice({ ...fare, priceFlash: 855_000, promotionName: "" })).toBe(950_000);
    expect(comparePrice({ priceOriginal: 950_000, priceFlash: 950_000 })).toBeNull();
  });

  it("charges the regular price for the whole order when it needs more tickets than the promotion has left", () => {
    const fare = { priceOriginal: 950_000, regularPrice: 855_000, priceFlash: 684_000, promotionName: "Flash Sale", promotionTicketsLeft: 2 };
    expect([unitPrice(fare, 2), comparePrice(fare, 2)]).toEqual([684_000, 855_000]);
    expect([unitPrice(fare, 3), comparePrice(fare, 3)]).toEqual([855_000, 950_000]);
    expect(unitPrice({ ...fare, promotionTicketsLeft: 0 }, 5)).toBe(684_000);
  });

  it("counts the tickets left only when there is a limit", () => {
    expect(ticketsLeft({ maxTickets: 0, ticketsSold: 0 })).toBeNull();
    expect(ticketsLeft({ maxTickets: 50, ticketsSold: 12 })).toBe(38);
    expect(ticketsLeft({ maxTickets: 10, ticketsSold: 12 })).toBe(0);
  });

  it("splits the time left and stops at zero", () => {
    expect(timeLeft(90_061_000, 0)).toEqual({ days: 1, hours: 1, minutes: 1, seconds: 1 });
    expect(timeLeft(0, 5_000)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });

  it("puts the fares of one departure together, earliest departure and cheapest fare first", () => {
    const items = [
      { tripId: 2, departureTime: "2027-01-28T19:30:00", salePrice: 900 },
      { tripId: 1, departureTime: "2027-01-28T06:00:00", salePrice: 800 },
      { tripId: 2, departureTime: "2027-01-28T19:30:00", salePrice: 500 },
    ] as PromotionItem[];
    expect(discountedTrips(items).map(({ trip, fares }) => [trip.tripId, fares.map((f) => f.salePrice)])).toEqual([
      [1, [800]],
      [2, [500, 900]],
    ]);
  });

  it("lists discounted departures by route, running promotions first", () => {
    const item = (originCode: string, destinationCode: string) => ({ originCode, destinationCode, originName: originCode, destinationName: destinationCode });
    const promotion = (id: number, startsAt: string, items: unknown[]) => ({ id, startsAt, items }) as Promotion;
    const all = [
      promotion(1, "2027-01-11T00:00:00", [item("HAN", "SGN")]),
      promotion(2, "2027-01-09T00:00:00", [item("SGN", "HAN"), item("HAN", "SGN")]),
      promotion(3, "2027-01-09T00:00:00", []),
    ];
    const now = at("2027-01-10T00:00:00Z");

    expect(discounts(all, "", now).map((p) => p.id)).toEqual([2, 1]);
    expect(discounts(all, "SGN-HAN", now).map((p) => [p.id, p.items.length])).toEqual([[2, 1]]);
    expect(discountRoutes(all).map((r) => r.key)).toEqual(["HAN-SGN", "SGN-HAN"]);
  });
});
