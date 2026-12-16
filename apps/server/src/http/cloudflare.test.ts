import { describe, expect, it } from 'vitest';
import type { Request } from 'express';
import { isCloudflare } from './cloudflare.js';
import { clientIp, visitorCountry } from './request.js';

const req = (ip: string, headers: Record<string, string> = {}) =>
  ({ ip, socket: { remoteAddress: ip }, query: {}, cookies: {}, header: (h: string) => headers[h.toLowerCase()] }) as unknown as Request;

describe('Cloudflare client address', () => {
  it('recognises Cloudflare edge addresses, IPv4 and IPv6', () => {
    expect(isCloudflare('162.158.1.1')).toBe(true);
    expect(isCloudflare('::ffff:104.16.5.5')).toBe(true);
    expect(isCloudflare('2606:4700::1')).toBe(true);
    expect(isCloudflare('102.88.167.36')).toBe(false);
    expect(isCloudflare('not-an-ip')).toBe(false);
  });

  it('uses CF-Connecting-IP and CF-IPCountry only from Cloudflare', () => {
    const viaCf = req('162.158.1.1', { 'cf-connecting-ip': '102.88.167.36', 'cf-ipcountry': 'KE' });
    expect(clientIp(viaCf)).toBe('102.88.167.36');
    expect(visitorCountry(viaCf)).toBe('KE');
    const spoofed = req('203.0.113.9', { 'cf-connecting-ip': '1.2.3.4', 'cf-ipcountry': 'KE' });
    expect(clientIp(spoofed)).toBe('203.0.113.9');
    expect(visitorCountry(spoofed)).toBe('NG');
  });
});
