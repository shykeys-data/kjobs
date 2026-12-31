import type { Adapter, RawJob } from '../types.js';
import { employmentFrom, getJson, toDate } from '../http.js';

interface RemotiveJob {
  id: number;
  url: string;
  title: string;
  company_name: string;
  category?: string;
  job_type?: string | null;
  publication_date?: string | null;
  candidate_required_location?: string | null;
  salary?: string | null;
  description?: string | null;
}

/**
 * remotive.com/api/remote-jobs. No key. Their terms (github.com/remotive-com/remote-jobs-api):
 * name Remotive and link to the job on Remotive; at most about 4 requests a day; never send the jobs to
 * other sites (Google Jobs, LinkedIn...) or use them to collect email addresses. So this source has
 * no Google Jobs markup, search pings, social posts or alert emails: see its row in the seed.
 */
export const remotive: Adapter = {
  slug: 'remotive',
  async fetchJobs(ctx) {
    const data = await getJson<{ jobs?: RemotiveJob[] }>(ctx, 'https://remotive.com/api/remote-jobs');
    return (data.jobs ?? []).filter((j) => j.id && j.url && j.title && j.company_name).map(toRaw);
  },
};

/** "$40,000 - $50,000", "$40k-$60k", "$30 - $45 /hour". Anything less clear is left out. */
export function parseUsdSalary(text: string | null | undefined): RawJob['salary'] {
  const t = (text ?? '').toLowerCase();
  // Only plain US dollars: "CA$", "€" or "£" amounts would be shown wrongly.
  if (!/(^|[^a-z])\$\s*\d/.test(t) || /€|£|\b(cad|aud|eur|gbp|inr)\b/.test(t)) return null;
  const nums = [...t.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(k)?(?![a-z\d])/g)].map((m) => Number(m[1]!.replace(/,/g, '')) * (m[2] ? 1000 : 1)).filter((n) => n > 0);
  if (nums.length < 1 || nums.length > 2) return null;
  const min = Math.round(nums[0]!);
  const max = Math.round(nums[1] ?? nums[0]!);
  if (max < min) return null;
  const period = /hour|\/\s*hr?\b/.test(t) ? 'HOUR' : /month|\/\s*mo\b/.test(t) ? 'MONTH' : min >= 10_000 ? 'YEAR' : null;
  return period ? { min, max, currency: 'USD', period } : null;
}

export function toRaw(j: RemotiveJob): RawJob {
  // Dates come without a zone ("2026-12-20T10:23:26"); read them as UTC.
  const date = j.publication_date && !/[zZ]|[+-]\d\d:?\d\d$/.test(j.publication_date) ? `${j.publication_date}Z` : j.publication_date;
  return {
    externalId: String(j.id),
    title: j.title.trim(),
    companyName: j.company_name.trim(),
    descriptionHtml: j.description ?? '',
    applyUrl: j.url,
    sourceUrl: j.url,
    locationText: (j.candidate_required_location ?? '').trim(),
    workplace: 'REMOTE',
    employmentType: employmentFrom(j.job_type),
    salary: parseUsdSalary(j.salary),
    postedAt: toDate(date) ?? new Date(),
  };
}
