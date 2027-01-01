import type { Database } from '@kjobs/db';
import { sql } from 'kysely';
import { CATEGORIES, countryByIso, jobPath } from '@kjobs/shared';
import { audit } from './auth.js';
import { MAX_AGE_DAYS, hasAgeLimit, onJobLive } from './imports/pipeline.js';
import type { AiStatus } from './ai/run.js';
import { parseJsonValue } from './worker.js';

const CATEGORY_SLUGS = new Set(CATEGORIES.map((c) => c.slug));

export type JobStatus = 'pending' | 'live' | 'rejected' | 'closed';

export interface AdminJobQuery {
  q?: string;
  status?: JobStatus | 'all';
  source?: string;
  category?: string;
  page?: number;
}

/** Every job, searchable by title or company, filtered by status, source and category. 50 a page. */
export async function adminJobs(db: Database, f: AdminJobQuery) {
  const page = Math.max(1, Math.min(200, f.page ?? 1));
  let q = db
    .selectFrom('jobs')
    .innerJoin('companies', 'companies.id', 'jobs.company_id')
    .innerJoin('sources', 'sources.id', 'jobs.source_id');
  if (f.status && f.status !== 'all') q = q.where('jobs.status', '=', f.status);
  if (f.source) q = q.where('sources.slug', '=', f.source);
  if (f.category && CATEGORY_SLUGS.has(f.category)) q = q.where('jobs.category_slug', '=', f.category);
  const term = (f.q ?? '').trim().slice(0, 100);
  if (term) {
    const like = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    q = /^\d+$/.test(term)
      ? q.where('jobs.id', '=', Number(term))
      : q.where((eb) => eb.or([eb('jobs.title', 'like', like), eb('companies.name', 'like', like)]));
  }
  const [rows, total] = await Promise.all([
    q
      .select([
        'jobs.id', 'jobs.title', 'jobs.status', 'jobs.eligibility', 'jobs.workplace', 'jobs.category_slug', 'jobs.posted_at', 'jobs.first_seen_at',
        'jobs.apply_clicks', 'jobs.scam_score', 'jobs.source_url', 'companies.name as company', 'sources.name as source', 'sources.slug as source_slug',
      ])
      .orderBy('jobs.id', 'desc')
      .limit(50)
      .offset((page - 1) * 50)
      .execute(),
    q.select(sql<number>`COUNT(*)`.as('n')).executeTakeFirst(),
  ]);
  return {
    items: rows.map((r) => ({ ...r, path: jobPath(r.title, r.company, r.id) })),
    total: Number(total?.n ?? 0),
    page,
    pages: Math.max(1, Math.ceil(Number(total?.n ?? 0) / 50)),
  };
}

/** One job with the fields staff can edit and the countries it is open to. */
export async function adminJob(db: Database, id: number) {
  const j = await db
    .selectFrom('jobs')
    .innerJoin('companies', 'companies.id', 'jobs.company_id')
    .innerJoin('sources', 'sources.id', 'jobs.source_id')
    .select(['jobs.id', 'jobs.title', 'jobs.status', 'jobs.eligibility', 'jobs.workplace', 'jobs.category_slug', 'jobs.location_text', 'jobs.posted_at', 'jobs.apply_url', 'jobs.source_url', 'jobs.scam_score', 'companies.name as company', 'sources.name as source'])
    .where('jobs.id', '=', id)
    .executeTakeFirst();
  if (!j) return null;
  const countries = await db.selectFrom('job_countries').select('country_iso2').where('job_id', '=', id).execute();
  return { ...j, countries: countries.map((c) => c.country_iso2), path: jobPath(j.title, j.company, j.id) };
}

export interface JobEdit {
  title?: string;
  category?: string;
  eligibility?: 'COUNTRIES' | 'AFRICA' | 'EMEA' | 'WORLDWIDE';
  countries?: string[];
}

/** Corrects a job's title, category or who can apply. Records what changed. */
export async function editJob(db: Database, id: number, staffId: number, e: JobEdit): Promise<boolean> {
  const before = await adminJob(db, id);
  if (!before) return false;
  const set: Record<string, unknown> = {};
  if (e.title && e.title.trim() !== before.title) set.title = e.title.trim().slice(0, 200);
  if (e.category && CATEGORY_SLUGS.has(e.category) && e.category !== before.category_slug) set.category_slug = e.category;
  if (e.eligibility && e.eligibility !== before.eligibility) set.eligibility = e.eligibility;
  const countries = e.eligibility === 'COUNTRIES' ? [...new Set((e.countries ?? []).map((c) => c.toUpperCase()).filter((c) => countryByIso(c)))] : null;
  if (e.eligibility === 'COUNTRIES' && !countries?.length) throw new Error('Pick at least one African country for "named countries".');
  if (Object.keys(set).length) await db.updateTable('jobs').set(set).where('id', '=', id).execute();
  if (countries) {
    await db.deleteFrom('job_countries').where('job_id', '=', id).execute();
    await db.insertInto('job_countries').values(countries.map((c) => ({ job_id: id, country_iso2: c }))).execute();
  } else if (e.eligibility && e.eligibility !== 'COUNTRIES') {
    await db.deleteFrom('job_countries').where('job_id', '=', id).execute();
  }
  await audit(db, staffId, 'job.edit', { type: 'job', id }, { ...set, ...(countries ? { countries } : {}) });
  return true;
}

