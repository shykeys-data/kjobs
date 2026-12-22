import type { Route } from './+types/robots';

/** Production allows every crawler, AI search and AI training bots included (brief, section 10). */
export function loader({ context }: Route.LoaderArgs) {
  const origin = context.config.PUBLIC_URL;
  const body =
    context.config.APP_ENV === 'production'
      ? [
          'User-agent: *',
          'Allow: /',
          'Disallow: /api/',
          'Disallow: /alerts',
          'Disallow: /employers/',
          'Disallow: /fr/alerts',
          'Disallow: /country',
          'Disallow: /language',
          'Disallow: /recommend',
          '',
          `Sitemap: ${origin}/sitemap.xml`,
          '',
        ].join('\n')
      : 'User-agent: *\nDisallow: /\n';
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
