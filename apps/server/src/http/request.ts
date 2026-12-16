import { isIP } from 'node:net';
import type { Request } from 'express';
import { isCloudflare } from './cloudflare.js';
import { countryByIso, isAfrican, FALLBACK_COUNTRY_ORDER } from '@kjobs/shared';

export const SESSION_COOKIE = 'kj_s';
export const COUNTRY_COOKIE = 'kj_c';

/** The address that connected to us (Cloudflare's edge once the site is proxied). */
function peerIp(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? '0.0.0.0';
}

/**
 * The visitor's real IP. Behind Cloudflare every request arrives from an edge
 * address, so rate limits would lump all visitors together; Cloudflare puts the
 * visitor's address in CF-Connecting-IP. That header is only trusted when the
 * request really came from Cloudflare, so nobody can fake it by sending it directly.
 */
export function clientIp(req: Request): string {
  const peer = peerIp(req);
  const cf = req.header('cf-connecting-ip');
  return cf && isCloudflare(peer) && isIP(cf) ? cf : peer;
}

/**
 * The visitor's African country: ?country= wins, then the saved choice,
 * then Cloudflare's CF-IPCountry header, then Nigeria.
 */
export function visitorCountry(req: Request): string {
  const candidates = [
    typeof req.query.country === 'string' ? req.query.country : undefined,
    req.cookies?.[COUNTRY_COOKIE] as string | undefined,
    isCloudflare(peerIp(req)) ? req.header('cf-ipcountry') : undefined,
  ];
  for (const c of candidates) {
    const iso = c?.toUpperCase();
    if (iso && countryByIso(iso) && isAfrican(iso)) return iso;
  }
  return FALLBACK_COUNTRY_ORDER[0];
}

export function sessionToken(req: Request): string | undefined {
  return req.cookies?.[SESSION_COOKIE] as string | undefined;
}
