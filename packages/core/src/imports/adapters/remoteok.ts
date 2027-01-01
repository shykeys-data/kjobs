import type { Adapter, RawJob } from '../types.js';
import { getJson, positiveOrNull, toDate } from '../http.js';

interface RemoteOkJob {
  id?: string;
  slug?: string;
  epoch?: number;
  date?: string;
  company?: string;
  company_logo?: string;
  position?: string;
  tags?: string[];
  description?: string;
  location?: string;
  apply_url?: string;
  url?: string;
  salary_min?: number;
  salary_max?: number;
  legal?: string;
}

/** remoteok.com/api. Terms: followed link back and the name "Remote OK"; never the logo. */
export const remoteOk: Adapter = {
  slug: 'remoteok',
  async fetchJobs(ctx) {
    const rows = await getJson<RemoteOkJob[]>(ctx, 'https://remoteok.com/api');
    return rows.filter((r) => r.id && r.position && !r.legal).map(toRaw);
  },
};

export function toRaw(r: RemoteOkJob): RawJob {
  const location = (r.location ?? '').trim();
  return {
    source: 'remoteok',
    externalId: String(r.id),
    title: r.position!.trim(),
    companyName: (r.company ?? 'Unknown company').trim(),
    companyLogo: null,
    descriptionHtml: r.description ?? '',
    applyUrl: r.apply_url || r.url || null,
    sourceUrl: r.url ?? null,
    locationText: location,
    // Remote OK leaves location empty when the job has no country restriction, but also when it could
    // not read one (Lattice's US-only jobs came as "Worldwide"), so the advert has to confirm it.
    worldwide: location === '' || /worldwide|anywhere/i.test(location),
    workplace: 'REMOTE',
    employmentType: null,
    salary: positiveOrNull(r.salary_min) || positiveOrNull(r.salary_max)
      ? { min: positiveOrNull(r.salary_min), max: positiveOrNull(r.salary_max), currency: 'USD', period: 'YEAR' }
      : null,
    postedAt: toDate(r.date) ?? toDate(r.epoch) ?? new Date(),
  };
}
