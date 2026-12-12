import { ProblemException } from './problem.js';

/**
 * In-memory sliding-window limiter. One Node process serves the site (ADR-002),
 * so memory is the right store. Restarting clears it, which is acceptable.
 */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();
  private sweeps = 0;

  constructor(private readonly now: () => number = Date.now) {}

  /** Throws a 429 when `key` has used `max` hits in the last `windowMs`. */
  check(key: string, max: number, windowMs: number): void {
    const t = this.now();
    const recent = (this.hits.get(key) ?? []).filter((h) => h > t - windowMs);
    if (recent.length >= max) {
      const retry = Math.max(1, Math.ceil((recent[0]! + windowMs - t) / 1000));
      throw new ProblemException('rate-limited', `Try again in ${retry} seconds.`, undefined, { 'Retry-After': String(retry) });
    }
    recent.push(t);
    this.hits.set(key, recent);
    if (++this.sweeps % 1000 === 0) this.sweep(t);
  }

  private sweep(t: number): void {
    for (const [k, v] of this.hits) if (!v.some((h) => h > t - 3_600_000)) this.hits.delete(k);
  }
}
