import { describe, expect, it } from "vitest";
import { coachLayout, splitSeat } from "./seat-layout";
import { findProvinces, nearestStation, railwayBetween } from "./stations";
import { PROVINCES } from "./vietnam-map";

const seats = (prefix: string, n: number) =>
  Array.from({ length: n }, (_, i) => ({ seatNumber: `${prefix}${i + 1}`, available: true }));
const numbers = (row: ({ seatNumber: string } | null)[]) => row.map((s) => (s ? splitSeat(s.seatNumber).number : null));

const stations = [
  { id: 1, code: "SGN", name: "Sài Gòn", region: "Miền Nam" },
  { id: 2, code: "HAN", name: "Hà Nội", region: "Miền Bắc" },
  { id: 3, code: "HUE", name: "Huế", region: "Miền Trung" },
  { id: 9, code: "XXX", name: "Ga lạ", region: "" },
];

describe("coachLayout", () => {
  it("numbers seat columns in a zigzag and keeps the gap of a short last column", () => {
    const layout = coachLayout(seats("A", 30), "Ghế ngồi mềm");
    if (layout.kind !== "seats") throw new Error("expected seats");
    expect(layout.columns).toHaveLength(8);
    expect(numbers(layout.columns[0])).toEqual(["1", "2", "3", "4"]);
    expect(numbers(layout.columns[1])).toEqual(["8", "7", "6", "5"]);
    expect(numbers(layout.columns[7])).toEqual([null, null, "30", "29"]);
  });

  it("stacks berths by tier, top tier first", () => {
    const four = coachLayout(seats("B", 20), "Giường nằm khoang 4");
    if (four.kind !== "berths") throw new Error("expected berths");
    expect(four.tiers).toBe(2);
    expect(four.compartments).toHaveLength(5);
    expect(four.compartments[1].map(numbers)).toEqual([["7", "8"], ["5", "6"]]);
    const six = coachLayout(seats("C", 6), "Giường nằm khoang 6");
    if (six.kind !== "berths") throw new Error("expected berths");
    expect(six.compartments[0].map(numbers)).toEqual([["5", "6"], ["3", "4"], ["1", "2"]]);
  });

  it("loses no seat", () => {
    for (const [n, name] of [[30, "Ghế ngồi mềm"], [20, "Giường nằm khoang 4"], [41, "Giường nằm khoang 6"]] as const) {
      const layout = coachLayout(seats("A", n), name);
      const all = layout.kind === "seats" ? layout.columns.flat() : layout.compartments.flat(2);
      expect(new Set(all.filter(Boolean).map((s) => s!.seatNumber)).size).toBe(n);
    }
  });
});

describe("provinces", () => {
  it("has the 63 provinces and finds them without diacritics", () => {
    expect(PROVINCES).toHaveLength(63);
    expect(findProvinces("nghe an").map((p) => p.name)).toEqual(["Nghệ An"]);
    expect(findProvinces("dak").map((p) => p.name).sort()).toEqual(["Đắk Lắk", "Đắk Nông"]);
  });

  it("points to the nearest station and ignores stations without a known place", () => {
    const at = (name: string) => nearestStation(PROVINCES.find((p) => p.name === name)!, stations);
    expect(at("Hà Nội")).toMatchObject({ inside: true, station: { code: "HAN" } });
    expect(at("Cà Mau")).toMatchObject({ inside: false, station: { code: "SGN" } });
    expect(at("Quảng Trị")).toMatchObject({ inside: false, station: { code: "HUE" } });
    expect(nearestStation(PROVINCES[0], [])).toBeNull();
  });

  it("cuts the line between two stations in either direction", () => {
    expect(railwayBetween("SGN", "HAN")).toEqual(railwayBetween("HAN", "SGN"));
    expect(railwayBetween("SGN", "HAN")!.length).toBeGreaterThan(railwayBetween("SGN", "HUE")!.length);
    expect(railwayBetween("SGN", "XXX")).toBeNull();
  });
});
