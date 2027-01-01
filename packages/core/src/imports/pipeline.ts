import { categorize, isAfrican, parseEligibility, slugify, type Eligibility, type Workplace } from '@kjobs/shared';
import { detectCity } from '@kjobs/shared';
import type { Company, Database, Source } from '@kjobs/db';
import { sql } from 'kysely';
import { sha256 } from '../util/crypto.js';
import { htmlToText, sanitizeJobHtml } from '../util/html.js';
import { enqueue } from '../queue.js';
import { explicitlyOutsideAfrica, marketInTitle, outsideAfricaReason } from './outside-africa.js';
import { SCAM_PUBLISH_BELOW, SCAM_REJECT_FROM, scoreScam } from './scam.js';
import type { Adapter, FetchContext, RawJob } from './types.js';

export interface EligibilityDecision {
  eligibility: Eligibility;
  countries: string[];
  workplace: Workplace;
}

/** Applies the location rules to one raw job. */
export function decideEligibility(raw: RawJob, descriptionText: string): EligibilityDecision {
  const workplace: Workplace = raw.workplace ?? 'REMOTE';
  const structured = raw.countries?.map((c) => c.toUpperCase());
  let result: { eligibility: Eligibility; countries: string[] };

  if (structured && structured.length > 0) {
    const african = [...new Set(structured.filter(isAfrican))];
    result = african.length ? { eligibility: 'COUNTRIES', countries: african } : { eligibility: 'NOT_AFRICA', countries: [] };
    if (african.length >= 50) result = { eligibility: 'AFRICA', countries: [] };
  } else {
    result = parseEligibility(raw.locationText);
    if (result.eligibility === 'UNCLEAR' && raw.worldwide) result = { eligibility: 'WORLDWIDE', countries: [] };
  }

  // A "worldwide" or unclear job whose advert ties it to a place or language outside Africa
  // (residence, work permit, "(m/w/d)", written in German, a European country in the title).
  if ((result.eligibility === 'WORLDWIDE' || result.eligibility === 'UNCLEAR') && outsideAfricaReason({ title: raw.title, locationText: raw.locationText, text: descriptionText })) {
    result = { eligibility: 'NOT_AFRICA', countries: [] };
  }
  // A source can label a job EMEA or "148 countries" while the advert itself says "UK or Ireland only".
  if ((result.eligibility === 'EMEA' || result.eligibility === 'AFRICA') && explicitlyOutsideAfrica({ title: raw.title, text: descriptionText })) {
    result = { eligibility: 'NOT_AFRICA', countries: [] };
  }
  // On-site and hybrid jobs only count when they sit in an African country.
  if (workplace !== 'REMOTE' && result.eligibility !== 'COUNTRIES') {
    result = result.eligibility === 'UNCLEAR' ? result : { eligibility: 'NOT_AFRICA', countries: [] };
  }
  return { ...result, workplace };
}

/** The note moderators see on a job whose title names a place outside Africa. */
export const marketNote = (place: string): string => `Needs a person: the title names a place outside Africa (${place}). Check where the person must live.`;

/** A person approved or reopened this job, so the rules leave it alone. */
async function personApproved(db: Database, jobId: number): Promise<boolean> {
  const approval = await db
    .selectFrom('audit_log')
    .select('id')
    .where('target_type', '=', 'job')
    .where('target_id', '=', String(jobId))
    .where('action', 'in', ['job.approve', 'job.reopen'])
    .limit(1)
    .executeTakeFirst();
  return Boolean(approval);
}

/** Marks a live job as still listed if a moderator approved or reopened it. */
async function keepApproved(db: Database, sourceId: number, externalId: string, now: Date): Promise<void> {
  const job = await db.selectFrom('jobs').select('id').where('source_id', '=', sourceId).where('external_id', '=', externalId.slice(0, 191)).where('status', '=', 'live').executeTakeFirst();
  if (!job) return;
  if (await personApproved(db, job.id)) await db.updateTable('jobs').set({ last_seen_at: now }).where('id', '=', job.id).execute();
}

export function dedupeHash(title: string, companySlug: string): string {
  const t = title.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').replace(/\b(remote|hybrid|onsite|senior|sr|junior|jr)\b/g, ' ').replace(/\s+/g, ' ').trim();
  return sha256(`${t}|${companySlug}`);
}

