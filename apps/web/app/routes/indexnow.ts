import type { Route } from './+types/indexnow';
import { indexNowKey } from '@kjobs/core';

/** The IndexNow key file. Search engines fetch it to confirm our pings come from this site. */
export function loader({ context }: Route.LoaderArgs) {
  return new Response(indexNowKey(context.config), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' } });
}
