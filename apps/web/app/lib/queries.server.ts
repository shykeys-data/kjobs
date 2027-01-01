import { countsByCountry, hubStats, openTo, type HubStats } from '@kjobs/core';
import { cityCounts } from '@kjobs/core';
import type { Database } from '@kjobs/db';
import { AFRICAN_COUNTRIES, CATEGORIES, countryByIso, countriesForVisitor, countryIn, countryName, countryThe, type Locale } from '@kjobs/shared';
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

export function option(iso2: string, locale: Locale = 'en'): CountryOption {
  const c = countryByIso(iso2) ?? countryByIso('NG')!;
  return { iso2: c.iso2, name: countryName(c.iso2, locale), slug: c.slug, in: countryIn(c.iso2, locale), the: countryThe(c.iso2, locale) };
}

/** Country options with their names in the page's language. */
export function localizeOptions(list: { iso2: string }[], locale: Locale): CountryOption[] {
  return list.map((c) => option(c.iso2, locale));
}

/** The header picker: the visitor's country first, then A to Z in the page's language. */
export function pickerOptions(iso2: string, locale: Locale = 'en'): CountryOption[] {
  const all = countriesForVisitor(iso2).map((c) => option(c.iso2, locale));
  if (locale === 'en') return all;
  const [head, ...rest] = all;
  return [head!, ...rest.sort((a, b) => a.name.localeCompare(b.name, 'fr'))];
}

export const HUB_MIN_JOBS = 20;

/**
 * A country page goes to Google only when this many live remote jobs name the country. Below that it
 * shows the same Africa-wide and worldwide jobs as every other country page (AdSense audit, 1 Jan 2027).
 * Visitors can still open and use the page.
 */
export const COUNTRY_MIN_NAMED = 3;
/** A company page with fewer live jobs than this is too thin for Google. */
export const COMPANY_MIN_JOBS = 3;

export function countryCounts(db: Database): Promise<Map<string, number>> {
  return cached('counts', 10 * 60_000, () => countsByCountry(db));
}

/** Live remote jobs that name each country, in total and by category ("NG" and "NG:design"). */
export function namedCounts(db: Database): Promise<Map<string, number>> {
  return cached('named', 10 * 60_000, async () => {
    const rows = await db
      .selectFrom('job_countries as jc')
      .innerJoin('jobs', 'jobs.id', 'jc.job_id')
      .select(['jc.country_iso2', 'jobs.category_slug', sql<number>`COUNT(*)`.as('n')])
      .where('jobs.status', '=', 'live')
      .where('jobs.workplace', '=', 'REMOTE')
      .where('jobs.eligibility', '=', 'COUNTRIES')
      .groupBy(['jc.country_iso2', 'jobs.category_slug'])
      .execute();
    const map = new Map<string, number>();
    for (const r of rows) {
      map.set(r.country_iso2, (map.get(r.country_iso2) ?? 0) + Number(r.n));
      map.set(`${r.country_iso2}:${r.category_slug}`, Number(r.n));
    }
    return map;
  });
}

/** May Google list this country page, or this category inside it? `total` is every job the page shows. */
export async function hubIndexable(db: Database, iso2: string, total: number, category?: string): Promise<boolean> {
  const named = (await namedCounts(db)).get(category ? `${iso2}:${category}` : iso2) ?? 0;
  return total >= HUB_MIN_JOBS && named >= COUNTRY_MIN_NAMED;
}

