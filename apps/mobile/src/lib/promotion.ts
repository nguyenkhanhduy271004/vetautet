import type { Promotion } from "./types";

/** The back end sends Vietnam wall-clock times without an offset. */
export function vietnamTime(local: string): number {
  return new Date(`${local.length === 16 ? `${local}:00` : local}+07:00`).getTime();
}

export function hasStarted(p: Promotion, now: number): boolean {
  return now >= vietnamTime(p.startsAt);
}

/** "2:05:09"; the days are given apart because they need a translated word. */
export function timeLeft(until: number, now: number): { days: number; clock: string } {
  const seconds = Math.max(0, Math.floor((until - now) / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    days: Math.floor(seconds / 86400),
    clock: `${pad(Math.floor((seconds % 86400) / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`,
  };
}
