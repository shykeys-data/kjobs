import type { Adapter, RawJob } from '../types.js';
import { employmentFrom, getJson, positiveOrNull, toDate } from '../http.js';

interface JobicyJob {
  id: number;
  url: string;
  jobTitle: string;
  companyName: string;
  companyLogo?: string;
  jobType?: string[];
  jobGeo?: string;
  jobDescription?: string;
  jobExcerpt?: string;
  pubDate?: string;
  expiryDate?: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  salaryPeriod?: string | null;
  annualSalaryMin?: number | null;
  annualSalaryMax?: number | null;
}

interface JobicyPage {
  jobs: JobicyJob[];
  nextCursor?: string | null;
  hasMore?: boolean;
}

/** jobicy.com/api/jobs (the unified endpoint; v2 is marked legacy). Two pages of 100. */
export const jobicy: Adapter = {
  slug: 'jobicy',
  async fetchJobs(ctx) {
    const out: RawJob[] = [];
    let cursor: string | null | undefined;
    for (let page = 0; page < 2; page++) {
      const url = new URL('https://jobicy.com/api/jobs');
      if (cursor) url.searchParams.set('cursor', cursor);
      const data = await getJson<JobicyPage>(ctx, url.toString());
      out.push(...(data.jobs ?? []).map(toRaw));
      if (!data.hasMore || !data.nextCursor) break;
      cursor = data.nextCursor;
    }
    return out;
  },
};

function periodOf(p: string | null | undefined): 'HOUR' | 'MONTH' | 'YEAR' | null {
  const t = (p ?? '').toLowerCase();
  if (t.startsWith('hour')) return 'HOUR';
  if (t.startsWith('month')) return 'MONTH';
  if (t.startsWith('year') || t.startsWith('annual')) return 'YEAR';
  return null;
}

export function toRaw(j: JobicyJob): RawJob {
  const min = positiveOrNull(j.salaryMin ?? j.annualSalaryMin);
  const max = positiveOrNull(j.salaryMax ?? j.annualSalaryMax);
  const geo = (j.jobGeo ?? '').replace(/\s+/g, ' ').trim();
  return {
    externalId: String(j.id),
    title: j.jobTitle.trim(),
    companyName: j.companyName.trim(),
    companyLogo: j.companyLogo ?? null,
    descriptionHtml: j.jobDescription ?? j.jobExcerpt ?? '',
    applyUrl: j.url,
    sourceUrl: j.url,
    locationText: geo,
    worldwide: /^anywhere$/i.test(geo),
    workplace: 'REMOTE',
    employmentType: employmentFrom(j.jobType?.[0]),
    salary: min || max ? { min, max, currency: j.salaryCurrency ?? 'USD', period: periodOf(j.salaryPeriod) ?? (j.annualSalaryMin ? 'YEAR' : null) } : null,
    postedAt: toDate(j.pubDate) ?? new Date(),
    validThrough: toDate(j.expiryDate),
  };
}
