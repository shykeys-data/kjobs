import type { Adapter, RawJob } from '../types.js';
import { employmentFrom, getJson, toDate } from '../http.js';

interface ArbeitnowJob {
  slug: string;
  company_name: string;
  title: string;
  description: string;
  remote: boolean;
  url: string;
  job_types?: string[];
  location?: string;
  created_at?: number;
}

/** arbeitnow.com/api/job-board-api. Mostly Europe; only remote jobs are read, and the location rules decide. */
export const arbeitnow: Adapter = {
  slug: 'arbeitnow',
  async fetchJobs(ctx) {
    const out: RawJob[] = [];
    for (let page = 1; page <= 3; page++) {
      const data = await getJson<{ data?: ArbeitnowJob[] }>(ctx, `https://www.arbeitnow.com/api/job-board-api?page=${page}`);
      const rows = data.data ?? [];
      out.push(...rows.filter((r) => r.remote).map(toRaw));
      if (rows.length === 0) break;
    }
    return out;
  },
};

export function toRaw(r: ArbeitnowJob): RawJob {
  return {
    externalId: r.slug,
    title: r.title.trim(),
    companyName: r.company_name.trim(),
    descriptionHtml: r.description,
    applyUrl: r.url,
    sourceUrl: r.url,
    locationText: r.location ?? '',
    workplace: 'REMOTE',
    employmentType: employmentFrom(r.job_types?.[0]),
    postedAt: toDate(r.created_at) ?? new Date(),
  };
}
