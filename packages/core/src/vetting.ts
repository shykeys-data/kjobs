import { sql, type Database } from '@kjobs/db';
import { parseEligibility, type Eligibility } from '@kjobs/shared';
import { audit } from './auth.js';
import { onJobLive, personApproved, tooOld } from './imports/pipeline.js';
import { SCAM_PUBLISH_BELOW, scoreScam } from './imports/scam.js';
import { LOCATION_RULES_VERSION, STRONG_AFRICA_RE, STRONG_WORLDWIDE_RE, notOpenToAfrica } from './imports/outside-africa.js';
import { getSetting, setSetting } from './worker.js';

/**
 * Automatic second check of jobs waiting in the moderation queue.
 *
 * The import pipeline holds a job when its location is unclear or its scam score is 30 to 69.
 * This check takes a second, slower look at each waiting job: is the apply link still alive, does
 * the advert itself say who can apply, does it pass today's rules? A job that passes every check
 * goes live; a dead or expired job is closed; anything with a serious warning sign stays with a
 * person. Every decision is written to the audit log as `job.auto_*`, never as a moderator's.
 */

/** Signs that always need a person, whatever else the job looks like. */
export const HARD_SIGNALS = ['fee_requested', 'crypto_or_investment', 'chat_app_contact', 'mlm_language', 'link_shortener', 'pay_too_good', 'personal_email'] as const;

/** Signs a company's own careers feed can carry without being a scam (a short ad, a capitalised title). */
export const SOFT_SIGNALS = ['thin_description', 'all_caps_title', 'no_company_website', 'pressure_language'] as const;

/** Company-feed jobs with only soft signs may publish below this score. */
export const TRUSTED_PUBLISH_BELOW = 50;

/** The fraud model (when trained) holds anything it rates this likely to be a scam. */
export const MODEL_HOLD_FROM = 0.5;

export interface VetJob {
  id: number;
  title: string;
  descriptionText: string;
  locationText: string | null;
  eligibility: Eligibility;
  workplace: string;
  applyUrl: string | null;
  applyEmail: string | null;
  postedAt: Date;
  validThrough: Date | null;
  companyName: string;
  companyWebsite: string | null;
  companyVerified: boolean;
  tier: string;
  allowSocial: boolean;
  mlScamProb: number | null;
  salaryMonthlyUsd: number | null;
}

export type LinkState = 'ok' | 'gone' | 'unknown';

export type VetDecision =
  | { action: 'publish'; eligibility: Exclude<Eligibility, 'UNCLEAR' | 'NOT_AFRICA'>; countries: string[] | null; note: string }
  | { action: 'close'; reason: 'Job has closed' | 'Not open to Africa'; note: string }
  | { action: 'hold'; note: string };

/** A second read of who can apply, using the advert itself but only clear, strong phrases. */
export function secondLookEligibility(job: Pick<VetJob, 'eligibility' | 'locationText' | 'title' | 'descriptionText' | 'workplace'>): { eligibility: Eligibility; countries: string[] | null; why?: string } {
  const why = notOpenToAfrica({ title: job.title, locationText: job.locationText, text: job.descriptionText }, job.eligibility);
  if (why) return { eligibility: 'NOT_AFRICA', countries: null, why };
  if (job.eligibility !== 'UNCLEAR') return { eligibility: job.eligibility, countries: null };
  const head = job.descriptionText.slice(0, 2500);
  // Country names in the title or location ("Backend Engineer (Nigeria)") are reliable.
  const named = parseEligibility(job.locationText, job.title);
  if (named.eligibility !== 'UNCLEAR' && named.eligibility !== 'WORLDWIDE') {
    if (job.workplace !== 'REMOTE' && named.eligibility !== 'COUNTRIES') return { eligibility: 'UNCLEAR', countries: null };
    return { eligibility: named.eligibility, countries: named.countries.length ? named.countries : null };
  }
  if (job.workplace !== 'REMOTE') return { eligibility: 'UNCLEAR', countries: null };
  if (STRONG_AFRICA_RE.test(head)) return { eligibility: 'AFRICA', countries: null };
  if (STRONG_WORLDWIDE_RE.test(head)) return { eligibility: 'WORLDWIDE', countries: null };
  return { eligibility: 'UNCLEAR', countries: null };
}

