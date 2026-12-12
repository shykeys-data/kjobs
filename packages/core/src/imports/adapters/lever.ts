import type { Adapter, RawJob } from '../types.js';
import { employmentFrom, getJson, positiveOrNull, toDate } from '../http.js';
import { workplaceFrom } from './ats-common.js';

interface LeverPosting {
  id: string;
  text: string;
  hostedUrl: string;
  applyUrl?: string;
  createdAt?: number;
  workplaceType?: string;
  country?: string;
  categories?: { location?: string; allLocations?: string[]; commitment?: string; team?: string };
  description?: string;
  lists?: { text: string; content: string }[];
  additional?: string;
  salaryRange?: { min?: number; max?: number; currency?: string; interval?: string };
}

/** api.lever.co/v0/postings/<company>: one company's public postings. */
export const lever: Adapter = {
  slug: 'lever',
  async fetchJobs(ctx) {
    if (!ctx.atsToken) throw new Error('Lever needs a company handle');
    const rows = await getJson<LeverPosting[]>(ctx, `https://api.lever.co/v0/postings/${encodeURIComponent(ctx.atsToken)}?mode=json`);
    return rows.map(toRaw);
  },
};

export function toRaw(p: LeverPosting): RawJob {
  const locations = p.categories?.allLocations?.length ? p.categories.allLocations : [p.categories?.location ?? ''];
  const lists = (p.lists ?? []).map((l) => `<h3>${l.text}</h3><ul>${l.content}</ul>`).join('');
  const interval = (p.salaryRange?.interval ?? '').toLowerCase();
  const min = positiveOrNull(p.salaryRange?.min);
  const max = positiveOrNull(p.salaryRange?.max);
  return {
    externalId: p.id,
    title: p.text.trim(),
    companyName: '',
    descriptionHtml: `${p.description ?? ''}${lists}${p.additional ?? ''}`,
    applyUrl: p.applyUrl ?? p.hostedUrl,
    sourceUrl: p.hostedUrl,
    locationText: [locations.join('; '), p.country].filter(Boolean).join(' | '),
    workplace: workplaceFrom(locations.join(' '), p.workplaceType),
    employmentType: employmentFrom(p.categories?.commitment),
    salary: min || max ? { min, max, currency: p.salaryRange?.currency ?? null, period: interval.includes('hour') ? 'HOUR' : interval.includes('month') ? 'MONTH' : 'YEAR' } : null,
    postedAt: toDate(p.createdAt) ?? new Date(),
  };
}
