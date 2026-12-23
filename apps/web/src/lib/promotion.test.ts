import { describe, expect, it } from "vitest";
import { promotionPhase, salePrice, timeLeft, toVietnamLocal, vietnamTime } from "./promotion";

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

  it("splits the time left and stops at zero", () => {
    expect(timeLeft(90_061_000, 0)).toEqual({ days: 1, hours: 1, minutes: 1, seconds: 1 });
    expect(timeLeft(0, 5_000)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
});