/** Pure decision for one waiting job, given the link check. Tested on its own. */
export function decide(job: VetJob, link: LinkState, now: Date): VetDecision {
  if ((job.validThrough && job.validThrough < now) || tooOld(job.postedAt, job.tier, now)) return { action: 'close', reason: 'Job has closed', note: 'Closed automatically: past its closing date.' };
  if (link === 'gone') return { action: 'close', reason: 'Job has closed', note: 'Closed automatically: the apply page no longer exists.' };

  const elig = secondLookEligibility(job);
  if (elig.eligibility === 'NOT_AFRICA') return { action: 'close', reason: 'Not open to Africa', note: `Closed automatically: ${elig.why ?? 'the advert limits it to applicants outside Africa'}.` };

  const trusted = job.tier === 'B';
  const scam = scoreScam({
    title: job.title,
    text: job.descriptionText,
    companyName: job.companyName,
    companyWebsite: job.companyWebsite,
    applyUrl: job.applyUrl,
    applyEmail: job.applyEmail,
    salaryMonthlyUsd: job.salaryMonthlyUsd,
    trusted,
  });
  const codes = scam.reasons.map((r) => r.code);
  const hard = codes.filter((c) => (HARD_SIGNALS as readonly string[]).includes(c));
  if (hard.length) return { action: 'hold', note: `Needs a person: ${hard.map(label).join(', ')}.` };
  if (elig.eligibility === 'UNCLEAR') return { action: 'hold', note: 'Needs a person: the advert does not say who can apply.' };
  if (link === 'unknown') return { action: 'hold', note: 'Waiting: the apply page did not answer; will check again.' };
  if (job.mlScamProb !== null && job.mlScamProb >= MODEL_HOLD_FROM) return { action: 'hold', note: `Needs a person: the fraud model rates it ${Math.round(job.mlScamProb * 100)}% likely to be a scam.` };
  if (job.tier === 'A' && !job.companyVerified) return { action: 'hold', note: 'Needs a person: employer post from a company not yet verified.' };

  const soft = codes.every((c) => (SOFT_SIGNALS as readonly string[]).includes(c));
  const passes = scam.score < SCAM_PUBLISH_BELOW || (trusted && soft && scam.score < TRUSTED_PUBLISH_BELOW);
  if (!passes) return { action: 'hold', note: `Needs a person: scam score ${scam.score} (${codes.map(label).join(', ') || 'no signals'}).` };
  const why = [elig.eligibility !== job.eligibility ? `advert says ${elig.eligibility.toLowerCase()}` : null, `scam score ${scam.score}`, 'apply page live'].filter(Boolean).join(', ');
  return { action: 'publish', eligibility: elig.eligibility as Exclude<Eligibility, 'UNCLEAR' | 'NOT_AFRICA'>, countries: elig.countries, note: `Published automatically: ${why}.` };
}

/** Same rule as the importer: USD pay only, as a monthly figure. */
function monthlyUsd(currency: string | null, min: number | null, max: number | null, period: string | null): number | null {
  if (currency !== 'USD') return null;
  const v = max ?? min;
  if (!v) return null;
  return period === 'YEAR' ? v / 12 : period === 'HOUR' ? v * 160 : v;
}

function label(code: string): string {
  return code.replace(/_/g, ' ');
}

/**
 * Is the apply page still there? 404 and 410 mean gone; so does a job board sending visitors to
 * its "job not found" page. Server errors and timeouts are "unknown": try again next time.
 */
