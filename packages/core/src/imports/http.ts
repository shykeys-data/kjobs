import type { FetchContext } from './types.js';

export class SourceError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

/** GET JSON with a timeout and our user agent. Retries once on a network error or 5xx. */
export async function getJson<T>(ctx: FetchContext, url: string, timeoutMs = 20_000): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const res = await ctx.fetch(url, { headers: { 'User-Agent': ctx.userAgent, Accept: 'application/json' }, signal: ac.signal });
      if (res.status >= 500) throw new SourceError(`HTTP ${res.status}`, res.status);
      if (!res.ok) throw new SourceError(`HTTP ${res.status} from ${new URL(url).host}`, res.status);
      return (await res.json()) as T;
    } catch (e) {
      lastErr = e;
      if (e instanceof SourceError && e.status && e.status < 500) throw e;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr instanceof Error ? lastErr : new SourceError(String(lastErr));
}

/** GET text (RSS or XML) with the same timeout, user agent and single retry as getJson. */
export async function getText(ctx: FetchContext, url: string, timeoutMs = 20_000): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const res = await ctx.fetch(url, { headers: { 'User-Agent': ctx.userAgent, Accept: 'application/rss+xml, application/xml, text/xml' }, signal: ac.signal });
      if (res.status >= 500) throw new SourceError(`HTTP ${res.status}`, res.status);
      if (!res.ok) throw new SourceError(`HTTP ${res.status} from ${new URL(url).host}`, res.status);
      return await res.text();
    } catch (e) {
      lastErr = e;
      if (e instanceof SourceError && e.status && e.status < 500) throw e;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr instanceof Error ? lastErr : new SourceError(String(lastErr));
}

export function toDate(v: unknown): Date | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return new Date(v > 1e12 ? v : v * 1000);
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function employmentFrom(text: string | null | undefined): 'full_time' | 'part_time' | 'contract' | 'internship' | null {
  const t = (text ?? '').toLowerCase().replace(/[\s_-]+/g, '');
  if (!t) return null;
  if (t.includes('intern')) return 'internship';
  if (t.includes('part')) return 'part_time';
  if (t.includes('contract') || t.includes('freelance') || t.includes('temporary')) return 'contract';
  if (t.includes('full') || t.includes('permanent')) return 'full_time';
  return null;
}

export function positiveOrNull(n: unknown): number | null {
  const v = typeof n === 'string' ? Number(n) : n;
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : null;
}
