import type { Adapter, RawJob } from '../types.js';
import { getJson, toDate } from '../http.js';

interface WorkingNomadsJob {
  url: string;
  title: string;
  description?: string;
  company_name: string;
  category_name?: string;
  tags?: string;
  location?: string;
  pub_date?: string;
}

/**
 * workingnomads.com/api/exposed_jobs/: one page with about 40 remote jobs. The feed states no usage
 * rules, so the source starts switched off until Working Nomads agrees (hello@workingnomads.com).
 */
export const workingNomads: Adapter = {
  slug: 'workingnomads',
  async fetchJobs(ctx) {
    const rows = await getJson<WorkingNomadsJob[]>(ctx, 'https://www.workingnomads.com/api/exposed_jobs/');
    return rows.filter((j) => j.url && j.title && j.company_name).map(toRaw);
  },
};

export function toRaw(j: WorkingNomadsJob): RawJob {
  return {
    externalId: j.url.match(/\/go\/(\d+)/)?.[1] ?? j.url,
    title: j.title.trim(),
    companyName: j.company_name.trim(),
    descriptionHtml: j.description ?? '',
    applyUrl: j.url,
    sourceUrl: j.url,
    locationText: (j.location ?? '').trim(),
    workplace: 'REMOTE',
    postedAt: toDate(j.pub_date) ?? new Date(),
  };
}