function monthlyUsd(raw: RawJob): number | null {
  const s = raw.salary;
  if (!s || s.currency !== 'USD') return null;
  const v = s.max ?? s.min;
  if (!v) return null;
  return s.period === 'YEAR' ? v / 12 : s.period === 'HOUR' ? v * 160 : v;
}

export interface ImportStats {
  fetched: number;
  created: number;
  updated: number;
  queued: number;
  rejected: number;
  closed: number;
}

async function findOrCreateCompany(db: Database, name: string, logo: string | null | undefined): Promise<number> {
  const slug = slugify(name, 110) || 'unknown-company';
  const existing = await db.selectFrom('companies').select(['id', 'logo_url']).where('slug', '=', slug).executeTakeFirst();
  if (existing) {
    if (!existing.logo_url && logo) await db.updateTable('companies').set({ logo_url: logo, logo_file: null, logo_checked_at: null }).where('id', '=', existing.id).execute();
    return existing.id;
  }
  const r = await db.insertInto('companies').values({ slug, name, logo_url: logo ?? null, ats_enabled: 0 }).ignore().executeTakeFirst();
  if (r.insertId) return Number(r.insertId);
  const again = await db.selectFrom('companies').select('id').where('slug', '=', slug).executeTakeFirstOrThrow();
  return again.id;
}

/**
 * Runs one source (or one company's ATS board) end to end: fetch, apply rules,
 * upsert, then close jobs that disappeared from the source.
 */
/**
 * A job expires when its source drops it, it passes its closing date, or it reaches its age limit:
 * 30 days, or six months when it sits on the employer's own careers page (tier B).
 * Owner's rule, 1 Jan 2027: careers-page jobs outlive the 30 days because that page is the proof that
 * they are open. Six months keeps out "always hiring" adverts: Canonical alone listed 244 older than that,
 * some from 2019, and they buried every other employer.
 */
export const MAX_AGE_DAYS = 30;
export const CAREERS_MAX_AGE_DAYS = 183;
export const maxAgeDays = (tier: string): number => (tier === 'B' ? CAREERS_MAX_AGE_DAYS : MAX_AGE_DAYS);
export const tooOld = (postedAt: Date | string, tier: string, now: Date = new Date()): boolean =>
  now.getTime() - new Date(postedAt).getTime() > maxAgeDays(tier) * 86_400_000;

/** Brief: when two sources carry the same job, keep the most original. Lower ranks first. */
const TIER_RANK: Record<string, number> = { A: 0, B: 1, C: 2 };