/** Takes a live job off the site without calling it bad (filled, expired, duplicate). */
export async function closeJob(db: Database, id: number, staffId: number): Promise<boolean> {
  const r = await db.updateTable('jobs').set({ status: 'closed', closed_at: new Date() }).where('id', '=', id).where('status', 'in', ['live', 'pending']).executeTakeFirst();
  if (!Number(r.numUpdatedRows ?? 0)) return false;
  await audit(db, staffId, 'job.close', { type: 'job', id });
  return true;
}

/** Puts a closed or rejected job back on the site, if it is within its age limit and has a clear audience. */
export async function reopenJob(db: Database, id: number, staffId: number): Promise<{ ok: boolean; reason?: string }> {
  const j = await db
    .selectFrom('jobs')
    .innerJoin('sources', 'sources.id', 'jobs.source_id')
    .select(['jobs.id', 'jobs.status', 'jobs.eligibility', 'jobs.posted_at', 'sources.allow_social', 'sources.tier'])
    .where('jobs.id', '=', id)
    .executeTakeFirst();
  if (!j) return { ok: false, reason: 'Job not found.' };
  if (j.status === 'live') return { ok: true };
  const old = Date.now() - new Date(j.posted_at).getTime() > MAX_AGE_DAYS * 86_400_000;
  if (old && hasAgeLimit(j.tier)) return { ok: false, reason: 'This job is older than 30 days, so it stays closed.' };
  if (j.eligibility === 'UNCLEAR' || j.eligibility === 'NOT_AFRICA') return { ok: false, reason: 'Set who can apply first (edit the job).' };
  await db.updateTable('jobs').set({ status: 'live', closed_at: null, published_at: new Date() }).where('id', '=', id).execute();
  await audit(db, staffId, 'job.reopen', { type: 'job', id }, { from: j.status });
  await onJobLive(db, id, j);
  return { ok: true };
}

/** The last import runs with their counts and errors, newest first. */
export async function importRuns(db: Database, limit = 100) {
  const rows = await db
    .selectFrom('import_runs')
    .innerJoin('sources', 'sources.id', 'import_runs.source_id')
    .leftJoin('companies', 'companies.id', 'import_runs.company_id')
    .select([
      'import_runs.id', 'import_runs.status', 'import_runs.fetched', 'import_runs.created', 'import_runs.updated', 'import_runs.queued', 'import_runs.rejected',
      'import_runs.closed', 'import_runs.error', 'import_runs.started_at', 'import_runs.finished_at', 'sources.name as source', 'companies.name as company',
    ])
    .orderBy('import_runs.id', 'desc')
    .limit(Math.min(300, limit))
    .execute();
  return rows;
}

/** Who did what, newest first. Emails of staff are shown; nothing about job seekers. */
export async function auditLog(db: Database, opts: { before?: number; action?: string } = {}) {
  let q = db
    .selectFrom('audit_log')
    .leftJoin('users', 'users.id', 'audit_log.user_id')
    .select(['audit_log.id', 'audit_log.action', 'audit_log.target_type', 'audit_log.target_id', 'audit_log.detail', 'audit_log.created_at', 'users.email as by'])
    .orderBy('audit_log.id', 'desc')
    .limit(100);
  if (opts.before) q = q.where('audit_log.id', '<', opts.before);
  if (opts.action) q = q.where('audit_log.action', 'like', `${opts.action.replace(/[^a-z_.]/g, '')}%`);
  const rows = await q.execute();
  return rows.map((r) => {
    let detail: unknown = r.detail;
    if (typeof detail === 'string') {
      try {
        detail = JSON.parse(detail);
      } catch {
        /* keep text */
      }
    }
    // Alert and employer emails belong to the public: mask them in the log view.
    if (detail && typeof detail === 'object' && !r.action.startsWith('staff.')) {
      detail = Object.fromEntries(Object.entries(detail as Record<string, unknown>).map(([k, v]) => [k, typeof v === 'string' && v.includes('@') ? v.replace(/^(.).*@/, '$1***@') : v]));
    }
    return { ...r, detail };
  });
}

