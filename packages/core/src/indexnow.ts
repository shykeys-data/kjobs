import type { Database } from '@kjobs/db';
import { jobPath } from '@kjobs/shared';
import { sql } from 'kysely';
import type { Config } from './config.js';
import { sha256 } from './util/crypto.js';
import { getSetting, setSetting } from './worker.js';

/**
 * IndexNow tells Bing, Yandex, Seznam and Naver about new and closed pages within minutes.
 * Bing's index also feeds ChatGPT search and Copilot, so new jobs can be found and cited sooner.
 * The key is derived from APP_SECRET, so it never needs storing; it is served at /indexnow.txt.
 */
export function indexNowKey(config: Pick<Config, 'APP_SECRET'>): string {
  return sha256(`${config.APP_SECRET}:indexnow`).slice(0, 32);
}

const ENDPOINT = 'https://api.indexnow.org/indexnow';
const MAX_URLS = 10_000;

/** Sends job pages published or closed since the last ping. Production only; one request per worker run at most. */
export async function pingIndexNow(
  db: Database,
  config: Config,
  fetchImpl: typeof fetch = fetch,
  now = new Date(),
): Promise<{ sent: number; skipped?: string }> {
  if (!config.isProduction) return { sent: 0, skipped: 'not production' };
  const last = await getSetting<string>(db, 'indexnow_last');
  // First run: only the last day, so we don't flood the endpoint.
  const since = last ? new Date(last) : new Date(now.getTime() - 86_400_000);
  const rows = await db
    .selectFrom('jobs')
    .innerJoin('companies', 'companies.id', 'jobs.company_id')
    .innerJoin('sources', 'sources.id', 'jobs.source_id')
    .select(['jobs.id', 'jobs.title', 'companies.name as company'])
    // Same rule as the sitemap: some sources don't let us send their jobs to other sites.
    .where('sources.allow_sitemap', '=', 1)
    .where((eb) => eb.or([eb('jobs.published_at', '>', since), eb('jobs.closed_at', '>', since)]))
    .where('jobs.published_at', 'is not', null)
    .orderBy(sql`COALESCE(jobs.closed_at, jobs.published_at)`, 'desc')
    .limit(MAX_URLS)
    .execute();
  if (!rows.length) {
    await setSetting(db, 'indexnow_last', now.toISOString());
    return { sent: 0 };
  }
  const origin = config.PUBLIC_URL.replace(/\/$/, '');
  const host = new URL(origin).host;
  const key = indexNowKey(config);
  const res = await fetchImpl(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'User-Agent': config.IMPORT_USER_AGENT },
    body: JSON.stringify({ host, key, keyLocation: `${origin}/indexnow.txt`, urlList: rows.map((r) => `${origin}${jobPath(r.title, r.company, r.id)}`) }),
  });
  // 200 and 202 both mean accepted. Anything else: try again next run.
  if (res.status !== 200 && res.status !== 202) return { sent: 0, skipped: `IndexNow answered ${res.status}` };
  await setSetting(db, 'indexnow_last', now.toISOString());
  return { sent: rows.length };
}
