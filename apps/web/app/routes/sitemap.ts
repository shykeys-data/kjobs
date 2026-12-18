import { data } from 'react-router';
import type { Route } from './+types/sitemap';
import { sitemapJobs } from '@kjobs/core';
import { jobPath } from '@kjobs/shared';
import { GUIDES } from '../lib/guides';
import { CITY_MIN_JOBS, cityLocalCounts, HUB_MIN_JOBS, africaStats, cached, companiesWithJobs, countryHubStats, indexedHubs } from '../lib/queries.server';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function urlset(entries: { loc: string; lastmod?: string }[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries
    .map((e) => `  <url><loc>${esc(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}</url>`)
    .join('\n')}\n</urlset>\n`;
}

/** Sitemaps split by type (brief: rebuilt every hour, closed jobs leave the same day). */
export async function loader({ params, context }: Route.LoaderArgs) {
  const { db, config } = context;
  const origin = config.PUBLIC_URL;
  const name = params.name?.replace(/\.xml$/, '');
  const now = new Date().toISOString();
  const xml = await cached(`sitemap:${name}`, 60 * 60_000, async () => {
    switch (name) {
      case 'pages':
        return urlset(
          ['/', '/remote-jobs-africa-report', '/companies', '/guides', '/about', '/how-we-source-jobs', '/report-a-scam', '/post-a-job', '/privacy', '/terms', '/contact', ...GUIDES.map((g) => `/guides/${g.slug}`)].map((p) => ({
            loc: origin + p,
          })),
        );
      case 'hubs': {
        const entries: { loc: string; lastmod?: string }[] = [];
        const africa = await africaStats(db);
        entries.push({ loc: `${origin}/remote-jobs-africa`, lastmod: now });
        for (const c of africa.categories) if (c.count >= HUB_MIN_JOBS && c.slug !== 'other') entries.push({ loc: `${origin}/remote-jobs-africa/${c.slug}`, lastmod: now });
        for (const h of await indexedHubs(db)) {
          entries.push({ loc: `${origin}/remote-jobs-${h.slug}`, lastmod: now });
          const s = await countryHubStats(db, h.iso2);
          for (const c of s?.categories ?? []) if (c.count >= HUB_MIN_JOBS && c.slug !== 'other') entries.push({ loc: `${origin}/remote-jobs-${h.slug}/${c.slug}`, lastmod: now });
        }
        const cities = await cityLocalCounts(db);
        for (const [slug, count] of cities) if (count >= CITY_MIN_JOBS) entries.push({ loc: `${origin}/jobs-in-${slug}`, lastmod: now });
        return urlset(entries);
      }
      case 'jobs': {
        const rows = await sitemapJobs(db);
        return urlset(rows.map((r) => ({ loc: origin + jobPath(r.title, r.company, r.id), lastmod: new Date(r.updated_at).toISOString() })));
      }
      case 'companies': {
        const rows = await companiesWithJobs(db, 5000);
        return urlset(rows.map((c) => ({ loc: `${origin}/company/${c.slug}` })));
      }
      default:
        return null;
    }
  });
  if (!xml) throw data(null, { status: 404 });
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
