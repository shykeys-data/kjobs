import type { Database } from '@kjobs/db';
import { sql } from 'kysely';
import { audit } from './auth.js';
import { onJobLive } from './imports/pipeline.js';
import { enqueue } from './queue.js';

export async function moderationQueue(db: Database, limit = 50) {
  const jobs = await db
    .selectFrom('jobs')
    .innerJoin('companies', 'companies.id', 'jobs.company_id')
    .innerJoin('sources', 'sources.id', 'jobs.source_id')
    .select(['jobs.id', 'jobs.title', 'jobs.location_text', 'jobs.eligibility', 'jobs.scam_score', 'jobs.created_at', 'jobs.apply_url', 'jobs.source_url', 'companies.name as company', 'companies.verified_at', 'sources.name as source'])
    .where('jobs.status', '=', 'pending')
    .orderBy('jobs.scam_score', 'desc')
    .orderBy('jobs.created_at', 'asc')
    .limit(limit)
    .execute();
  const ids = jobs.map((j) => j.id);
  const reasons = ids.length ? await db.selectFrom('job_scam_reasons').select(['job_id', 'detail']).where('job_id', 'in', ids).execute() : [];
  const reports = ids.length
    ? await db.selectFrom('reports').select(['job_id', sql<number>`COUNT(*)`.as('n')]).where('job_id', 'in', ids).where('status', '=', 'open').groupBy('job_id').execute()
    : [];
  return jobs.map((j) => ({
    ...j,
    reasons: [
      ...(j.eligibility === 'UNCLEAR' ? ['Who can apply is unclear: no usable location'] : []),
      ...reasons.filter((r) => r.job_id === j.id).map((r) => r.detail ?? ''),
    ].filter(Boolean),
    openReports: Number(reports.find((r) => r.job_id === j.id)?.n ?? 0),
  }));
}

export async function approveJob(db: Database, jobId: number, staffId: number, eligibility?: 'COUNTRIES' | 'AFRICA' | 'EMEA' | 'WORLDWIDE', countries?: string[]): Promise<boolean> {
  const job = await db.selectFrom('jobs').innerJoin('sources', 'sources.id', 'jobs.source_id').select(['jobs.id', 'jobs.status', 'jobs.eligibility', 'sources.allow_social']).where('jobs.id', '=', jobId).executeTakeFirst();
  if (!job || job.status === 'live') return false;
  const finalElig = eligibility ?? job.eligibility;
  if (finalElig === 'UNCLEAR' || finalElig === 'NOT_AFRICA') return false;
  await db.updateTable('jobs').set({ status: 'live', eligibility: finalElig, published_at: new Date(), closed_at: null }).where('id', '=', jobId).execute();
  if (countries) {
    await db.deleteFrom('job_countries').where('job_id', '=', jobId).execute();
    if (countries.length) await db.insertInto('job_countries').values(countries.map((c) => ({ job_id: jobId, country_iso2: c }))).execute();
  }
  await db.updateTable('reports').set({ status: 'dismissed', handled_by: staffId, handled_at: new Date() }).where('job_id', '=', jobId).where('status', '=', 'open').execute();
  await audit(db, staffId, 'job.approve', { type: 'job', id: jobId }, { eligibility: finalElig });
  await onJobLive(db, jobId, job);
  return true;
}

export async function rejectJob(db: Database, jobId: number, staffId: number, reason: string): Promise<boolean> {
  const r = await db.updateTable('jobs').set({ status: 'rejected', closed_at: new Date() }).where('id', '=', jobId).where('status', 'in', ['pending', 'live']).executeTakeFirst();
  if (!Number(r.numUpdatedRows ?? 0)) return false;
  await db.updateTable('reports').set({ status: 'actioned', handled_by: staffId, handled_at: new Date() }).where('job_id', '=', jobId).where('status', '=', 'open').execute();
  await audit(db, staffId, 'job.reject', { type: 'job', id: jobId }, { reason: reason.slice(0, 300) });
  return true;
}

export async function verifyCompany(db: Database, companyId: number, staffId: number): Promise<void> {
  await db.updateTable('companies').set({ verified_at: new Date() }).where('id', '=', companyId).execute();
  await audit(db, staffId, 'company.verify', { type: 'company', id: companyId });
}

export async function sourcesOverview(db: Database) {
  const sources = await db.selectFrom('sources').selectAll().orderBy('tier').orderBy('name').execute();
  const runs = await sql<{ source_id: number; status: string; fetched: number; created: number; rejected: number; error: string | null; started_at: Date }>`
    SELECT r.source_id, r.status, r.fetched, r.created, r.rejected, r.error, r.started_at FROM import_runs r
    JOIN (SELECT source_id, MAX(id) id FROM import_runs GROUP BY source_id) last ON last.id = r.id`.execute(db);
  const live = await db.selectFrom('jobs').select(['source_id', sql<number>`COUNT(*)`.as('n')]).where('status', '=', 'live').groupBy('source_id').execute();
  return sources.map((s) => ({ ...s, lastRun: runs.rows.find((r) => r.source_id === s.id) ?? null, liveJobs: Number(live.find((l) => l.source_id === s.id)?.n ?? 0) }));
}

export async function setSourceEnabled(db: Database, sourceId: number, enabled: boolean, staffId: number): Promise<void> {
  await db.updateTable('sources').set({ enabled: enabled ? 1 : 0 }).where('id', '=', sourceId).execute();
  await audit(db, staffId, enabled ? 'source.enable' : 'source.disable', { type: 'source', id: sourceId });
}

export async function runSourceNow(db: Database, sourceId: number, staffId: number): Promise<void> {
  await enqueue(db, 'import.source', { sourceId });
  await audit(db, staffId, 'source.run_now', { type: 'source', id: sourceId });
}

export async function openReports(db: Database, limit = 50) {
  return db
    .selectFrom('reports')
    .innerJoin('jobs', 'jobs.id', 'reports.job_id')
    .select(['reports.id', 'reports.reason', 'reports.detail', 'reports.created_at', 'jobs.id as job_id', 'jobs.title', 'jobs.status as job_status'])
    .where('reports.status', '=', 'open')
    .orderBy('reports.created_at', 'desc')
    .limit(limit)
    .execute();
}

export async function dashboardStats(db: Database) {
  const since = new Date(Date.now() - 86_400_000);
  const r = await sql<{ live: number; pending: number; new_today: number; clicks: number; reports: number; alerts: number }>`
    SELECT
      (SELECT COUNT(*) FROM jobs WHERE status = 'live') live,
      (SELECT COUNT(*) FROM jobs WHERE status = 'pending') pending,
      (SELECT COUNT(*) FROM jobs WHERE published_at >= ${since}) new_today,
      (SELECT COALESCE(SUM(apply_clicks), 0) FROM jobs WHERE status = 'live') clicks,
      (SELECT COUNT(*) FROM reports WHERE status = 'open') reports,
      (SELECT COUNT(*) FROM alerts WHERE confirmed_at IS NOT NULL AND unsubscribed_at IS NULL) alerts`.execute(db);
  const row = r.rows[0]!;
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Number(v)])) as typeof row;
}
