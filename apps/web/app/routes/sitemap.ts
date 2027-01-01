import { data } from 'react-router';
import type { Route } from './+types/sitemap';
import { sitemapJobs } from '@kjobs/core';
import { jobPath, withLocale, type Locale } from '@kjobs/shared';
import { guidesFor } from '../lib/guides';
import { CITY_MIN_JOBS, cityLocalCounts, COMPANY_MIN_JOBS, HUB_MIN_JOBS, africaStats, cached, companiesWithJobs, countryHubStats, hubIndexable, listedHubs } from '../lib/queries.server';
import type { Database } from '@kjobs/db';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

interface Entry {
  loc: string;
  lastmod?: string;
  /** Both language versions, for pages that have a real French translation. */
  alternates?: { en: string; fr: string };
}

function urlset(entries: Entry[]): string {
  const line = (e: Entry) => {
    const alt = e.alternates
      ? `<xhtml:link rel="alternate" hreflang="en" href="${esc(e.alternates.en)}"/><xhtml:link rel="alternate" hreflang="fr" href="${esc(e.alternates.fr)}"/><xhtml:link rel="alternate" hreflang="x-default" href="${esc(e.alternates.en)}"/>`
      : '';
    return `  <url><loc>${esc(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}${alt}</url>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.map(line).join('\n')}\n</urlset>\n`;
}

/** Info pages and guides that exist in both languages. A guide with no French version yet stays out of the French list. */
function pagePaths(locale: Locale): string[] {
  const guides = guidesFor(locale).filter((g) => g.translated).map((g) => `/guides/${g.slug}`);
  return ['/', '/remote-jobs-africa-report', '/companies', '/guides', '/about', '/how-we-source-jobs', '/report-a-scam', '/privacy', '/terms', '/contact', ...guides, ...(locale === 'en' ? ['/post-a-job'] : [])];
}

async function hubPaths(db: Database): Promise<string[]> {
  const paths: string[] = ['/remote-jobs-africa'];
  const africa = await africaStats(db);
  for (const c of africa.categories) if (c.count >= HUB_MIN_JOBS && c.slug !== 'other') paths.push(`/remote-jobs-africa/${c.slug}`);
  for (const h of await listedHubs(db)) {
    const s = await countryHubStats(db, h.iso2);
    if (!(await hubIndexable(db, h.iso2, s?.live ?? 0))) continue;
    paths.push(`/remote-jobs-${h.slug}`);
    for (const c of s?.categories ?? []) if (c.slug !== 'other' && (await hubIndexable(db, h.iso2, c.count, c.slug))) paths.push(`/remote-jobs-${h.slug}/${c.slug}`);
  }
  const cities = await cityLocalCounts(db);
  for (const [slug, count] of cities) if (count >= CITY_MIN_JOBS) paths.push(`/jobs-in-${slug}`);
  return paths;
}

/**
 * Sitemaps split by type and language (brief: rebuilt every hour, closed jobs leave the same day).
 * French lists hold pages with a real translation; job pages stay English-only because their French
 * copies point Google to the English page.
 */
export async function loader({ params, context }: Route.LoaderArgs) {
  const { db, config } = context;
  const origin = config.PUBLIC_URL;
  const name = params.name?.replace(/\.xml$/, '');
  const now = new Date().toISOString();
  const both = (path: string, locale: Locale, lastmod?: string): Entry => ({
    loc: origin + withLocale(path, locale),
    lastmod,
    alternates: { en: origin + withLocale(path, 'en'), fr: origin + withLocale(path, 'fr') },
  });
  const frGuides = new Set(guidesFor('fr').filter((g) => g.translated).map((g) => `/guides/${g.slug}`));
  const hasFrench = (path: string) => !path.startsWith('/guides/') || frGuides.has(path);
  const xml = await cached(`sitemap:${name}`, 60 * 60_000, async () => {
    switch (name) {
      case 'pages':
        return urlset(pagePaths('en').map((p) => (p === '/post-a-job' || !hasFrench(p) ? { loc: origin + p } : both(p, 'en'))));
      case 'fr-pages':
        return urlset(pagePaths('fr').map((p) => both(p, 'fr')));
      case 'hubs':
        return urlset((await hubPaths(db)).map((p) => both(p, 'en', now)));
      case 'fr-hubs':
        return urlset((await hubPaths(db)).map((p) => both(p, 'fr', now)));
      case 'jobs': {
        const rows = await sitemapJobs(db);
        return urlset(rows.map((r) => ({ loc: origin + jobPath(r.title, r.company, r.id), lastmod: new Date(r.updated_at).toISOString() })));
      }
      case 'companies': {
        const rows = (await companiesWithJobs(db, 5000)).filter((c) => c.jobs >= COMPANY_MIN_JOBS);
        return urlset(rows.map((c) => both(`/company/${c.slug}`, 'en')));
      }
      case 'fr-companies': {
        const rows = (await companiesWithJobs(db, 5000)).filter((c) => c.jobs >= COMPANY_MIN_JOBS);
        return urlset(rows.map((c) => both(`/company/${c.slug}`, 'fr')));
      }
      default:
        return null;
    }
  });
  if (!xml) throw data(null, { status: 404 });
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