export async function runImport(
  db: Database,
  opts: { source: Source; adapter: Adapter; ctx: FetchContext; company?: Company; now?: Date },
): Promise<ImportStats> {
  const { source, adapter, ctx, company } = opts;
  // MySQL DATETIME keeps whole seconds; compare against the same precision.
  const now = new Date(Math.floor((opts.now ?? new Date()).getTime() / 1000) * 1000);
  const stats: ImportStats = { fetched: 0, created: 0, updated: 0, queued: 0, rejected: 0, closed: 0 };
  const run = await db.insertInto('import_runs').values({ source_id: source.id, company_id: company?.id ?? null }).executeTakeFirstOrThrow();
  const runId = Number(run.insertId);

  try {
    const rawJobs = await adapter.fetchJobs({ ...ctx, atsToken: company?.ats_token ?? undefined });
    stats.fetched = rawJobs.length;
    const seenExternal: string[] = [];
    const trusted = source.tier === 'A' || source.tier === 'B';

    for (const raw of rawJobs) {
      seenExternal.push(raw.externalId);
      // Past the limit for its kind of source: not imported, and a live copy closes at the end of this run.
      if (tooOld(raw.postedAt, source.tier, now)) {
        stats.rejected++;
        continue;
      }
      const html = sanitizeJobHtml(raw.descriptionHtml);
      const text = htmlToText(html);
      const decision = decideEligibility(raw, text);
      if (decision.eligibility === 'NOT_AFRICA') {
        // A live job that fails the check isn't marked as seen, so it closes at the end of this run,
        // unless a moderator approved it: a person's decision outranks this rule.
        await keepApproved(db, source.id, raw.externalId, now);
        stats.rejected++;
        continue;
      }
      const companyName = company?.name ?? raw.companyName ?? 'Unknown company';
      const companyId = company?.id ?? (await findOrCreateCompany(db, companyName, source.show_logo ? raw.companyLogo : null));
      const scam = scoreScam({
        title: raw.title,
        text,
        companyName,
        companyWebsite: company?.website ?? raw.companyWebsite ?? null,
        applyUrl: raw.applyUrl,
        salaryMonthlyUsd: monthlyUsd(raw),
        trusted,
      });
      if (scam.score >= SCAM_REJECT_FROM) {
        stats.rejected++;
        continue;
      }
      // "Account Executive - UK/Europe" labelled EMEA: the title may be the market or the place to live.
      const market = decision.eligibility === 'COUNTRIES' ? null : marketInTitle(raw.title);
      const status = decision.eligibility === 'UNCLEAR' || scam.score >= SCAM_PUBLISH_BELOW || market ? 'pending' : 'live';
      const hash = dedupeHash(raw.title, slugify(companyName, 110));

      const existing = await db
        .selectFrom('jobs')
        .select(['id', 'status', 'posted_at', 'eligibility'])
        .where('source_id', '=', source.id)
        .where('external_id', '=', raw.externalId)
        .executeTakeFirst();

      const fields = {
        title: raw.title.slice(0, 200),
        description_html: html,
        description_text: text,
        apply_url: raw.applyUrl?.slice(0, 1000) ?? null,
        source_url: raw.sourceUrl?.slice(0, 1000) ?? null,
        workplace: decision.workplace,
        eligibility: decision.eligibility,
        location_text: raw.locationText.slice(0, 300) || null,
        city: detectCity(raw.locationText)?.name ?? null,
        employment_type: raw.employmentType ?? null,
        category_slug: categorize(raw.title),
        salary_min: raw.salary?.min ?? null,
        salary_max: raw.salary?.max ?? null,
        salary_currency: raw.salary?.currency ?? null,
        salary_period: raw.salary?.period ?? null,
        scam_score: scam.score,
        valid_through: raw.validThrough ?? null,
        last_seen_at: now,
        dedupe_hash: hash,
      };

      let jobId: number;
      let becameLive = false;
      let settled = false;
      if (existing) {
        jobId = existing.id;
        // Moderators' decisions stand. A closed job that reappears opens again, unless it has
        // reached its age limit.
        const reopen = existing.status === 'closed' && !tooOld(existing.posted_at, source.tier, now);
        // Who can apply was settled at approval; an import that still can't tell must not undo it.
        settled = existing.status === 'live' && decision.eligibility === 'UNCLEAR';
        // A live job with such a title goes to a person too, unless one already approved it.
        const hold = market && existing.status === 'live' && !(await personApproved(db, existing.id));
        await db
          .updateTable('jobs')
          .set({ ...fields, ...(settled ? { eligibility: existing.eligibility } : {}), ...(reopen ? { status, closed_at: null, published_at: status === 'live' ? now : null } : {}), ...(hold ? { status: 'pending' as const } : {}), ...(market && (hold || reopen) ? { vet_note: marketNote(market) } : {}) })
          .where('id', '=', jobId)
          .execute();
        becameLive = reopen && status === 'live';
        stats.updated++;
      } else {
        const dup = await db
          .selectFrom('jobs')
          .innerJoin('sources', 'sources.id', 'jobs.source_id')
          .select(['jobs.id', 'sources.tier'])
          .where('jobs.dedupe_hash', '=', hash)
          .where('jobs.source_id', '!=', source.id)
          .where('jobs.status', 'in', ['live', 'pending'])
          .executeTakeFirst();
        if (dup) {
          // The copy already here is at least as original (employer, then careers feed, then board): skip ours.
          if ((TIER_RANK[dup.tier] ?? 9) <= (TIER_RANK[source.tier] ?? 9)) {
            stats.rejected++;
            continue;
          }
          // Ours is more original, so it replaces the board copy.
          await db.updateTable('jobs').set({ status: 'closed', closed_at: now }).where('id', '=', dup.id).execute();
        }
        const ins = await db
          .insertInto('jobs')
          .values({
            ...fields,
            source_id: source.id,
            company_id: companyId,
            external_id: raw.externalId.slice(0, 191),
            posted_at: raw.postedAt > now ? now : raw.postedAt,
            status,
            published_at: status === 'live' ? now : null,
            vet_note: market ? marketNote(market) : null,
            first_seen_at: now,
          })
          .executeTakeFirstOrThrow();
        jobId = Number(ins.insertId);
        becameLive = status === 'live';
        stats.created++;
        if (status === 'pending') stats.queued++;
      }

      if (!settled) {
        await db.deleteFrom('job_countries').where('job_id', '=', jobId).execute();
        if (decision.countries.length) {
          await db.insertInto('job_countries').values(decision.countries.map((c) => ({ job_id: jobId, country_iso2: c }))).execute();
        }
      }
      await db.deleteFrom('job_scam_reasons').where('job_id', '=', jobId).execute();
      if (scam.reasons.length) {
        await db.insertInto('job_scam_reasons').values(scam.reasons.map((r) => ({ job_id: jobId, code: r.code, detail: r.detail }))).execute();
      }
      if (becameLive) await onJobLive(db, jobId, source);
    }

    // Jobs this source no longer lists have closed.
    let close = db
      .updateTable('jobs')
      .set({ status: 'closed', closed_at: now })
      .where('source_id', '=', source.id)
      .where('status', 'in', ['live', 'pending'])
      .where('last_seen_at', '<', now);
    if (company) close = close.where('company_id', '=', company.id);
    // Guard against a source that answers with an empty list by mistake.
    if (rawJobs.length > 0) {
      const res = await close.executeTakeFirst();
      stats.closed = Number(res.numUpdatedRows ?? 0);
    }

    await db.updateTable('import_runs').set({ ...stats, status: 'ok', finished_at: new Date() }).where('id', '=', runId).execute();
    return stats;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await db.updateTable('import_runs').set({ ...stats, status: 'failed', error: message.slice(0, 2000), finished_at: new Date() }).where('id', '=', runId).execute();
    throw e;
  }
}

