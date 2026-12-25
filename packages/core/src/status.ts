import { sql, type Database } from '@kjobs/db';
import { parseJsonValue } from './worker.js';

/** The importer counts as stalled when it hasn't finished a run for this long (cron runs it every 5 minutes). */
export const WORKER_STALE_MINUTES = 20;

export interface SourceHealth {
  slug: string;
  lastOkAt: string | null;
  stale: boolean;
}

export interface SystemStatus {
  ok: boolean;
  workerLastRunAt: string | null;
  workerStale: boolean;
  liveJobs: number;
  sources: SourceHealth[];
  /** Semantic matching and fraud model (shadow mode). Informational: never makes the check fail. */
  ai: { embeddings: string; embeddedLiveJobs: number; liveJobs: number; scamModel: string } | null;
}

/**
 * What an uptime check needs to know: is the importer running, and has every
 * enabled source succeeded recently. A source is stale after twice its
 * schedule plus an hour without a successful run (6 hours minimum).
 */
export async function systemStatus(db: Database, now = new Date()): Promise<SystemStatus> {
  const hb = await db.selectFrom('settings').select('value').where('key', '=', 'worker_heartbeat').executeTakeFirst();
  const raw = parseJsonValue(hb?.value);
  const workerLastRunAt = typeof raw === 'string' && !Number.isNaN(Date.parse(raw)) ? raw : null;
  const workerStale = !workerLastRunAt || now.getTime() - Date.parse(workerLastRunAt) > WORKER_STALE_MINUTES * 60_000;

  const rows = await db
    .selectFrom('sources')
    .leftJoin(
      db.selectFrom('import_runs').select(['source_id', sql<Date>`MAX(finished_at)`.as('last_ok')]).where('status', '=', 'ok').groupBy('source_id').as('r'),
      'r.source_id',
      'sources.id',
    )
    .select(['sources.slug', 'sources.type', 'sources.schedule_minutes', 'sources.created_at', 'r.last_ok'])
    .where('sources.enabled', '=', 1)
    .where('sources.slug', '!=', 'korrect-jobs')
    .execute();

  // A company-board source (Greenhouse, Lever...) only runs when it has an enabled company.
  const atsInUse = new Set(
    (await db.selectFrom('companies').select('ats_type').where('ats_enabled', '=', 1).where('ats_type', 'is not', null).distinct().execute()).map((c) => String(c.ats_type)),
  );
  const sources: SourceHealth[] = rows.filter((r) => r.type !== 'ats' || atsInUse.has(r.slug)).map((r) => {
    const windowMs = Math.max(360, (r.schedule_minutes ?? 360) * 2 + 60) * 60_000;
    const since = r.last_ok ? new Date(r.last_ok).getTime() : new Date(r.created_at).getTime();
    return { slug: r.slug, lastOkAt: r.last_ok ? new Date(r.last_ok).toISOString() : null, stale: now.getTime() - since > windowMs };
  });

  const live = await db.selectFrom('jobs').select(sql<number>`COUNT(*)`.as('n')).where('status', '=', 'live').executeTakeFirstOrThrow();
  const aiRow = await db.selectFrom('settings').select('value').where('key', '=', 'ai_status').executeTakeFirst();
  const aiRaw = parseJsonValue(aiRow?.value) as { embeddings?: string; embeddedLiveJobs?: number; liveJobs?: number; scamModel?: { status?: string } } | null;
  const ai = aiRaw
    ? { embeddings: String(aiRaw.embeddings ?? 'off'), embeddedLiveJobs: Number(aiRaw.embeddedLiveJobs ?? 0), liveJobs: Number(aiRaw.liveJobs ?? 0), scamModel: String(aiRaw.scamModel?.status ?? 'off') }
    : null;
  return { ok: !workerStale && !sources.some((s) => s.stale), workerLastRunAt, workerStale, liveJobs: Number(live.n), sources, ai };
}
