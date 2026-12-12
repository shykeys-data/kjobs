import type { Adapter, RawJob } from '../types.js';
import { employmentFrom, getJson, toDate } from '../http.js';
import { workplaceFrom } from './ats-common.js';

interface AshbyJob {
  id: string;
  title: string;
  location?: string;
  secondaryLocations?: { location?: string }[];
  isRemote?: boolean;
  workplaceType?: string;
  descriptionHtml?: string;
  publishedAt?: string;
  employmentType?: string;
  jobUrl: string;
  applyUrl?: string;
  isListed?: boolean;
  address?: { postalAddress?: { addressCountry?: string } };
}

/** api.ashbyhq.com/posting-api/job-board/<board>: one company's public job board. */
export const ashby: Adapter = {
  slug: 'ashby',
  async fetchJobs(ctx) {
    if (!ctx.atsToken) throw new Error('Ashby needs a job board name');
    const data = await getJson<{ jobs?: AshbyJob[] }>(ctx, `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(ctx.atsToken)}?includeCompensation=false`);
    return (data.jobs ?? []).filter((j) => j.isListed !== false).map(toRaw);
  },
};

export function toRaw(j: AshbyJob): RawJob {
  const locations = [j.location, ...(j.secondaryLocations ?? []).map((s) => s.location)].filter(Boolean).join('; ');
  return {
    externalId: j.id,
    title: j.title.trim(),
    companyName: '',
    descriptionHtml: j.descriptionHtml ?? '',
    applyUrl: j.applyUrl ?? j.jobUrl,
    sourceUrl: j.jobUrl,
    locationText: [locations, j.address?.postalAddress?.addressCountry].filter(Boolean).join(' | '),
    workplace: workplaceFrom(locations, j.workplaceType ?? (j.isRemote ? 'remote' : null)),
    employmentType: employmentFrom(j.employmentType),
    postedAt: toDate(j.publishedAt) ?? new Date(),
  };
}
