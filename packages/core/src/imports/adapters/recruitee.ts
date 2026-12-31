import type { Workplace } from '@kjobs/shared';
import type { Adapter, RawJob } from '../types.js';
import { employmentFrom, getJson, positiveOrNull, toDate } from '../http.js';

interface RecruiteeLocation {
  name?: string | null;
  city?: string | null;
  country?: string | null;
  country_code?: string | null;
}

interface RecruiteeOffer {
  id: number;
  title: string;
  status?: string;
  description?: string | null;
  requirements?: string | null;
  location?: string | null;
  city?: string | null;
  country?: string | null;
  country_code?: string | null;
  locations?: RecruiteeLocation[] | null;
  remote?: boolean;
  hybrid?: boolean;
  on_site?: boolean;
  employment_type_code?: string | null;
  salary?: { min?: number | string | null; max?: number | string | null; period?: string | null; currency?: string | null } | null;
  published_at?: string | null;
  created_at?: string | null;
  close_at?: string | null;
  careers_url: string;
  careers_apply_url?: string | null;
}

/** Standing "send us your CV" pages, not open jobs. */
const TALENT_POOL_RE = /\b(recruitment board|talent (pool|community|network)|spontaneous application|candidature spontan[ée]e|open application|general application|future opportunities)\b/i;

/**
 * {company}.recruitee.com/api/offers/: the public Careers Site API (docs.recruitee.com/reference/offers).
 * No key; the full advert is in the list.
 */
export const recruitee: Adapter = {
  slug: 'recruitee',
  async fetchJobs(ctx) {
    if (!ctx.atsToken) throw new Error('Recruitee needs a careers site name');
    const data = await getJson<{ offers?: RecruiteeOffer[] }>(ctx, `https://${encodeURIComponent(ctx.atsToken)}.recruitee.com/api/offers/`);
    return (data.offers ?? []).filter((o) => (!o.status || o.status === 'published') && !TALENT_POOL_RE.test(o.title)).map(toRaw);
  },
};

function workplaceOf(o: RecruiteeOffer): Workplace {
  if (o.remote) return 'REMOTE';
  if (o.hybrid) return 'HYBRID';
  return 'ONSITE';
}

export function toRaw(o: RecruiteeOffer): RawJob {
  const places: RecruiteeLocation[] = o.locations?.length ? o.locations : [{ city: o.city, country: o.country, country_code: o.country_code, name: o.location }];
  const text = places.map((p) => [p.city, p.country].map((s) => s?.trim()).filter(Boolean).join(', ') || p.name?.trim() || '').filter(Boolean);
  const codes = places.map((p) => p.country_code?.trim().toUpperCase()).filter((c): c is string => Boolean(c));
  const min = positiveOrNull(o.salary?.min);
  const max = positiveOrNull(o.salary?.max);
  const period = (o.salary?.period ?? '').toLowerCase();
  return {
    externalId: String(o.id),
    title: o.title.trim(),
    companyName: '',
    descriptionHtml: `${o.description ?? ''}${o.requirements ?? ''}`,
    applyUrl: o.careers_apply_url ?? o.careers_url,
    sourceUrl: o.careers_url,
    locationText: [...new Set(text)].join('; ') || (o.location ?? ''),
    // Codes are only trusted when every place has one; otherwise the text decides.
    countries: codes.length === places.length ? [...new Set(codes)] : undefined,
    workplace: workplaceOf(o),
    employmentType: employmentFrom(o.employment_type_code),
    salary: min || max ? { min, max, currency: o.salary?.currency ?? null, period: period.startsWith('hour') ? 'HOUR' : period.startsWith('month') ? 'MONTH' : period.startsWith('year') ? 'YEAR' : null } : null,
    postedAt: toDate(o.published_at) ?? toDate(o.created_at) ?? new Date(),
    validThrough: toDate(o.close_at),
  };
}
