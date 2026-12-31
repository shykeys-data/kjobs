import type { Adapter, RawJob } from '../types.js';
import { employmentFrom, getJson, toDate } from '../http.js';

interface JobgetherJob {
  id: string | number;
  title: string;
  company: string | { name?: string | null } | null;
  url: string;
  location?: string | string[] | null;
  remote?: string | null;
  contractType?: string | string[] | null;
  experience?: string | string[] | null;
  salaryRange?: string | null;
  jobFunctions?: string | string[] | null;
  postedAt?: string | null;
}

interface Page {
  jobs?: JobgetherJob[];
  pagination?: { hasMore?: boolean };
}

/** Same five markets as RemoteJobs.org. */
export const JOBGETHER_LOCATIONS = ['nigeria', 'kenya', 'south-africa', 'egypt', 'ghana'] as const;
const PAGES = 2;
const LIMIT = 25;

/**
 * jobgether.com/api/v1/jobs. No key, but their Terms of Use (section 9) bar publishing their data
 * without prior written authorisation, and section 4.5 bars machine learning on it. Switched off until
 * they agree in writing (support@jobgether.com). One run makes at most 10 requests, once a day.
 *
 * The API has no job description, so the page shows the facts it does give and links to the advert.
 */
export const jobgether: Adapter = {
  slug: 'jobgether',
  async fetchJobs(ctx) {
    const seen = new Map<string, RawJob>();
    for (const place of JOBGETHER_LOCATIONS) {
      for (let page = 1; page <= PAGES; page++) {
        const url = new URL('https://jobgether.com/api/v1/jobs');
        url.searchParams.set('locations', place);
        url.searchParams.set('sort', 'date');
        url.searchParams.set('postedWithin', '14');
        url.searchParams.set('limit', String(LIMIT));
        url.searchParams.set('page', String(page));
        const data = await getJson<Page>(ctx, url.toString());
        for (const j of data.jobs ?? []) if (j.id && j.title && j.url && nameOf(j.company) && !seen.has(String(j.id))) seen.set(String(j.id), toRaw(j));
        if (!data.pagination?.hasMore || !data.jobs?.length) break;
      }
    }
    return [...seen.values()];
  },
};

const nameOf = (c: JobgetherJob['company']) => (typeof c === 'string' ? c : (c?.name ?? '')).trim();
const list = (v: string | string[] | null | undefined) => (Array.isArray(v) ? v : v ? [v] : []).map((s) => String(s).trim()).filter(Boolean).join(', ');
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

/** "60000-80000 EUR": the currency is given, the period isn't, so only yearly-sized figures are used. */
function salaryOf(text: string | null | undefined): RawJob['salary'] {
  const m = /^\s*(\d+)\s*-\s*(\d+)\s*([A-Z]{3})\s*$/.exec(text ?? '');
  if (!m || !['USD', 'EUR', 'GBP'].includes(m[3]!) || Number(m[1]) < 10_000 || Number(m[2]) < Number(m[1])) return null;
  return { min: Number(m[1]), max: Number(m[2]), currency: m[3]!, period: 'YEAR' };
}

export function toRaw(j: JobgetherJob): RawJob {
  const company = nameOf(j.company);
  const facts = [
    ['Field', list(j.jobFunctions)],
    ['Contract', list(j.contractType)],
    ['Experience', list(j.experience)],
    ['Open to', list(j.location)],
  ].filter(([, v]) => v);
  return {
    externalId: String(j.id),
    title: j.title.trim(),
    companyName: company,
    descriptionHtml: `<p>${esc(company)} is hiring for ${esc(j.title.trim())}.</p>${facts.length ? `<ul>${facts.map(([k, v]) => `<li>${k}: ${esc(v!)}</li>`).join('')}</ul>` : ''}`,
    applyUrl: j.url,
    sourceUrl: j.url,
    locationText: list(j.location),
    workplace: /hybrid/i.test(j.remote ?? '') ? 'HYBRID' : 'REMOTE',
    employmentType: employmentFrom(list(j.contractType)),
    salary: salaryOf(j.salaryRange),
    postedAt: toDate(j.postedAt) ?? new Date(),
  };
}
