import { describe, expect, it } from "vitest";
import { formatDuration, formatRelativeTime, formatVnd, isTerminalOrderStatus } from "./format";

describe("format", () => {
  it("formats VND with the locale's grouping", () => {
    expect(formatVnd(1200000, "vi")).toBe("1.200.000 ₫");
    expect(formatVnd(1200000, "en")).toBe("1,200,000 ₫");
    expect(formatVnd("abc", "vi")).toBe("abc");
  });

  it("formats durations with a localized minute unit", () => {
    const start = "2027-02-01T08:00:00Z";
    expect(formatDuration(start, "2027-02-01T10:15:00Z", "vi")).toBe("2h 15p");
    expect(formatDuration(start, "2027-02-01T10:15:00Z", "en")).toBe("2h 15m");
    expect(formatDuration(start, "2027-02-01T10:00:00Z", "en")).toBe("2h");
    expect(formatDuration(start, "2027-02-01T07:00:00Z", "en")).toBe("-");
  });

  it("formats relative times in the requested locale, not a shared one", () => {
    const now = Date.parse("2027-02-01T10:00:00Z");
    expect(formatRelativeTime("2027-02-01T09:59:50Z", "vi", now)).toBe("vừa xong");
    expect(formatRelativeTime("2027-02-01T09:59:50Z", "en", now)).toBe("just now");
    expect(formatRelativeTime("2027-02-01T09:55:00Z", "en", now)).toBe("5 minutes ago");
    expect(formatRelativeTime("2027-02-01T09:55:00Z", "vi", now)).toBe("5 phút trước");
  });

  it("recognises terminal order statuses case-insensitively", () => {
    expect(isTerminalOrderStatus("completed")).toBe(true);
    expect(isTerminalOrderStatus("PAYMENT_PROCESSING")).toBe(false);
    expect(isTerminalOrderStatus(null)).toBe(false);
  });
});
