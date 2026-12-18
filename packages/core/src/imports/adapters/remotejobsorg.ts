import { AFRICAN_COUNTRIES } from '@kjobs/shared';
import type { Adapter, RawJob } from '../types.js';
import { employmentFrom, getJson, positiveOrNull, toDate } from '../http.js';

interface LocationNormalization {
  raw?: string | null;
  scope?: 'worldwide' | 'restricted' | 'unknown' | string;
  status?: 'known' | 'partial' | 'unknown' | 'conflicting' | string;
  allowed_countries?: string[];
  excluded_countries?: string[];
  work_arrangement?: string | null;
}

export interface RemoteJobsOrgJob {
  id: string;
  title: string;
  url: string;
  apply_url?: string | null;
  company: { name: string; logo_url?: string | null; website?: string | null };
  location?: string | null;
  location_normalization?: LocationNormalization | null;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string | null;
  salary_period?: string | null;
  type?: string | null;
  employment_types?: string[] | null;
  description?: string | null;
  posted_at?: string | null;
}

interface Page {
  data?: RemoteJobsOrgJob[];
  pagination?: { has_more?: boolean };
}

/**
 * Countries we ask about. RemoteJobs.org answers "which jobs can someone in country X take?",
 * so these five cover the worldwide jobs plus the ones open to Africa's biggest markets.
 */
export const RJO_COUNTRIES = ['NG', 'KE', 'ZA', 'EG', 'GH'] as const;
const PAGES = 2;
const LIMIT = 50;

/**
 * remotejobs.org/api/v1/jobs. No key. Their terms: stay under 200 requests an hour,
 * show "Powered by RemoteJobs.org" with a link, and keep each job's application link.
 * One run makes at most 10 requests.
 */
export const remoteJobsOrg: Adapter = {
  slug: 'remotejobsorg',
  async fetchJobs(ctx) {
    const seen = new Map<string, RawJob>();
    for (const country of RJO_COUNTRIES) {
      for (let page = 0; page < PAGES; page++) {
        const url = new URL('https://remotejobs.org/api/v1/jobs');
        url.searchParams.set('country', country);
        url.searchParams.set('eligibility', 'known');
        url.searchParams.set('limit', String(LIMIT));
        url.searchParams.set('offset', String(page * LIMIT));
        const data = await getJson<Page>(ctx, url.toString());
        for (const j of data.data ?? []) {
          if (seen.has(j.id)) continue;
          const raw = toRaw(j);
          if (raw) seen.set(j.id, raw);
        }
        if (!data.pagination?.has_more || !data.data?.length) break;
      }
    }
    return [...seen.values()];
  },
};

const AFRICA = new Set(AFRICAN_COUNTRIES.map((c) => c.iso2));

function periodOf(p: string | null | undefined): 'HOUR' | 'MONTH' | 'YEAR' | null {
  switch ((p ?? '').toLowerCase()) {
    case 'hour':
      return 'HOUR';
    case 'month':
      return 'MONTH';
    case 'year':
      return 'YEAR';
    default:
      return null;
  }
}

/** Where the job can be done, read from their structured geography. A bare "Remote" is not worldwide. */
export function geography(l: LocationNormalization | null | undefined): { worldwide: boolean; countries: string[] } {
  if (!l || l.status === 'unknown' || l.status === 'conflicting') return { worldwide: false, countries: [] };
  const excluded = new Set((l.excluded_countries ?? []).map((c) => c.toUpperCase()));
  if (l.scope === 'worldwide') {
    const africanExcluded = [...excluded].some((c) => AFRICA.has(c));
    if (!africanExcluded) return { worldwide: true, countries: [] };
    return { worldwide: false, countries: [...AFRICA].filter((c) => !excluded.has(c)) };
  }
  const allowed = (l.allowed_countries ?? []).map((c) => c.toUpperCase()).filter((c) => !excluded.has(c));
  return { worldwide: false, countries: allowed };
}

export function toRaw(j: RemoteJobsOrgJob): RawJob | null {
  const l = j.location_normalization;
  // Hybrid and on-site roles are not remote jobs.
  if (l?.work_arrangement && l.work_arrangement !== 'remote') return null;
  const geo = geography(l);
  const period = periodOf(j.salary_period);
  const min = positiveOrNull(j.salary_min);
  const max = positiveOrNull(j.salary_max);
  const link = j.apply_url || j.url;
  return {
    externalId: j.id,
    title: j.title.trim(),
    companyName: j.company.name.trim(),
    companyWebsite: j.company.website ?? null,
    companyLogo: j.company.logo_url ?? null,
    descriptionHtml: j.description ?? '',
    applyUrl: link,
    sourceUrl: j.url,
    locationText: (j.location ?? l?.raw ?? '').replace(/\s+/g, ' ').replace(/^[\s-]+|[\s-]+$/g, ''),
    worldwide: geo.worldwide,
    countries: geo.countries,
    workplace: 'REMOTE',
    employmentType: employmentFrom(j.employment_types?.[0] ?? j.type),
    // Only keep pay when we can show its period; day and week rates would read wrong.
    salary: (min || max) && period ? { min, max, currency: j.salary_currency ?? null, period } : null,
    postedAt: toDate(j.posted_at) ?? new Date(),
    validThrough: null,
  };
}