export async function checkApplyLink(url: string | null, opts: { fetch: typeof fetch; userAgent: string; timeoutMs?: number }): Promise<LinkState> {
  if (!url) return 'ok'; // Email-only applications: nothing to check.
  if (!/^https?:\/\//i.test(url)) return 'unknown';
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), opts.timeoutMs ?? 8000);
  try {
    const res = await opts.fetch(url, { method: 'GET', redirect: 'follow', headers: { 'User-Agent': opts.userAgent, Accept: 'text/html' }, signal: ac.signal });
    await res.body?.cancel().catch(() => {});
    if (res.status === 404 || res.status === 410) return 'gone';
    if (/[?&]error=true\b|\/jobs\/?\?gh_jid=?$|job[-_]?not[-_]?found|position[-_]?filled/i.test(res.url ?? '')) return 'gone';
    if (res.status >= 200 && res.status < 400) return 'ok';
    // 401/403/429: the site blocks robots; that says nothing about the job.
    return res.status >= 500 || res.status === 429 || res.status === 403 || res.status === 401 ? 'unknown' : 'gone';
  } catch {
    return 'unknown';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Rechecks every live job once after the location rules change, and closes those not open to Africa.
 * Without this a job that fails a new rule would stay up until its source's next import.
 */
export async function recheckLiveJobs(db: Database, opts: { now?: Date; log?: (m: string) => void } = {}): Promise<number> {
  if ((await getSetting<number>(db, 'location_rules')) === LOCATION_RULES_VERSION) return 0;
  const now = opts.now ?? new Date();
  const rows = await db
    .selectFrom('jobs')
    .innerJoin('sources', 'sources.id', 'jobs.source_id')
    .select(['jobs.id', 'jobs.title', 'jobs.location_text', 'jobs.description_text', 'jobs.eligibility', 'sources.slug as source'])
    .where('jobs.status', '=', 'live')
    .where('jobs.eligibility', '!=', 'COUNTRIES')
    .execute();
  let closed = 0;
  for (const r of rows) {
    const id = Number(r.id);
    const why = notOpenToAfrica({ title: r.title, locationText: r.location_text, text: r.description_text ?? '', source: r.source }, r.eligibility as Eligibility);
    if (!why || (await personApproved(db, id))) continue;
    const note = `Closed automatically: ${why}.`;
    await db.updateTable('jobs').set({ status: 'closed', closed_at: now, vet_note: note }).where('id', '=', id).where('status', '=', 'live').execute();
    await audit(db, null, 'job.auto_close', { type: 'job', id }, { reason: 'Not open to Africa', note });
    closed++;
  }
  await setSetting(db, 'location_rules', LOCATION_RULES_VERSION);
  opts.log?.(`location rules v${LOCATION_RULES_VERSION}: rechecked ${rows.length} live jobs, closed ${closed}`);
  return closed;
}

export interface VetRunResult {
  checked: number;
  published: number;
  closed: number;
  held: number;
}

/** Whether the automatic check is switched on (it is unless someone turns it off in the back office). */
export async function autoVetOn(db: Database): Promise<boolean> {
  return (await getSetting<boolean>(db, 'auto_vet_off')) !== true;
}

export async function setAutoVet(db: Database, on: boolean, staffId: number): Promise<void> {
  await setSetting(db, 'auto_vet_off', !on);
  await audit(db, staffId, on ? 'settings.auto_vet_on' : 'settings.auto_vet_off');
}

/**
 * Checks waiting jobs: those never checked, then those last checked more than 6 hours ago, oldest
 * first. Time-boxed; link checks run 4 at a time.
 */
export async function vetPendingJobs(
  db: Database,
  opts: { fetch?: typeof fetch; userAgent: string; now?: Date; limit?: number; budgetMs?: number; log?: (m: string) => void },
): Promise<VetRunResult> {
  const now = opts.now ?? new Date();
  const log = opts.log ?? (() => {});
  const result: VetRunResult = { checked: 0, published: 0, closed: 0, held: 0 };
  if (!(await autoVetOn(db))) return result;
  const started = Date.now();
  const rows = await db
    .selectFrom('jobs')
    .innerJoin('companies', 'companies.id', 'jobs.company_id')
    .innerJoin('sources', 'sources.id', 'jobs.source_id')
    .select([
      'jobs.id',
      'jobs.title',
      'jobs.description_text',
      'jobs.location_text',
      'jobs.eligibility',
      'jobs.workplace',
      'jobs.apply_url',
      'jobs.apply_email',
      'jobs.posted_at',
      'jobs.valid_through',
      'jobs.ml_scam_prob',
      'jobs.salary_min',
      'jobs.salary_max',
      'jobs.salary_currency',
      'jobs.salary_period',
      'companies.name as company_name',
      'companies.website as company_website',
      'companies.verified_at',
      'sources.tier',
      'sources.allow_social',
    ])
    .where('jobs.status', '=', 'pending')
    .where((eb) => eb.or([eb('jobs.vetted_at', 'is', null), eb('jobs.vetted_at', '<', new Date(now.getTime() - 6 * 3_600_000))]))
    .orderBy(sql`jobs.vetted_at IS NULL`, 'desc')
    .orderBy('jobs.posted_at', 'asc')
    .limit(opts.limit ?? 40)
    .execute();

  const jobs: VetJob[] = rows.map((r) => ({
    id: Number(r.id),
    title: r.title,
    descriptionText: r.description_text ?? '',
    locationText: r.location_text,
    eligibility: r.eligibility as Eligibility,
    workplace: r.workplace,
    applyUrl: r.apply_url,
    applyEmail: r.apply_email,
    postedAt: new Date(r.posted_at),
    validThrough: r.valid_through ? new Date(r.valid_through) : null,
    companyName: r.company_name,
    companyWebsite: r.company_website,
    companyVerified: Boolean(r.verified_at),
    tier: r.tier,
    allowSocial: Boolean(r.allow_social),
    mlScamProb: r.ml_scam_prob === null ? null : Number(r.ml_scam_prob),
    salaryMonthlyUsd: monthlyUsd(r.salary_currency, r.salary_min, r.salary_max, r.salary_period),
  }));

  const f = opts.fetch ?? fetch;
  for (let i = 0; i < jobs.length && Date.now() - started < (opts.budgetMs ?? 60_000); i += 4) {
    const batch = jobs.slice(i, i + 4);
    const links = await Promise.all(batch.map((j) => checkApplyLink(j.applyUrl, { fetch: f, userAgent: opts.userAgent })));
    for (let k = 0; k < batch.length; k++) {
      const job = batch[k]!;
      const d = decide(job, links[k]!, now);
      result.checked++;
      // Only act if the job is still waiting: a moderator may have decided while we checked.
      if (d.action === 'publish') {
        const r = await db
          .updateTable('jobs')
          .set({ status: 'live', eligibility: d.eligibility, published_at: now, closed_at: null, vetted_at: now, vet_note: d.note })
          .where('id', '=', job.id)
          .where('status', '=', 'pending')
          .executeTakeFirst();
        if (!Number(r.numUpdatedRows ?? 0)) continue;
        if (d.countries) {
          await db.deleteFrom('job_countries').where('job_id', '=', job.id).execute();
          await db.insertInto('job_countries').values(d.countries.map((c) => ({ job_id: job.id, country_iso2: c }))).execute();
        }
        await audit(db, null, 'job.auto_approve', { type: 'job', id: job.id }, { note: d.note, eligibility: d.eligibility });
        await onJobLive(db, job.id, { allow_social: job.allowSocial ? 1 : 0 }, now);
        result.published++;
      } else if (d.action === 'close') {
        const r = await db
          .updateTable('jobs')
          .set({ status: d.reason === 'Job has closed' ? 'closed' : 'rejected', closed_at: now, vetted_at: now, vet_note: d.note })
          .where('id', '=', job.id)
          .where('status', '=', 'pending')
          .executeTakeFirst();
        if (!Number(r.numUpdatedRows ?? 0)) continue;
        await audit(db, null, 'job.auto_close', { type: 'job', id: job.id }, { reason: d.reason, note: d.note });
        result.closed++;
      } else {
        await db.updateTable('jobs').set({ vetted_at: now, vet_note: d.note }).where('id', '=', job.id).where('status', '=', 'pending').execute();
        result.held++;
      }
    }
  }
  if (result.checked) log(`vetting: checked ${result.checked}, published ${result.published}, closed ${result.closed}, held ${result.held}`);
  return result;
}
