import type { Adapter, RawJob } from '../types.js';
import { employmentFrom, getJson, toDate } from '../http.js';
import { workplaceFrom } from './ats-common.js';

interface WorkableJob {
  title: string;
  shortcode: string;
  employment_type?: string;
  telecommuting?: boolean;
  url: string;
  application_url?: string;
  published_on?: string;
  created_at?: string;
  country?: string;
  city?: string;
  state?: string;
  locations?: { country?: string; countryCode?: string; city?: string; region?: string; hidden?: boolean }[];
  description?: string;
}

/** apply.workable.com widget API: one account's public jobs. */
export const workable: Adapter = {
  slug: 'workable',
  async fetchJobs(ctx) {
    if (!ctx.atsToken) throw new Error('Workable needs an account name');
    const data = await getJson<{ jobs?: WorkableJob[] }>(ctx, `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(ctx.atsToken)}?details=true`);
    return (data.jobs ?? []).map(toRaw);
  },
};

export function toRaw(j: WorkableJob): RawJob {
  const locs = (j.locations ?? []).filter((l) => !l.hidden);
  const text = locs.length ? locs.map((l) => [l.city, l.country].filter(Boolean).join(', ')).join('; ') : [j.city, j.state, j.country].filter(Boolean).join(', ');
  const codes = locs.map((l) => l.countryCode?.toUpperCase()).filter((c): c is string => Boolean(c));
  return {
    externalId: j.shortcode,
    title: j.title.trim(),
    companyName: '',
    descriptionHtml: j.description ?? '',
    applyUrl: j.application_url ?? j.url,
    sourceUrl: j.url,
    locationText: text,
    countries: codes.length ? codes : undefined,
    workplace: workplaceFrom(text, j.telecommuting ?? null),
    employmentType: employmentFrom(j.employment_type),
    postedAt: toDate(j.published_on) ?? toDate(j.created_at) ?? new Date(),
  };
}
