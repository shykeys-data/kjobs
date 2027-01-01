import { detectCity } from '@kjobs/shared';
import type { Database } from '@kjobs/db';
import { sql } from 'kysely';
import { sendDigests, sendInstantAlerts, sendMonthlyReport } from './alerts.js';
import type { Config } from './config.js';
import type { Mailer } from './email.js';
import { getJob } from './jobs.js';
import { ADAPTERS, ATS_SLUGS } from './imports/adapters/index.js';
import { closeExpired, runImport } from './imports/pipeline.js';
import { claimTasks, completeTask, enqueue, failTask, pruneTasks, releaseStuckTasks, type ClaimedTask } from './queue.js';
import { postJobToSocial } from './social.js';
import { pingIndexNow } from './indexnow.js';
import { cacheLogos } from './logos.js';
import type { Embedder } from './ai/embedder.js';
import { runAi } from './ai/run.js';
import { recheckLiveJobs, vetPendingJobs } from './vetting.js';

export interface WorkerDeps {
  db: Database;
  config: Config;
  mailer: Mailer;
  fetch?: typeof fetch;
  log?: (msg: string) => void;
  now?: Date;
  /** Overrides the local model (tests). null switches embeddings off. */
  embedder?: Embedder | null;
}

const LOCK_NAME = 'kjobs_worker';
/** Cron starts the worker every 5 minutes; one run stops taking new work after 4. */
const RUN_BUDGET_MS = 4 * 60_000;

/**
 * JSON columns come back either already decoded (MySQL 8 with mysql2: '2026-12-12')
 * or as JSON text (MariaDB: '"2026-12-12"'). Decode only when it is still text that parses.
 */
export function parseJsonValue(v: unknown): unknown {
  if (typeof v !== 'string') return v;
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
}

export async function getSetting<T>(db: Database, key: string): Promise<T | null> {
  const r = await db.selectFrom('settings').select('value').where('key', '=', key).executeTakeFirst();
  if (!r) return null;
  return parseJsonValue(r.value) as T;
}

export async function setSetting(db: Database, key: string, value: unknown): Promise<void> {
  const v = JSON.stringify(value);
  await db.insertInto('settings').values({ key, value: v }).onDuplicateKeyUpdate({ value: v }).execute();
}

/** Puts an import task on the queue for every source and ATS company that is due. */
export async function scheduleImports(db: Database, now = new Date()): Promise<number> {
  let queued = 0;
  const sources = await db.selectFrom('sources').selectAll().where('enabled', '=', 1).where('schedule_minutes', '>', 0).execute();
  for (const s of sources) {
    const due = !s.last_run_at || now.getTime() - new Date(s.last_run_at).getTime() >= s.schedule_minutes * 60_000;
    if (!due) continue;
    await db.updateTable('sources').set({ last_run_at: now }).where('id', '=', s.id).execute();
    if ((ATS_SLUGS as readonly string[]).includes(s.slug)) {
      const companies = await db.selectFrom('companies').select('id').where('ats_type', '=', s.slug as never).where('ats_enabled', '=', 1).execute();
      for (const c of companies) {
        await enqueue(db, 'import.ats', { sourceId: s.id, companyId: c.id });
        queued++;
      }
    } else if (ADAPTERS[s.slug]) {
      await enqueue(db, 'import.source', { sourceId: s.id });
      queued++;
    }
  }
  return queued;
}

async function runTask(deps: WorkerDeps, task: ClaimedTask): Promise<void> {
  const { db, config, mailer } = deps;
  const log = deps.log ?? console.log;
  const ctx = { userAgent: config.IMPORT_USER_AGENT, fetch: deps.fetch ?? fetch, log };
  switch (task.type) {
    case 'import.source': {
      const source = await db.selectFrom('sources').selectAll().where('id', '=', Number(task.payload.sourceId)).executeTakeFirstOrThrow();
      const adapter = ADAPTERS[source.slug];
      if (!adapter) throw new Error(`No importer for ${source.slug}`);
      if ((ATS_SLUGS as readonly string[]).includes(source.slug)) {
        const companies = await db.selectFrom('companies').select('id').where('ats_type', '=', source.slug as never).where('ats_enabled', '=', 1).execute();
        for (const c of companies) await enqueue(db, 'import.ats', { sourceId: source.id, companyId: c.id });
        return;
      }
      const stats = await runImport(db, { source, adapter, ctx });
      log(`import ${source.slug}: ${JSON.stringify(stats)}`);
      return;
    }
    case 'import.ats': {
      const source = await db.selectFrom('sources').selectAll().where('id', '=', Number(task.payload.sourceId)).executeTakeFirstOrThrow();
      const company = await db.selectFrom('companies').selectAll().where('id', '=', Number(task.payload.companyId)).executeTakeFirstOrThrow();
      const stats = await runImport(db, { source, adapter: ADAPTERS[source.slug]!, ctx, company });
      log(`import ${source.slug}/${company.ats_token}: ${JSON.stringify(stats)}`);
      return;
    }
    case 'social.post': {
      const job = await getJob(db, Number(task.payload.jobId), 'NG');
      if (!job || job.status !== 'live') return;
      const r = await postJobToSocial(db, config, job, deps.fetch);
      log(`social job ${job.id}: ${JSON.stringify(r)}`);
      return;
    }
    case 'alerts.instant': {
      const job = await getJob(db, Number(task.payload.jobId), 'NG');
      if (!job || job.status !== 'live') return;
      const n = await sendInstantAlerts(db, mailer, config.PUBLIC_URL, job);
      if (n) log(`instant alerts for job ${job.id}: ${n}`);
      return;
    }
    default:
      throw new Error(`Unknown task type ${task.type}`);
  }
}

