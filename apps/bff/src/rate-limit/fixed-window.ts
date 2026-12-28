const SWEEP_AT = 10_000;

/** Counts hits per key in fixed windows. Counts are per instance and reset on restart. */
export class FixedWindow {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  /** Counts one more hit; 0 when it is allowed, else the seconds until the window ends. */
  hit(key: string, limit: number, windowMs: number): number {
    const now = Date.now();
    if (this.windows.size >= SWEEP_AT) {
      for (const [k, w] of this.windows) if (w.resetAt <= now) this.windows.delete(k);
    }
    let window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      window = { count: 0, resetAt: now + windowMs };
      this.windows.set(key, window);
    }
    if (window.count >= limit) return Math.ceil((window.resetAt - now) / 1000);
    window.count++;
    return 0;
  }
}
