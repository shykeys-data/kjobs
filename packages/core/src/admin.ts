import type { Database } from '@kjobs/db';
import { sql } from 'kysely';
import { slugify } from '@kjobs/shared';
import { audit, consumeLoginToken, createLoginToken, setStaffAccount } from './auth.js';
import { emailLayout, type Mailer } from './email.js';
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

// ---- Staff invites (the owner drops an email address on the server; brief: admin behind password + authenticator) ----

/** Emails a one-time link that lets this address set a staff password and authenticator. Valid 24 hours. */
export async function inviteStaff(db: Database, mailer: Mailer, publicUrl: string, adminPath: string, email: string): Promise<void> {
  const clean = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw new Error('That is not an email address.');
  const token = await createLoginToken(db, clean, 'staff_invite');
  const link = `${publicUrl}/${adminPath}#setup=${token}`;
  await mailer.send({
    to: clean,
    subject: 'Set up your Korrect Jobs admin account',
    text: `Open this link to choose your admin password and add Korrect Jobs to your authenticator app:\n${link}\n\nThe link works once, for 24 hours. Keep this address private: it is your admin sign-in page.`,
    html: emailLayout(
      'Set up your admin account',
      `<p style="line-height:1.6">Choose your admin password and add Korrect Jobs to your authenticator app.</p><p><a href="${link}" style="display:inline-block;background:#066BB8;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">Set up my account</a></p><p style="color:#475569">The link works once, for 24 hours. Keep it private: the page it opens is your admin sign-in page.</p>`,
    ),
  });
  await audit(db, null, 'staff.invite', undefined, { email: clean });
}

/** Uses an invite: sets the password, turns on the authenticator and returns its secret to show once. */
export async function completeStaffSetup(db: Database, secret: string, token: string, password: string): Promise<{ email: string; totpSecret: string } | null> {
  const t = await consumeLoginToken(db, token, 'staff_invite');
  if (!t) return null;
  const { totpSecret } = await setStaffAccount(db, secret, t.email, password, 'admin');
  const u = await db.selectFrom('users').select('id').where('email', '=', t.email).executeTakeFirst();
  await audit(db, u?.id ?? null, 'staff.setup', undefined, { email: t.email });
  return { email: t.email, totpSecret };
}

// ---- Company careers feeds ----

export async function atsCompanies(db: Database) {
  const rows = await db
    .selectFrom('companies')
    .leftJoin('jobs', (j) => j.onRef('jobs.company_id', '=', 'companies.id').on('jobs.status', '=', 'live'))
    .select(['companies.id', 'companies.name', 'companies.slug', 'companies.website', 'companies.ats_type', 'companies.ats_token', 'companies.ats_enabled', 'companies.verified_at', sql<number>`COUNT(jobs.id)`.as('live')])
    .where('companies.ats_type', '!=', 'none')
    .groupBy(['companies.id', 'companies.name', 'companies.slug', 'companies.website', 'companies.ats_type', 'companies.ats_token', 'companies.ats_enabled', 'companies.verified_at'])
    .orderBy('companies.name')
    .execute();
  return rows.map((r) => ({ ...r, ats_enabled: Boolean(r.ats_enabled), verified: Boolean(r.verified_at), live: Number(r.live) }));
}

export async function setCompanyFeed(db: Database, companyId: number, enabled: boolean, staffId: number): Promise<void> {
  await db.updateTable('companies').set({ ats_enabled: enabled ? 1 : 0 }).where('id', '=', companyId).execute();
  await audit(db, staffId, enabled ? 'company.feed_on' : 'company.feed_off', { type: 'company', id: companyId });
}

/** Adds a company's careers feed (or gives an existing company one). Starts switched off until checked. */
export async function addAtsCompany(
  db: Database,
  staffId: number,
  input: { name: string; website: string; atsType: 'greenhouse' | 'lever' | 'ashby' | 'workable'; atsToken: string },
): Promise<number> {
  const slug = slugify(input.name, 110) || 'company';
  const existing = await db.selectFrom('companies').select('id').where('slug', '=', slug).executeTakeFirst();
  let id: number;
  if (existing) {
    id = existing.id;
    await db.updateTable('companies').set({ ats_type: input.atsType, ats_token: input.atsToken, website: input.website || null }).where('id', '=', id).execute();
  } else {
    const r = await db
      .insertInto('companies')
      .values({ slug, name: input.name, website: input.website || null, ats_type: input.atsType, ats_token: input.atsToken, ats_enabled: 0 })
      .executeTakeFirstOrThrow();
    id = Number(r.insertId);
  }
  await audit(db, staffId, 'company.feed_add', { type: 'company', id }, { ats: input.atsType, token: input.atsToken });
  return id;
}

/** Queues an import of one company's careers feed now. */
export async function runCompanyNow(db: Database, companyId: number, staffId: number): Promise<boolean> {
  const c = await db.selectFrom('companies').select(['ats_type']).where('id', '=', companyId).executeTakeFirst();
  if (!c || c.ats_type === 'none') return false;
  const src = await db.selectFrom('sources').select('id').where('slug', '=', c.ats_type).executeTakeFirst();
  if (!src) return false;
  await enqueue(db, 'import.ats', { sourceId: src.id, companyId });
  await audit(db, staffId, 'company.run_now', { type: 'company', id: companyId });
  return true;
}

export async function dismissReport(db: Database, reportId: number, staffId: number): Promise<void> {
  await db.updateTable('reports').set({ status: 'dismissed', handled_by: staffId, handled_at: new Date() }).where('id', '=', reportId).execute();
  await audit(db, staffId, 'report.dismiss', { type: 'report', id: reportId });
}
