import { mkdir, writeFile } from 'node:fs/promises';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Database } from '@kjobs/db';
import type { Config } from './config.js';
import { sha256 } from './util/crypto.js';

const MAX_BYTES = 300 * 1024;
const PER_RUN = 40;
const RETRY_DAYS = 7;

/** Image types we keep, recognised by their first bytes, not by what the server claims. SVG is never kept: it can carry script. */
function sniff(b: Uint8Array): 'png' | 'jpg' | 'webp' | 'gif' | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'webp';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'gif';
  return null;
}

/**
 * A relative LOGO_DIR is taken from the release folder (three levels up from this file), not from the
 * working directory: the web server and the worker start in different folders but run the same release.
 */
export function logoDir(config: Pick<Config, 'LOGO_DIR'>): string {
  return isAbsolute(config.LOGO_DIR) ? config.LOGO_DIR : resolve(fileURLToPath(new URL('../../../', import.meta.url)), config.LOGO_DIR);
}

/**
 * Saves up to 40 company logos per run to LOGO_DIR. Failed downloads are retried after a week;
 * meanwhile the page shows the company's letter instead of a broken image.
 */
export async function cacheLogos(db: Database, config: Config, fetchImpl: typeof fetch = fetch, now = new Date()): Promise<{ saved: number; failed: number }> {
  const retryBefore = new Date(now.getTime() - RETRY_DAYS * 86_400_000);
  const rows = await db
    .selectFrom('companies')
    .select(['id', 'logo_url'])
    .where('logo_url', 'is not', null)
    .where('logo_file', 'is', null)
    .where((eb) => eb.or([eb('logo_checked_at', 'is', null), eb('logo_checked_at', '<', retryBefore)]))
    .orderBy('id', 'desc')
    .limit(PER_RUN)
    .execute();
  if (!rows.length) return { saved: 0, failed: 0 };
  const dir = logoDir(config);
  await mkdir(dir, { recursive: true });
  let saved = 0;
  let failed = 0;
  for (const r of rows) {
    let file: string | null = null;
    try {
      const url = new URL(r.logo_url!);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('bad scheme');
      const res = await fetchImpl(url, { headers: { 'User-Agent': config.IMPORT_USER_AGENT, Accept: 'image/png,image/jpeg,image/webp,image/gif' }, signal: AbortSignal.timeout(8000), redirect: 'follow' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const len = Number(res.headers.get('content-length') ?? 0);
      if (len > MAX_BYTES) throw new Error('too big');
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.byteLength > MAX_BYTES || buf.byteLength < 64) throw new Error('bad size');
      const ext = sniff(buf);
      if (!ext) throw new Error('not an image');
      file = `${r.id}-${sha256(Buffer.from(buf).toString('base64')).slice(0, 10)}.${ext}`;
      await writeFile(resolve(dir, file), buf);
      saved++;
    } catch {
      failed++;
    }
    await db.updateTable('companies').set({ logo_file: file, logo_checked_at: now }).where('id', '=', r.id).execute();
  }
  return { saved, failed };
}
