import type { SeatInfo } from "@/types/api";

/**
 * How a coach is drawn, following the railway's own seat charts: the coach lies on its side.
 * - seats: columns of four (two, aisle, two), numbered in a zigzag: 1-4 down, 5-8 up, ...
 * - berths: compartments of two berths per tier, numbered from the bottom tier up.
 */
export type CoachLayout =
  | { kind: "seats"; columns: (SeatInfo | null)[][] }
  | { kind: "berths"; tiers: number; compartments: (SeatInfo | null)[][][] };

function chunk<T>(items: T[], size: number): (T | null)[][] {
  const out: (T | null)[][] = [];
  for (let i = 0; i < items.length; i += size) {
    const part: (T | null)[] = items.slice(i, i + size);
    while (part.length < size) part.push(null);
    out.push(part);
  }
  return out;
}

export function coachLayout(seats: SeatInfo[], seatClass: string | null | undefined): CoachLayout {
  const berths = Number(/khoang\s*(\d+)/i.exec(seatClass ?? "")?.[1] ?? 0);
  if (berths >= 2) {
    const tiers = Math.ceil(berths / 2);
    // Rows are listed top tier first, the way they are drawn.
    const compartments = Array.from({ length: Math.ceil(seats.length / (tiers * 2)) }, (_, c) =>
      Array.from({ length: tiers }, (_, row) => {
        const first = c * tiers * 2 + (tiers - 1 - row) * 2;
        return [seats[first] ?? null, seats[first + 1] ?? null];
      }),
    );
    return { kind: "berths", tiers, compartments };
  }
  return { kind: "seats", columns: chunk(seats, 4).map((c, i) => (i % 2 ? c.reverse() : c)) };
}

/** "A12" -> { coach: "A", number: "12" }: the prefix is the coach, so the chart only shows the number. */
export function splitSeat(seatNumber: string): { coach: string; number: string } {
  const m = /^(\D*)(\d+)$/.exec(seatNumber);
  return m ? { coach: m[1], number: m[2] } : { coach: "", number: seatNumber };
}