/** A job just went live: queue social posts and instant alerts. An advert over 30 days old joins quietly, because it isn't news. */
export async function onJobLive(db: Database, jobId: number, source: Pick<Source, 'allow_social'>): Promise<void> {
  const job = await db.selectFrom('jobs').select('posted_at').where('id', '=', jobId).executeTakeFirst();
  if (!job || Date.now() - new Date(job.posted_at).getTime() > MAX_AGE_DAYS * 86_400_000) return;
  if (source.allow_social) await enqueue(db, 'social.post', { jobId });
  await enqueue(db, 'alerts.instant', { jobId });
}

/** Closes jobs past their closing date, stale jobs, and jobs past their age limit (`maxAgeDays`). Every worker run does this. */
export async function closeExpired(db: Database, now = new Date()): Promise<number> {
  const r = await db
    .updateTable('jobs')
    .set({ status: 'closed', closed_at: now })
    .where('status', 'in', ['live', 'pending'])
    .where('valid_through', 'is not', null)
    .where('valid_through', '<', now)
    .executeTakeFirst();
  // A board job its source has not listed for 3 days is stale (the source stopped running or dropped it).
  const r2 = await db
    .updateTable('jobs')
    .set({ status: 'closed', closed_at: now })
    .where('status', 'in', ['live', 'pending'])
    .where(sql<boolean>`last_seen_at < ${new Date(now.getTime() - 3 * 86_400_000)}`)
    .where('source_id', '!=', db.selectFrom('sources').select('id').where('slug', '=', 'korrect-jobs'))
    .executeTakeFirst();
  const r3 = await db
    .updateTable('jobs')
    .set({ status: 'closed', closed_at: now })
    .where('status', 'in', ['live', 'pending'])
    .where('posted_at', '<', new Date(now.getTime() - MAX_AGE_DAYS * 86_400_000))
    .where((eb) =>
      eb.or([
        eb('source_id', 'not in', db.selectFrom('sources').select('id').where('tier', '=', 'B')),
        eb('posted_at', '<', new Date(now.getTime() - CAREERS_MAX_AGE_DAYS * 86_400_000)),
      ]),
    )
    .executeTakeFirst();
  return Number(r.numUpdatedRows ?? 0) + Number(r2.numUpdatedRows ?? 0) + Number(r3.numUpdatedRows ?? 0);
}
