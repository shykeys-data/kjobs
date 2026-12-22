import type { Route } from './+types/sitemap-index';

// French lists sit beside the English ones (plan: "Addresses and Google language tags").
const NAMES = ['pages', 'hubs', 'jobs', 'companies', 'fr-pages', 'fr-hubs', 'fr-companies'];

export function loader({ context }: Route.LoaderArgs) {
  const origin = context.config.PUBLIC_URL;
  const now = new Date().toISOString();
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${NAMES.map((n) => `  <sitemap><loc>${origin}/sitemaps/${n}.xml</loc><lastmod>${now}</lastmod></sitemap>`).join('\n')}\n</sitemapindex>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
