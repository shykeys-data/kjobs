import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, runMigrations, seedReferenceData, sql, type Database } from '@kjobs/db';
import { checkApplyLink, decide, secondLookEligibility, setAutoVet, vetPendingJobs, type VetJob } from './vetting.js';
import { collectLabels } from './ai/scam-model.js';

function res(status: number, url: string): Response {
  const r = new Response(null, { status });
  Object.defineProperty(r, 'url', { value: url });
  return r;
}

const NOW = new Date('2026-12-25T10:00:00Z');
const LONG = 'You will design and build product features with a small team, write tests, review code and talk to customers every week. '.repeat(4);

function base(over: Partial<VetJob> = {}): VetJob {
  return {
    id: 1,
    title: 'Backend Engineer',
    descriptionText: LONG,
    locationText: 'Remote',
    eligibility: 'UNCLEAR',
    workplace: 'REMOTE',
    applyUrl: 'https://boards.greenhouse.io/acme/jobs/1',
    applyEmail: null,
    postedAt: new Date('2026-12-20T00:00:00Z'),
    validThrough: null,
    companyName: 'Acme',
    companyWebsite: 'https://acme.com',
    companyVerified: false,
    tier: 'B',
    allowSocial: true,
    mlScamProb: null,
    salaryMonthlyUsd: null,
    ...over,
  };
}

describe('second look at who can apply', () => {
  it('reads strong phrases only, and never trusts a vague "global"', () => {
    expect(secondLookEligibility(base({ descriptionText: 'We are a fully remote team. You can work from anywhere. ' + LONG })).eligibility).toBe('WORLDWIDE');
    expect(secondLookEligibility(base({ descriptionText: 'Open to candidates anywhere in Africa. ' + LONG })).eligibility).toBe('AFRICA');
    expect(secondLookEligibility(base({ descriptionText: 'We are a global company with offices in London. ' + LONG })).eligibility).toBe('UNCLEAR');
    expect(secondLookEligibility(base({ descriptionText: 'You must be based in the US. Work from anywhere in the US. ' + LONG })).eligibility).toBe('NOT_AFRICA');
    expect(secondLookEligibility(base({ title: 'Backend Engineer (Nigeria)' }))).toEqual({ eligibility: 'COUNTRIES', countries: ['NG'] });
    // Company boilerplate isn't an answer (Supabase, 'Remote, AMER').
    expect(secondLookEligibility(base({ descriptionText: 'We believe you can do your best work from anywhere. ' + LONG })).eligibility).toBe('UNCLEAR');
    // Already clear: left alone.
    expect(secondLookEligibility(base({ eligibility: 'AFRICA' })).eligibility).toBe('AFRICA');
    // On-site jobs need a named African country, never "anywhere".
    expect(secondLookEligibility(base({ workplace: 'ONSITE', descriptionText: 'Work from anywhere. ' + LONG })).eligibility).toBe('UNCLEAR');
  });
});