/** Daily work at 06:00 UTC (07:00 in Lagos): digests, pruning. */
async function runDaily(deps: WorkerDeps, now: Date): Promise<void> {
  const today = now.toISOString().slice(0, 10);
  if (now.getUTCHours() < 6 || (await getSetting<string>(deps.db, 'daily_run')) === today) return;
  await setSetting(deps.db, 'daily_run', today);
  const log = deps.log ?? console.log;
  await tagCities(deps.db);
  const sent = await sendDigests(deps.db, deps.mailer, deps.config.PUBLIC_URL, now);
  const monthly = deps.config.isProduction ? await sendMonthlyReport(deps.db, deps.mailer, deps.config.PUBLIC_URL, now) : 0;
  if (monthly) log(`monthly report: sent ${monthly}`);
  await pruneTasks(deps.db, now);
  await deps.db.deleteFrom('sessions').where('expires_at', '<', now).execute();
  await deps.db.deleteFrom('login_tokens').where('expires_at', '<', new Date(now.getTime() - 86_400_000)).execute();
  log(`daily: sent ${sent} digests`);
}

/**
 * One worker run. MySQL's GET_LOCK keeps runs from overlapping when cron starts
 * a new one before the last has finished.
 */
export async function runWorker(deps: WorkerDeps): Promise<{ ran: number; skipped?: string }> {
  const { db } = deps;
  const log = deps.log ?? console.log;
  const started = Date.now();
  const workerId = `w-${process.pid}-${started}`;
  return db.connection().execute(async (conn) => {
    const lock = await sql<{ got: number | null }>`SELECT GET_LOCK(${LOCK_NAME}, 0) AS got`.execute(conn);
    if (lock.rows[0]?.got !== 1) return { ran: 0, skipped: 'another run holds the lock' };
    try {
      const now = deps.now ?? new Date();
      await releaseStuckTasks(db, now);
      const scheduled = await scheduleImports(db, now);
      if (scheduled) log(`scheduled ${scheduled} imports`);
      let ran = 0;
      while (Date.now() - started < RUN_BUDGET_MS) {
        const tasks = await claimTasks(db, workerId, 5);
        if (!tasks.length) break;
        for (const t of tasks) {
          try {
            await runTask(deps, t);
            await completeTask(db, t.id);
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            log(`task ${t.id} ${t.type} failed (attempt ${t.attempts}): ${msg}`);
            await failTask(db, t, msg);
          }
          ran++;
        }
      }
      const expired = await closeExpired(db, now);
      if (expired) log(`closed ${expired} expired jobs`);
      await recheckLiveJobs(db, { now, log });
      await runDaily(deps, now);
      const logos = await cacheLogos(db, deps.config, deps.fetch ?? fetch, now).catch(() => ({ saved: 0, failed: 0 }));
      if (logos.saved || logos.failed) log(`logos: saved ${logos.saved}, failed ${logos.failed}`);
      const pinged = await pingIndexNow(db, deps.config, deps.fetch ?? fetch, now).catch((e) => ({ sent: 0, skipped: e instanceof Error ? e.message : String(e) }));
      if (pinged.sent) log(`indexnow: sent ${pinged.sent} urls`);
      // Second look at the moderation queue: publish what passes, close what's dead, note why the rest wait.
      await vetPendingJobs(db, { fetch: deps.fetch ?? fetch, userAgent: deps.config.IMPORT_USER_AGENT, now, log }).catch((e) =>
        log(`vetting: ${e instanceof Error ? e.message : String(e)}`),
      );
      const ai = await runAi(db, deps.embedder === undefined ? (deps.config.aiEmbeddings ? 'lsa' : null) : deps.embedder, {
        now,
        log,
        budgetMs: Math.max(20_000, RUN_BUDGET_MS + 60_000 - (Date.now() - started)),
      }).catch((e) => log(`ai: ${e instanceof Error ? e.message : String(e)}`));
      void ai;
      await setSetting(db, 'worker_heartbeat', new Date().toISOString());
      return { ran };
    } finally {
      await sql`SELECT RELEASE_LOCK(${LOCK_NAME})`.execute(conn);
    }
  });
}

/** Tags the city on live jobs imported before cities were detected. Runs daily; cheap once done. */
export async function tagCities(db: Database): Promise<number> {
  const rows = await db
    .selectFrom('jobs')
    .select(['id', 'location_text'])
    .where('status', '=', 'live')
    .where('city', 'is', null)
    .where('location_text', 'is not', null)
    .limit(5000)
    .execute();
  let n = 0;
  for (const r of rows) {
    const c = detectCity(r.location_text);
    if (!c) continue;
    await db.updateTable('jobs').set({ city: c.name }).where('id', '=', r.id).execute();
    n++;
  }
  return n;
}
