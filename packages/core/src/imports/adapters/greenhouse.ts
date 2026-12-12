import type { Adapter, RawJob } from '../types.js';
import { getJson, toDate } from '../http.js';
import { decodeEntities } from '../../util/html.js';
import { workplaceFrom } from './ats-common.js';

interface GreenhouseJob {
  id: number;
  title: string;
  absolute_url: string;
  updated_at?: string;
  first_published?: string;
  application_deadline?: string | null;
  company_name?: string;
  location?: { name?: string };
  offices?: { name?: string; location?: string | null }[];
  content?: string;
}

/** boards-api.greenhouse.io: one company's public job board. */
export const greenhouse: Adapter = {
  slug: 'greenhouse',
  async fetchJobs(ctx) {
    if (!ctx.atsToken) throw new Error('Greenhouse needs a board token');
    const data = await getJson<{ jobs?: GreenhouseJob[] }>(ctx, `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(ctx.atsToken)}/jobs?content=true`);
    return (data.jobs ?? []).map(toRaw);
  },
};

export function toRaw(j: GreenhouseJob): RawJob {
  const location = j.location?.name ?? '';
  const offices = (j.offices ?? []).map((o) => o.location || o.name).filter(Boolean).join('; ');
  return {
    externalId: String(j.id),
    title: j.title.trim(),
    companyName: j.company_name?.trim() || '',
    descriptionHtml: decodeEntities(j.content ?? ''),
    applyUrl: j.absolute_url,
    sourceUrl: j.absolute_url,
    locationText: [location, offices].filter(Boolean).join(' | '),
    workplace: workplaceFrom(location),
    postedAt: toDate(j.first_published) ?? toDate(j.updated_at) ?? new Date(),
    validThrough: toDate(j.application_deadline),
  };
}