describe('decide', () => {
  it('publishes a company-feed job once the advert says who can apply and the link is live', () => {
    const d = decide(base({ descriptionText: 'Work from anywhere. ' + LONG }), 'ok', NOW);
    expect(d).toMatchObject({ action: 'publish', eligibility: 'WORLDWIDE' });
  });

  it('closes expired and dead jobs, and jobs limited to outside Africa', () => {
    const old = new Date('2026-09-01T00:00:00Z');
    expect(decide(base({ postedAt: old, tier: 'C' }), 'ok', NOW)).toMatchObject({ action: 'close', reason: 'Job has closed' });
    expect(decide(base({ postedAt: old, tier: 'B' }), 'ok', NOW)).not.toMatchObject({ reason: 'Job has closed' });
    expect(decide(base({ postedAt: new Date('2026-05-01T00:00:00Z'), tier: 'B' }), 'ok', NOW)).toMatchObject({ action: 'close', reason: 'Job has closed' });
    expect(decide(base({ validThrough: new Date('2026-12-24T00:00:00Z') }), 'ok', NOW)).toMatchObject({ action: 'close', reason: 'Job has closed' });
    expect(decide(base(), 'gone', NOW)).toMatchObject({ action: 'close', reason: 'Job has closed' });
    expect(decide(base({ descriptionText: 'US citizens only. ' + LONG }), 'ok', NOW)).toMatchObject({ action: 'close', reason: 'Not open to Africa' });
  });

  it('keeps serious warning signs, unclear locations and unverified employer posts with a person', () => {
    const fee = decide(base({ eligibility: 'WORLDWIDE', descriptionText: 'Pay a registration fee to start. ' + LONG }), 'ok', NOW);
    expect(fee).toMatchObject({ action: 'hold' });
    expect((fee as { note: string }).note).toContain('fee requested');
    expect(decide(base({ eligibility: 'WORLDWIDE', descriptionText: 'Message us on WhatsApp +234 801 234 5678. ' + LONG }), 'ok', NOW).action).toBe('hold');
    expect(decide(base(), 'ok', NOW)).toMatchObject({ action: 'hold', note: expect.stringContaining('who can apply') });
    expect(decide(base({ eligibility: 'WORLDWIDE', tier: 'A' }), 'ok', NOW)).toMatchObject({ action: 'hold', note: expect.stringContaining('not yet verified') });
    expect(decide(base({ eligibility: 'WORLDWIDE', tier: 'A', companyVerified: true }), 'ok', NOW).action).toBe('publish');
    expect(decide(base({ eligibility: 'WORLDWIDE' }), 'unknown', NOW).action).toBe('hold');
    expect(decide(base({ eligibility: 'WORLDWIDE', mlScamProb: 0.7 }), 'ok', NOW)).toMatchObject({ action: 'hold', note: expect.stringContaining('70%') });
  });

  it('drops a title that names a market outside Africa', () => {
    expect(decide(base({ eligibility: 'EMEA', title: 'Account Executive - UK/Europe' }), 'ok', NOW)).toMatchObject({ action: 'close', reason: 'Not open to Africa', note: expect.stringContaining('outside Africa') });
    expect(decide(base({ eligibility: 'EMEA', title: 'Account Executive - EMEA' }), 'ok', NOW).action).toBe('publish');
  });

  it('lets a company feed carry soft signs, but not a job board', () => {
    const shortAd = base({ eligibility: 'WORLDWIDE', descriptionText: 'Short ad.', companyWebsite: null });
    expect(decide(shortAd, 'ok', NOW).action).toBe('publish');
    expect(decide({ ...shortAd, tier: 'C' }, 'ok', NOW).action).toBe('hold');
  });
});

describe('apply link check', () => {
  const ua = 'test';
  const fake = (status: number, url = 'https://x.test/jobs/1') => (async () => res(status, url)) as unknown as typeof fetch;
  it('tells gone from blocked', async () => {
    expect(await checkApplyLink('https://x.test/jobs/1', { fetch: fake(200), userAgent: ua })).toBe('ok');
    expect(await checkApplyLink('https://x.test/jobs/1', { fetch: fake(404), userAgent: ua })).toBe('gone');
    expect(await checkApplyLink('https://x.test/jobs/1', { fetch: fake(200, 'https://boards.greenhouse.io/acme?error=true'), userAgent: ua })).toBe('gone');
    expect(await checkApplyLink('https://x.test/jobs/1', { fetch: fake(403), userAgent: ua })).toBe('unknown');
    expect(await checkApplyLink('https://x.test/jobs/1', { fetch: fake(503), userAgent: ua })).toBe('unknown');
    expect(await checkApplyLink('https://x.test/jobs/1', { fetch: (async () => Promise.reject(new Error('timeout'))) as unknown as typeof fetch, userAgent: ua })).toBe('unknown');
    expect(await checkApplyLink(null, { fetch: fake(500), userAgent: ua })).toBe('ok');
  });
});

