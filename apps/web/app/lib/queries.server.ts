import { countsByCountry, hubStats, openTo, type HubStats } from '@kjobs/core';
import type { Database } from '@kjobs/db';
import { AFRICAN_COUNTRIES, CATEGORIES, countryByIso, countriesForVisitor } from '@kjobs/shared';
import { sql } from 'kysely';
import type { CountryOption } from './types';

const memo = new Map<string, { until: number; value: Promise<unknown> }>();

/** Small in-process cache for figures that every page shows. One Node process serves the site (ADR-002). */
export function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  const now = Date.now();
  if (hit && hit.until > now) return hit.value as Promise<T>;
  const value = fn().catch((e) => {
    memo.delete(key);
    throw e;
  });
  memo.set(key, { until: now + ttlMs, value });
  return value;
}

export function option(iso2: string): CountryOption {
  const c = countryByIso(iso2) ?? countryByIso('NG')!;
  return { iso2: c.iso2, name: c.name, slug: c.slug };
}

/** The header picker: the visitor's country first, then A to Z. */
export function pickerOptions(iso2: string): CountryOption[] {
  return countriesForVisitor(iso2).map((c) => ({ iso2: c.iso2, name: c.name, slug: c.slug }));
}

export const HUB_MIN_JOBS = 20;

export function countryCounts(db: Database): Promise<Map<string, number>> {
  return cached('counts', 10 * 60_000, () => countsByCountry(db));
}

/** Country hubs with enough live jobs to be indexed (brief: at least 20), Nigeria, Kenya and Ghana first. */
export async function indexedHubs(db: Database): Promise<CountryOption[]> {
  const counts = await countryCounts(db);
  const first = ['NG', 'KE', 'GH', 'ZA', 'EG'];
  return AFRICAN_COUNTRIES.filter((c) => (counts.get(c.iso2) ?? 0) >= HUB_MIN_JOBS)
    .sort((a, b) => {
      const ia = first.indexOf(a.iso2);
      const ib = first.indexOf(b.iso2);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      return a.name.localeCompare(b.name);
    })
    .map((c) => ({ iso2: c.iso2, name: c.name, slug: c.slug }));
}

export function countryHubStats(db: Database, iso2: string): Promise<HubStats | null> {
  return cached(`hub:${iso2}`, 10 * 60_000, () => hubStats(db, iso2));
}

/** Figures for the all-Africa hub: remote jobs any African can apply to, or that name an African country. */
export function africaStats(db: Database): Promise<HubStats> {
  return cached('hub:africa', 10 * 60_000, async () => {
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
    const base = db.selectFrom('jobs').where('jobs.status', '=', 'live').where('jobs.workplace', '=', 'REMOTE').where('jobs.eligibility', 'in', ['COUNTRIES', 'AFRICA', 'EMEA', 'WORLDWIDE']);
    const t = await base
      .select([
        sql<number>`COUNT(*)`.as('live'),
        sql<number>`SUM(jobs.salary_currency = 'USD')`.as('usd'),
        sql<number>`SUM(jobs.posted_at >= ${weekAgo})`.as('week'),
        sql<number>`SUM(jobs.eligibility = 'AFRICA')`.as('africa'),
      ])
      .executeTakeFirst();
    const cats = await base.select(['jobs.category_slug', sql<number>`COUNT(*)`.as('n')]).groupBy('jobs.category_slug').orderBy('n', 'desc').execute();
    const live = Number(t?.live ?? 0);
    const pct = (n: unknown) => (live ? Math.round((Number(n ?? 0) / live) * 100) : 0);
    return {
      country: { iso2: 'AF', name: 'Africa', slug: 'africa' },
      live,
      usdShare: pct(t?.usd),
      newThisWeek: Number(t?.week ?? 0),
      africaWideShare: pct(t?.africa),
      categories: cats.map((r) => ({ slug: r.category_slug, name: CATEGORIES.find((k) => k.slug === r.category_slug)?.name ?? r.category_slug, count: Number(r.n) })),
      updatedAt: now.toISOString(),
    };
  });
}

/** Jobs open to this country posted in the last 24 hours: the "Live" line in the hero. */
export function newToday(db: Database, iso2: string): Promise<number> {
  return cached(`today:${iso2}`, 5 * 60_000, async () => {
    const since = new Date(Date.now() - 86_400_000);
    const r = await db
      .selectFrom('jobs')
      .select(sql<number>`COUNT(*)`.as('n'))
      .where('jobs.status', '=', 'live')
      .where('jobs.workplace', '=', 'REMOTE')
      .where('jobs.posted_at', '>=', since)
      .where((eb) => openTo(eb, iso2))
      .executeTakeFirst();
    return Number(r?.n ?? 0);
  });
}

export interface CompanyListItem {
  slug: string;
  name: string;
  jobs: number;
  verified: boolean;
}

/** Companies with at least one live job (brief: company pages are indexed while they have one). */
export function companiesWithJobs(db: Database, limit = 300): Promise<CompanyListItem[]> {
  return cached(`companies:${limit}`, 10 * 60_000, async () => {
    const rows = await db
      .selectFrom('companies')
      .innerJoin('jobs', 'jobs.company_id', 'companies.id')
      .select(['companies.slug', 'companies.name', 'companies.verified_at', sql<number>`COUNT(*)`.as('n')])
      .where('jobs.status', '=', 'live')
      .groupBy(['companies.id', 'companies.slug', 'companies.name', 'companies.verified_at'])
      .orderBy('n', 'desc')
      .orderBy('companies.name')
      .limit(limit)
      .execute();
    return rows.map((r) => ({ slug: r.slug, name: r.name, jobs: Number(r.n), verified: Boolean(r.verified_at) }));
  });
}
