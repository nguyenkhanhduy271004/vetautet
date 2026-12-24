import { describe, expect, it } from "vitest";
import { monthsAround, nearestDays, swapDayAndMonth } from "./trip-dates";

const TODAY = "2026-12-24";

describe("trip dates", () => {
  it("looks before and after the date, but never at past months", () => {
    expect(monthsAround("2027-05-02", TODAY)).toEqual(["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06", "2027-07"]);
    expect(monthsAround("2026-12-30", TODAY)).toEqual(["2026-12", "2027-01", "2027-02"]);
    expect(monthsAround("2025-01-01", TODAY)).toEqual(["2026-12"]);
  });

  it("finds the closest days with trains, also earlier ones", () => {
    const entries = [
      { date: "2026-12-01", lowestPrice: 1 }, // over
      { date: "2027-02-10", lowestPrice: 5 },
      { date: "2027-02-13", lowestPrice: 7 },
      { date: "2027-02-14", lowestPrice: 8 },
      { date: "2027-05-02", lowestPrice: 0 },
      { date: "2027-05-03", lowestPrice: 0 }, // no trains
    ];
    expect(nearestDays(entries, "2027-05-02", TODAY, 2)).toEqual([
      { date: "2027-02-13", price: 7 },
      { date: "2027-02-14", price: 8 },
    ]);
  });

  it("swaps day and month only when that gives another date", () => {
    expect(swapDayAndMonth("2027-05-02")).toBe("2027-02-05");
    expect(swapDayAndMonth("2027-02-13")).toBeNull();
    expect(swapDayAndMonth("2027-02-02")).toBeNull();
  });
});
