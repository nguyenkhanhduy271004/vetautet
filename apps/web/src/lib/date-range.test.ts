import { describe, expect, it } from "vitest";
import { lastDays, readRange } from "./date-range";

describe("date range", () => {
  it("counts today as one of the days, across months", () => {
    expect(lastDays(7, new Date(2026, 11, 3))).toEqual({ from: "2026-11-27", to: "2026-12-03" });
    expect(lastDays(1, new Date(2026, 11, 3))).toEqual({ from: "2026-12-03", to: "2026-12-03" });
  });

  it("ignores broken or reversed ranges in the URL", () => {
    const fallback = { from: "2026-01-01", to: "2026-01-02" };
    const read = (query: string) => readRange(new URLSearchParams(query), fallback);
    expect(read("from=2026-02-01&to=2026-02-03")).toEqual({ from: "2026-02-01", to: "2026-02-03" });
    expect(read("from=2026-02-05&to=2026-02-03")).toEqual(fallback);
    expect(read("from=x&to=2026-02-03")).toEqual(fallback);
  });
});