describe('vetting run', () => {
  const URL_ = process.env.TEST_DATABASE_URL ?? 'mysql://kjobs:kjobs-local-pass@127.0.0.1:3306/kjobs_test';
  let db: Database;
  let staff: number;
  let n = 0;

  beforeAll(async () => {
    db = createDb({ url: URL_, connectionLimit: 3 });
    await sql`SET FOREIGN_KEY_CHECKS = 0`.execute(db);
    const tables = await sql<{ t: string }>`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE()`.execute(db);
    for (const { t } of tables.rows) await sql.raw(`DROP TABLE \`${t}\``).execute(db);
    await sql`SET FOREIGN_KEY_CHECKS = 1`.execute(db);
    await runMigrations(db, undefined, () => {});
    await seedReferenceData(db);
    const u = await db.insertInto('users').values({ email: 'mod@korrectjobs.test', role: 'moderator' }).executeTakeFirstOrThrow();
    staff = Number(u.insertId);
  });
  afterAll(async () => {
    await db.destroy();
  });
  beforeEach(async () => {
    for (const t of ['tasks', 'job_countries', 'job_scam_reasons', 'jobs', 'audit_log', 'settings']) await sql.raw(`DELETE FROM ${t}`).execute(db);
  });

  async function pending(title: string, text: string, applyUrl: string, source = 'greenhouse'): Promise<number> {
    n++;
    const src = await db.selectFrom('sources').select('id').where('slug', '=', source).executeTakeFirstOrThrow();
    const co = await db.selectFrom('companies').select('id').orderBy('id').executeTakeFirstOrThrow();
    const r = await db
      .insertInto('jobs')
      .values({
        source_id: src.id,
        company_id: co.id,
        external_id: `vet-${n}`,
        title,
        description_html: `<p>${text}</p>`,
        description_text: text,
        location_text: 'Remote',
        apply_url: applyUrl,
        workplace: 'REMOTE',
        eligibility: 'UNCLEAR',
        status: 'pending',
        posted_at: new Date('2026-12-22T00:00:00Z'),
        dedupe_hash: `v${n}`,
      })
      .executeTakeFirstOrThrow();
    return Number(r.insertId);
  }

  const links: typeof fetch = (async (input: string | URL | Request) => {
    const u = String(input);
    return res(u.includes('/dead') ? 404 : 200, u);
  }) as typeof fetch;

  it('publishes, closes and holds, with notes, audit entries and alerts queued', async () => {
    const good = await pending('Frontend Developer', 'Work from anywhere. ' + LONG, 'https://boards.greenhouse.io/acme/jobs/1');
    const dead = await pending('Data Analyst', 'Work from anywhere. ' + LONG, 'https://boards.greenhouse.io/acme/dead');
    const fee = await pending('Earn daily', 'Work from anywhere. Pay a registration fee. ' + LONG, 'https://boards.greenhouse.io/acme/jobs/3');
    const vague = await pending('Designer', LONG, 'https://boards.greenhouse.io/acme/jobs/4');

    const r = await vetPendingJobs(db, { fetch: links, userAgent: 'test', now: NOW });
    expect(r).toEqual({ checked: 4, published: 1, closed: 1, held: 2 });
    const rows = new Map((await db.selectFrom('jobs').select(['id', 'status', 'eligibility', 'vet_note']).execute()).map((j) => [Number(j.id), j]));
    expect(rows.get(good)).toMatchObject({ status: 'live', eligibility: 'WORLDWIDE' });
    expect(rows.get(dead)).toMatchObject({ status: 'closed' });
    expect(rows.get(fee)).toMatchObject({ status: 'pending', vet_note: expect.stringContaining('fee requested') });
    expect(rows.get(vague)).toMatchObject({ status: 'pending', vet_note: expect.stringContaining('who can apply') });

    const actions = (await db.selectFrom('audit_log').select(['action', 'user_id']).execute()).map((a) => [a.action, a.user_id]);
    expect(actions.sort()).toEqual([
      ['job.auto_approve', null],
      ['job.auto_close', null],
    ]);
    expect(await db.selectFrom('tasks').select('type').where('type', '=', 'alerts.instant').execute()).toHaveLength(1);
    // Automatic decisions never become training labels for the fraud model.
    expect((await collectLabels(db)).size).toBe(0);

    // Held jobs are not looked at again for 6 hours.
    expect((await vetPendingJobs(db, { fetch: links, userAgent: 'test', now: new Date(NOW.getTime() + 3_600_000) })).checked).toBe(0);
    expect((await vetPendingJobs(db, { fetch: links, userAgent: 'test', now: new Date(NOW.getTime() + 7 * 3_600_000) })).checked).toBe(2);
  });

  it('does nothing when switched off', async () => {
    await pending('Frontend Developer', 'Work from anywhere. ' + LONG, 'https://boards.greenhouse.io/acme/jobs/1');
    await setAutoVet(db, false, staff);
    expect(await vetPendingJobs(db, { fetch: links, userAgent: 'test', now: NOW })).toEqual({ checked: 0, published: 0, closed: 0, held: 0 });
    await setAutoVet(db, true, staff);
    expect((await vetPendingJobs(db, { fetch: links, userAgent: 'test', now: NOW })).published).toBe(1);
  });

  it('never overrides a moderator who decided while the check ran', async () => {
    const id = await pending('Frontend Developer', 'Work from anywhere. ' + LONG, 'https://boards.greenhouse.io/acme/jobs/1');
    const slowReject: typeof fetch = (async (input: string | URL | Request) => {
      await db.updateTable('jobs').set({ status: 'rejected' }).where('id', '=', id).execute();
      return res(200, String(input));
    }) as typeof fetch;
    const r = await vetPendingJobs(db, { fetch: slowReject, userAgent: 'test', now: NOW });
    expect(r.published).toBe(0);
    expect((await db.selectFrom('jobs').select('status').where('id', '=', id).executeTakeFirstOrThrow()).status).toBe('rejected');
  });
});
