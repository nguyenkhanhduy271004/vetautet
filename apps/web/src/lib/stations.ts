import { KM_PER_UNIT, PROVINCES, RAILWAY, STATION_PLACES, type Province } from "./vietnam-map";
import type { Station } from "@/types/api";

/** Strips Vietnamese diacritics so "ha noi" matches "Hà Nội". */
export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

export function findProvinces(query: string): Province[] {
  const q = fold(query.trim());
  return q ? PROVINCES.filter((p) => fold(p.name).includes(q)) : [];
}

export interface NearestStation {
  station: Station;
  /** Straight-line distance from the centre of the province, rounded to 10 km. */
  km: number;
  /** The station is in the province itself. */
  inside: boolean;
}

export function nearestStation(province: Province, stations: Station[]): NearestStation | null {
  let best: NearestStation | null = null;
  let bestDistance = Infinity;
  for (const station of stations) {
    const place = STATION_PLACES[station.code];
    if (!place) continue;
    const inside = place.province === province.id;
    const distance = inside ? -1 : Math.hypot(place.x - province.x, place.y - province.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = { station, inside, km: Math.max(10, Math.round((distance * KM_PER_UNIT) / 10) * 10) };
    }
  }
  return best;
}

/** The stretch of the line between two stations, or null when either has no known place. */
export function railwayBetween(a: string, b: string): [number, number][] | null {
  const index = (code: string) => {
    const place = STATION_PLACES[code];
    return place ? RAILWAY.findIndex(([x, y]) => x === place.x && y === place.y) : -1;
  };
  const [from, to] = [index(a), index(b)].sort((x, y) => x - y);
  return from < 0 || from === to ? null : RAILWAY.slice(from, to + 1);
}

export const toPoints = (line: [number, number][]) => line.map((p) => p.join(",")).join(" ");