/** Country pages worth linking to (at least 20 open jobs), Nigeria, Kenya and Ghana first. */
export async function listedHubs(db: Database): Promise<CountryOption[]> {
  const counts = await countryCounts(db);
  const first = ['NG', 'KE', 'GH', 'ZA', 'EG'];
  return AFRICAN_COUNTRIES.filter((c) => (counts.get(c.iso2) ?? 0) >= HUB_MIN_JOBS)
    .sort((a, b) => {
      const ia = first.indexOf(a.iso2);
      const ib = first.indexOf(b.iso2);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      return a.name.localeCompare(b.name);
    })
    .map((c) => option(c.iso2));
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

export interface AfricaReport {
  updatedAt: string;
  live: number;
  worldwide: number;
  africaWide: number;
  emea: number;
  namedCountries: number;
  newWeek: number;
  newMonth: number;
  withSalary: number;
  usd: number;
  fromEmployers: number;
  categories: { name: string; slug: string; n: number }[];
  countries: { name: string; slug: string; n: number; named: number }[];
  companies: { name: string; slug: string; n: number }[];
}

/** The public data report: remote jobs open to people in Africa, refreshed hourly. */
export function africaReport(db: Database): Promise<AfricaReport> {
  return cached('report:africa', 60 * 60_000, async () => {
    const now = new Date();
    const week = new Date(now.getTime() - 7 * 86_400_000);
    const month = new Date(now.getTime() - 30 * 86_400_000);
    const base = db
      .selectFrom('jobs')
      .innerJoin('sources', 'sources.id', 'jobs.source_id')
      .where('jobs.status', '=', 'live')
      .where('jobs.workplace', '=', 'REMOTE')
      .where('jobs.eligibility', 'in', ['COUNTRIES', 'AFRICA', 'EMEA', 'WORLDWIDE']);
    const t = await base
      .select([
        sql<number>`COUNT(*)`.as('live'),
        sql<number>`SUM(jobs.eligibility = 'WORLDWIDE')`.as('worldwide'),
        sql<number>`SUM(jobs.eligibility = 'AFRICA')`.as('africa'),
        sql<number>`SUM(jobs.eligibility = 'EMEA')`.as('emea'),
        sql<number>`SUM(jobs.eligibility = 'COUNTRIES')`.as('named'),
        sql<number>`SUM(jobs.first_seen_at >= ${week})`.as('week'),
        sql<number>`SUM(jobs.first_seen_at >= ${month})`.as('month'),
        sql<number>`SUM(jobs.salary_min IS NOT NULL OR jobs.salary_max IS NOT NULL)`.as('salary'),
        sql<number>`SUM(jobs.salary_currency = 'USD')`.as('usd'),
        sql<number>`SUM(sources.tier IN ('A','B'))`.as('employers'),
      ])
      .executeTakeFirst();
    const cats = await base.select(['jobs.category_slug', sql<number>`COUNT(*)`.as('n')]).groupBy('jobs.category_slug').orderBy('n', 'desc').execute();
    const companies = await base
      .innerJoin('companies', 'companies.id', 'jobs.company_id')
      .select(['companies.name', 'companies.slug', sql<number>`COUNT(*)`.as('n')])
      .groupBy(['companies.id', 'companies.name', 'companies.slug'])
      .orderBy('n', 'desc')
      .limit(15)
      .execute();
    const named = await db
      .selectFrom('job_countries as jc')
      .innerJoin('jobs', 'jobs.id', 'jc.job_id')
      .select(['jc.country_iso2', sql<number>`COUNT(*)`.as('n')])
      .where('jobs.status', '=', 'live')
      .where('jobs.workplace', '=', 'REMOTE')
      .where('jobs.eligibility', '=', 'COUNTRIES')
      .groupBy('jc.country_iso2')
      .execute();
    const counts = await countsByCountry(db);
    const n = (v: unknown) => Number(v ?? 0);
    return {
      updatedAt: now.toISOString(),
      live: n(t?.live),
      worldwide: n(t?.worldwide),
      africaWide: n(t?.africa),
      emea: n(t?.emea),
      namedCountries: n(t?.named),
      newWeek: n(t?.week),
      newMonth: n(t?.month),
      withSalary: n(t?.salary),
      usd: n(t?.usd),
      fromEmployers: n(t?.employers),
      categories: cats.map((r) => ({ slug: r.category_slug, name: CATEGORIES.find((k) => k.slug === r.category_slug)?.name ?? r.category_slug, n: n(r.n) })),
      countries: AFRICAN_COUNTRIES.map((c) => ({ name: c.name, slug: c.slug, n: counts.get(c.iso2) ?? 0, named: n(named.find((x) => x.country_iso2 === c.iso2)?.n) }))
        .sort((a, b) => b.n - a.n || b.named - a.named || a.name.localeCompare(b.name))
        .slice(0, 20),
      companies: companies.map((c) => ({ name: c.name, slug: c.slug, n: n(c.n) })),
    };
  });
}

/** A city page needs this many on-site or hybrid jobs before search engines see it. */
export const CITY_MIN_JOBS = 10;

export function cityLocalCounts(db: Database): Promise<Map<string, number>> {
  return cached('cities', 30 * 60_000, () => cityCounts(db));
}