/** Alert subscribers by state, frequency and country. Counts only, no addresses. */
export async function alertStats(db: Database) {
  const totals = await sql<{ confirmed: number; pending: number; unsubscribed: number }>`
    SELECT
      SUM(confirmed_at IS NOT NULL AND unsubscribed_at IS NULL) confirmed,
      SUM(confirmed_at IS NULL AND unsubscribed_at IS NULL) pending,
      SUM(unsubscribed_at IS NOT NULL) unsubscribed
    FROM alerts`.execute(db);
  const byFreq = await db
    .selectFrom('alerts')
    .select(['frequency', sql<number>`COUNT(*)`.as('n')])
    .where('confirmed_at', 'is not', null)
    .where('unsubscribed_at', 'is', null)
    .groupBy('frequency')
    .execute();
  const byCountry = await db
    .selectFrom('alerts')
    .select(['country_iso2', sql<number>`COUNT(*)`.as('n')])
    .where('confirmed_at', 'is not', null)
    .where('unsubscribed_at', 'is', null)
    .groupBy('country_iso2')
    .orderBy(sql`COUNT(*)`, 'desc')
    .limit(12)
    .execute();
  const t = totals.rows[0];
  const off = await db.selectFrom('settings').select('value').where('key', '=', 'monthly_report_off').executeTakeFirst();
  const last = await db.selectFrom('settings').select('value').where('key', '=', 'monthly_report').executeTakeFirst();
  return {
    monthlyReport: { on: !off || String(off.value) === 'false', lastMonth: last ? String(last.value).replace(/"/g, '') : null },
    confirmed: Number(t?.confirmed ?? 0),
    pending: Number(t?.pending ?? 0),
    unsubscribed: Number(t?.unsubscribed ?? 0),
    byFrequency: byFreq.map((r) => ({ frequency: r.frequency, n: Number(r.n) })),
    byCountry: byCountry.map((r) => ({ country: countryByIso(r.country_iso2)?.name ?? r.country_iso2, n: Number(r.n) })),
  };
}

/** Jobs added per day for the last 14 days, top clicked live jobs and sources that failed in the last day. */
export async function overview(db: Database) {
  const days = await sql<{ d: string; n: number }>`
    SELECT DATE(first_seen_at) d, COUNT(*) n FROM jobs
    WHERE first_seen_at >= UTC_TIMESTAMP() - INTERVAL 14 DAY
    GROUP BY DATE(first_seen_at) ORDER BY d`.execute(db);
  const top = await db
    .selectFrom('jobs')
    .innerJoin('companies', 'companies.id', 'jobs.company_id')
    .select(['jobs.id', 'jobs.title', 'jobs.apply_clicks', 'companies.name as company'])
    .where('jobs.status', '=', 'live')
    .where('jobs.apply_clicks', '>', 0)
    .orderBy('jobs.apply_clicks', 'desc')
    .limit(8)
    .execute();
  const failing = await sql<{ name: string; failures: number; last_error: string | null }>`
    SELECT s.name, COUNT(*) failures, MAX(r.error) last_error FROM import_runs r JOIN sources s ON s.id = r.source_id
    WHERE r.status = 'failed' AND r.started_at >= UTC_TIMESTAMP() - INTERVAL 1 DAY
    GROUP BY s.name ORDER BY failures DESC`.execute(db);
  const bySource = await db
    .selectFrom('jobs')
    .innerJoin('sources', 'sources.id', 'jobs.source_id')
    .select(['sources.name', sql<number>`COUNT(*)`.as('n')])
    .where('jobs.status', '=', 'live')
    .groupBy('sources.name')
    .orderBy(sql`COUNT(*)`, 'desc')
    .execute();
  const ai = await db.selectFrom('settings').select('value').where('key', '=', 'ai_status').executeTakeFirst();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const vetRows = await db
    .selectFrom('audit_log')
    .select(['action', sql<number>`COUNT(*)`.as('n')])
    .where('action', 'in', ['job.auto_approve', 'job.auto_close'])
    .where('created_at', '>=', weekAgo)
    .groupBy('action')
    .execute();
  const vetCount = (a: string) => Number(vetRows.find((r) => r.action === a)?.n ?? 0);
  const vetOff = await db.selectFrom('settings').select('value').where('key', '=', 'auto_vet_off').executeTakeFirst();
  return {
    ai: ai ? (parseJsonValue(ai.value) as AiStatus) : null,
    autoVet: { on: parseJsonValue(vetOff?.value) !== true, publishedWeek: vetCount('job.auto_approve'), closedWeek: vetCount('job.auto_close') },
    addedByDay: days.rows.map((r) => ({ day: (r.d as unknown) instanceof Date ? (r.d as unknown as Date).toISOString().slice(0, 10) : String(r.d).slice(0, 10), n: Number(r.n) })),
    topClicked: top.map((t) => ({ ...t, path: jobPath(t.title, t.company, t.id) })),
    failing: failing.rows.map((f) => ({ ...f, failures: Number(f.failures) })),
    liveBySource: bySource.map((s) => ({ source: s.name, n: Number(s.n) })),
  };
}

/** Switches the monthly report email on or off. */
export async function setMonthlyReport(db: Database, on: boolean, staffId: number): Promise<void> {
  const value = JSON.stringify(!on);
  await db.insertInto('settings').values({ key: 'monthly_report_off', value }).onDuplicateKeyUpdate({ value }).execute();
  await audit(db, staffId, on ? 'settings.monthly_on' : 'settings.monthly_off');
}
