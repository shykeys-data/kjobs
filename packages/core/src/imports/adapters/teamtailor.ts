import type { Adapter, RawJob } from '../types.js';
import { getText, toDate } from '../http.js';
import { decodeEntities } from '../../util/html.js';
import { workplaceFrom } from './ats-common.js';

/**
 * Teamtailor careers sites publish every open job as RSS at https://{company}.teamtailor.com/jobs.rss,
 * a feed Teamtailor documents for sharing jobs with other sites. 100 jobs a page by default; we ask for
 * 200 and follow `offset` until a page comes back short.
 *
 * Item shape (checked on bamboo.teamtailor.com, 19 Dec 2026):
 *   <title>, <description> (HTML, entity-escaped), <pubDate>, <link>, <remoteStatus> (none|hybrid|fully|temporary),
 *   <guid>, <tt:locations><tt:location><tt:name/><tt:address/><tt:zip/><tt:city/><tt:country/></tt:location></tt:locations>,
 *   <tt:department>, <tt:role>
 */
export const teamtailor: Adapter = {
  slug: 'teamtailor',
  async fetchJobs(ctx) {
    if (!ctx.atsToken) throw new Error('Teamtailor needs a career site name');
    const base = `https://${encodeURIComponent(ctx.atsToken)}.teamtailor.com/jobs.rss`;
    const perPage = 200;
    const jobs: RawJob[] = [];
    for (let offset = 0; offset < 2000; offset += perPage) {
      const xml = await getText(ctx, `${base}?per_page=${perPage}&offset=${offset}`);
      const page = parseTeamtailorRss(xml);
      jobs.push(...page);
      if (page.length < perPage) break;
    }
    return jobs;
  },
};

/** First text value of a tag inside a fragment, decoded. Handles CDATA as well as escaped text. */
function tag(fragment: string, name: string): string {
  const m = fragment.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  if (!m) return '';
  const raw = m[1]!.trim();
  const cdata = raw.match(/^<!\[CDATA\[([\s\S]*)\]\]>$/);
  return cdata ? cdata[1]! : decodeEntities(raw);
}

function all(fragment: string, name: string): string[] {
  return [...fragment.matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'g'))].map((m) => m[1]!);
}

export function parseTeamtailorRss(xml: string): RawJob[] {
  return all(xml, 'item').map(toRaw).filter((j): j is RawJob => j !== null);
}

function toRaw(item: string): RawJob | null {
  const title = tag(item, 'title');
  const link = tag(item, 'link');
  if (!title || !link) return null;
  const places = all(item, 'tt:location').map((l) => {
    const city = tag(l, 'tt:city');
    const country = tag(l, 'tt:country');
    return [city, country].filter(Boolean).join(', ') || tag(l, 'tt:name');
  });
  const remote = tag(item, 'remoteStatus').toLowerCase();
  const locationText = [...new Set(places.filter(Boolean))].join('; ');
  // The job number in the link (".../jobs/8902932-senior-finance-associate") is stable; the guid is the fallback.
  const id = link.match(/\/jobs\/(\d+)/)?.[1] ?? tag(item, 'guid');
  return {
    externalId: id,
    title: title.trim(),
    companyName: '',
    descriptionHtml: tag(item, 'description'),
    applyUrl: link,
    sourceUrl: link,
    locationText: remote === 'fully' && !locationText ? 'Remote' : locationText,
    workplace: workplaceFrom(locationText, remote === 'fully' ? 'remote' : remote === 'hybrid' ? 'hybrid' : remote === 'none' ? 'onsite' : null),
    employmentType: null,
    postedAt: toDate(tag(item, 'pubDate')) ?? new Date(),
  };
}
