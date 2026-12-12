import { AFRICAN_COUNTRIES, FALLBACK_COUNTRY_ORDER } from '@kjobs/shared';
import type { Adapter, RawJob } from '../types.js';
import { employmentFrom, getJson, positiveOrNull, toDate } from '../http.js';

interface HimalayasJob {
  guid: string;
  title: string;
  companyName: string;
  companySlug?: string;
  companyLogo?: string;
  employmentType?: string;
  minSalary?: number | null;
  maxSalary?: number | null;
  salaryPeriod?: string | null;
  currency?: string | null;
  locationRestrictions?: string[];
  description?: string;
  excerpt?: string;
  pubDate?: number;
  expiryDate?: number;
  applicationLink?: string;
}

const NAME_TO_ISO = new Map<string, string>();
for (const c of AFRICAN_COUNTRIES) for (const n of [c.name, ...c.aliases]) NAME_TO_ISO.set(n.toLowerCase(), c.iso2);
NAME_TO_ISO.set("cote d'ivoire", 'CI').set('congo', 'CG').set('congo, the democratic republic of the', 'CD').set('democratic republic of the congo', 'CD').set('tanzania, united republic of', 'TZ').set('libyan arab jamahiriya', 'LY').set('swaziland', 'SZ').set('cape verde', 'CV');

/** Countries searched each day. Himalayas' search returns jobs open to applicants there. */
const SEARCH_COUNTRIES = [...FALLBACK_COUNTRY_ORDER, 'ZA', 'EG', 'MA', 'RW', 'UG'];
const PAGES_PER_COUNTRY = 3;

/**
 * himalayas.app/jobs/api/search. Terms: credit and link to Himalayas, apply through its
 * application link, and never pass the jobs to Google for Jobs. Polled once a day.
 */
export const himalayas: Adapter = {
  slug: 'himalayas',
  async fetchJobs(ctx) {
    const seen = new Map<string, RawJob>();
    for (const iso of SEARCH_COUNTRIES) {
      const name = AFRICAN_COUNTRIES.find((c) => c.iso2 === iso)!.name;
      for (let page = 0; page < PAGES_PER_COUNTRY; page++) {
        const url = new URL('https://himalayas.app/jobs/api/search');
        url.searchParams.set('country', name);
        url.searchParams.set('limit', '20');
        url.searchParams.set('offset', String(page * 20));
        const data = await getJson<{ jobs?: HimalayasJob[] }>(ctx, url.toString());
        const jobs = data.jobs ?? [];
        for (const j of jobs) if (!seen.has(j.guid)) seen.set(j.guid, toRaw(j));
        if (jobs.length < 20) break;
      }
    }
    return [...seen.values()];
  },
};

export function toRaw(j: HimalayasJob): RawJob {
  const restrictions = j.locationRestrictions ?? [];
  const countries = [...new Set(restrictions.map((n) => NAME_TO_ISO.get(n.toLowerCase())).filter((x): x is string => Boolean(x)))];
  const min = positiveOrNull(j.minSalary);
  const max = positiveOrNull(j.maxSalary);
  return {
    externalId: j.guid,
    title: j.title.trim(),
    companyName: j.companyName.trim(),
    companyLogo: j.companyLogo ?? null,
    descriptionHtml: j.description ?? j.excerpt ?? '',
    applyUrl: j.applicationLink ?? j.guid,
    sourceUrl: j.guid,
    locationText: restrictions.length > 8 ? `${restrictions.length} countries` : restrictions.join(', '),
    countries,
    worldwide: restrictions.length === 0,
    workplace: 'REMOTE',
    employmentType: employmentFrom(j.employmentType),
    salary: min || max ? { min, max, currency: j.currency ?? 'USD', period: j.salaryPeriod === 'hourly' ? 'HOUR' : j.salaryPeriod === 'monthly' ? 'MONTH' : 'YEAR' } : null,
    postedAt: toDate(j.pubDate) ?? new Date(),
    validThrough: toDate(j.expiryDate),
  };
}
