import type { Route } from './+types/ads-txt';

/** /ads.txt names Google as our only authorised ad seller once AdSense is set up. */
export function loader({ context }: Route.LoaderArgs) {
  const client = context.config.ADSENSE_CLIENT;
  if (!client) return new Response('Not found\n', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const pub = client.replace(/^ca-/, '');
  return new Response(`google.com, ${pub}, DIRECT, f08c47fec0942fa0\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' },
  });
}
