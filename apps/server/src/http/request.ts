import type { Request } from 'express';
import { countryByIso, isAfrican, FALLBACK_COUNTRY_ORDER } from '@kjobs/shared';

export const SESSION_COOKIE = 'kj_s';
export const COUNTRY_COOKIE = 'kj_c';

/** The client IP. Express resolves X-Forwarded-For when trust proxy is on. */
export function clientIp(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? '0.0.0.0';
}

/**
 * The visitor's African country: ?country= wins, then the saved choice,
 * then Cloudflare's CF-IPCountry header, then Nigeria.
 */
export function visitorCountry(req: Request): string {
  const candidates = [
    typeof req.query.country === 'string' ? req.query.country : undefined,
    req.cookies?.[COUNTRY_COOKIE] as string | undefined,
    req.header('cf-ipcountry'),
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
