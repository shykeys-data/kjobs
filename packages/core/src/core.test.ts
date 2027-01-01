import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, runMigrations, seedReferenceData, sql, type Database } from '@kjobs/db';
import { searchJobsDefaults } from './test-helpers.js';
import { ADAPTERS } from './imports/adapters/index.js';
import { closeExpired, decideEligibility, runImport } from './imports/pipeline.js';
import { restrictedOutsideAfrica, scoreScam } from './imports/scam.js';
import { applyTarget, getCompany, getJob, hubStats, latestLocal, searchJobs, toFulltext } from './jobs.js';
import { confirmAlert, createAlert, sendDigests, sendInstantAlerts, sendMonthlyReport, unsubscribeAlert } from './alerts.js';
import { setMonthlyReport } from './backoffice.js';
import { cacheLogos } from './logos.js';
import { cityJobs, logoUrlOf } from './jobs.js';
import { tagCities } from './worker.js';
import { cityBySlug, detectCity } from '@kjobs/shared';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LogMailer } from './email.js';
import { createSession, getSessionUser, setStaffAccount, staffLogin, consumeLoginToken, createLoginToken } from './auth.js';
import { totp } from './util/crypto.js';
import { claimTasks, completeTask, enqueue, failTask } from './queue.js';
import { approveJob, moderationQueue } from './admin.js';
import { createReport } from './reports.js';
import { emailMatchesWebsite, submitEmployerJob, verifyEmployerJob } from './employer.js';
import { runWorker, scheduleImports } from './worker.js';
import { recheckLiveJobs } from './vetting.js';
import { indexNowKey, pingIndexNow } from './indexnow.js';
import { loadConfig } from './config.js';
import { parseUsdSalary } from './imports/adapters/remotive.js';
import { sanitizeJobHtml, fixMojibake } from './util/html.js';
import type { FetchContext } from './imports/types.js';

/**
 * Fixture dates were written in December 2026. Imports skip jobs past their age limit, so the dates
 * move along with the calendar, in whole days and in the same format, or these tests would expire.
 */
const DRIFT_MS = Math.max(0, Math.floor((Date.now() - Date.UTC(2027, 0, 1)) / 86_400_000)) * 86_400_000;
const recent = (s: string): string => new Date(Date.parse(`${s.slice(0, 10)}T00:00:00Z`) + DRIFT_MS).toISOString().slice(0, 10) + s.slice(10);
const recentSeconds = (n: number): number => n + DRIFT_MS / 1000;
const URL_ = process.env.TEST_DATABASE_URL ?? 'mysql://kjobs:kjobs-local-pass@127.0.0.1:3306/kjobs_test';
const SECRET = 'test-secret-test-secret-test-secret-123';
let db: Database;

/** A fetch that answers from fixtures keyed by URL prefix. */
function fakeFetch(routes: Record<string, unknown>): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    const key = Object.keys(routes).find((k) => url.startsWith(k));
    if (!key) return new Response('not found', { status: 404 });
    return new Response(JSON.stringify(routes[key]), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
}

function ctx(f: typeof fetch): FetchContext {
  return { userAgent: 'test', fetch: f, log: () => {} };
}

const long = (s: string) => `<p>${s}</p><p>${'We build tools for teams across many countries and care about clear work. '.repeat(4)}</p>`;

const greenhouseBoard = {
  jobs: [
    { id: 101, title: 'Customer Support Specialist', absolute_url: 'https://boards.greenhouse.io/moniepoint/jobs/101', first_published: recent('2026-12-10T09:00:00Z'), location: { name: 'Remote, Nigeria' }, content: '&lt;p&gt;Help customers.&lt;/p&gt;' + '&lt;p&gt;Details here about the role and team and what you will do daily.&lt;/p&gt;'.repeat(3) },
    { id: 102, title: 'Branch Operations Officer', absolute_url: 'https://boards.greenhouse.io/moniepoint/jobs/102', first_published: recent('2026-12-11T09:00:00Z'), location: { name: 'Kaduna, Nigeria' }, content: '&lt;p&gt;Run the branch.&lt;/p&gt;'.repeat(6) },
    { id: 103, title: 'Product Designer', absolute_url: 'https://boards.greenhouse.io/moniepoint/jobs/103', first_published: recent('2026-12-11T10:00:00Z'), location: { name: 'London, United Kingdom' }, content: '&lt;p&gt;Design.&lt;/p&gt;'.repeat(10) },
    { id: 104, title: 'Site Reliability Engineer', absolute_url: 'https://boards.greenhouse.io/moniepoint/jobs/104', first_published: recent('2026-12-11T11:00:00Z'), location: { name: 'Home based - EMEA' }, content: '&lt;p&gt;Keep it running.&lt;/p&gt;'.repeat(10) },
  ],
};

const remoteOkFeed = [
  { last_updated: 1, legal: 'API Terms of Service: Please link back' },
  { id: '9001', slug: 'x', date: recent('2026-12-11T00:00:22+00:00'), company: 'Vonage', position: 'Senior Creative Director', description: long('Lead the studio. Youâ€™ll love it.'), location: 'Europe', apply_url: 'https://remoteOK.com/remote-jobs/9001', url: 'https://remoteOK.com/remote-jobs/9001', salary_min: 0, salary_max: 0 },
  { id: '9002', date: recent('2026-12-11T01:00:00+00:00'), company: 'Lumen Ledger', position: 'Data Analyst', description: long('Analyse data. You can work from anywhere.'), location: '', apply_url: 'https://remoteOK.com/remote-jobs/9002', url: 'https://remoteOK.com/remote-jobs/9002', salary_min: 30000, salary_max: 42000 },
  { id: '9003', date: recent('2026-12-11T02:00:00+00:00'), company: 'Shady Co', position: 'Typing job, earn daily', description: '<p>Pay a registration fee of $20 and send money to start. WhatsApp +234 801 234 5678</p>', location: '', url: 'https://remoteOK.com/remote-jobs/9003' },
  { id: '9004', date: recent('2026-12-11T03:00:00+00:00'), company: 'Northwind', position: 'Account Manager', description: long('Candidates must be located in the United States.'), location: '', url: 'https://remoteOK.com/remote-jobs/9004' },
];

const himalayasSearch = {
  jobs: [
    { guid: 'https://himalayas.app/companies/a/jobs/1', title: 'Backend Engineer', companyName: 'Acme Remote', employmentType: 'Full Time', locationRestrictions: [], description: long('Build APIs.'), pubDate: recentSeconds(1797030219), applicationLink: 'https://himalayas.app/apply/1' },
    { guid: 'https://himalayas.app/companies/b/jobs/2', title: 'Sales Lead', companyName: 'Bramble', employmentType: 'Part Time', locationRestrictions: ['Kenya', 'Uganda', 'Rwanda', 'Nigeria', 'United States'], description: long('Sell.'), pubDate: recentSeconds(1797030000), applicationLink: 'https://himalayas.app/apply/2' },
  ],
};

const rjo = (id: string, title: string, loc: string, l: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  id, title, url: `https://remotejobs.org/remote-jobs/${id}`, apply_url: `https://remotejobs.org/remote-jobs/${id}`,
  company: { name: `Co ${id}`, logo_url: null, website: null }, location: loc,
  location_normalization: { raw: loc, scope: 'restricted', status: 'known', allowed_countries: [], excluded_countries: [], work_arrangement: 'remote', ...l },
  employment_types: ['FULL_TIME'], description: long(`Do the ${title} work.`), posted_at: recent('2026-12-15T10:00:00+00:00'),
  salary_min: null, salary_max: null, salary_currency: null, salary_period: null, ...extra,
});
const rjoPage = {
  data: [
    rjo('r1', 'Support Engineer', 'Anywhere in the World', { scope: 'worldwide' }, { salary_min: 40000, salary_max: 52000, salary_currency: 'USD', salary_period: 'year' }),
    rjo('r2', 'Accounting Intern', 'Nigeria', { allowed_countries: ['NG'] }, { employment_types: ['INTERN'] }),
    rjo('r3', 'Account Executive', 'Nigeria, United Kingdom, United States', { allowed_countries: ['GB', 'NG', 'US'] }),
    rjo('r4', 'Nurse', 'Australia', { allowed_countries: ['AU'] }),
    rjo('r5', 'Ops Lead', 'Lagos office', { allowed_countries: ['NG'], work_arrangement: 'hybrid' }),
    rjo('r6', 'Writer', 'Remote', { scope: 'unknown', status: 'unknown' }, { salary_min: 200, salary_period: 'day', salary_currency: 'USD' }),
  ],
  pagination: { has_more: false },
};

beforeAll(async () => {
  db = createDb({ url: URL_, connectionLimit: 3 });
  await sql`SET FOREIGN_KEY_CHECKS = 0`.execute(db);
  const tables = await sql<{ t: string }>`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE()`.execute(db);
  for (const { t } of tables.rows) await sql.raw(`DROP TABLE \`${t}\``).execute(db);
  await sql`SET FOREIGN_KEY_CHECKS = 1`.execute(db);
  await runMigrations(db, undefined, () => {});
  await seedReferenceData(db);
});

afterAll(async () => {
  await db.destroy();
});

beforeEach(async () => {
  for (const t of ['social_posts', 'reports', 'saved_jobs', 'job_scam_reasons', 'job_countries', 'jobs', 'import_runs', 'tasks', 'alerts', 'sessions', 'login_tokens', 'company_members', 'audit_log', 'settings']) {
    await sql.raw(`DELETE FROM ${t}`).execute(db);
  }
});

async function source(slug: string) {
  return db.selectFrom('sources').selectAll().where('slug', '=', slug).executeTakeFirstOrThrow();
}
async function company(slug: string) {
  return db.selectFrom('companies').selectAll().where('slug', '=', slug).executeTakeFirstOrThrow();
}

describe('import pipeline', () => {
  it('imports a Greenhouse board: remote and on-site African jobs live, UK job dropped, EMEA kept', async () => {
    const f = fakeFetch({ 'https://boards-api.greenhouse.io/v1/boards/moniepoint/jobs': greenhouseBoard });
    const stats = await runImport(db, { source: await source('greenhouse'), adapter: ADAPTERS.greenhouse!, ctx: ctx(f), company: await company('moniepoint') });
    expect(stats).toMatchObject({ fetched: 4, created: 3, rejected: 1 });
    const jobs = await db.selectFrom('jobs').select(['external_id', 'status', 'eligibility', 'workplace']).orderBy('external_id').execute();
    expect(jobs).toEqual([
      { external_id: '101', status: 'live', eligibility: 'COUNTRIES', workplace: 'REMOTE' },
      { external_id: '102', status: 'live', eligibility: 'COUNTRIES', workplace: 'ONSITE' },
      { external_id: '104', status: 'live', eligibility: 'EMEA', workplace: 'REMOTE' },
    ]);
    const tasks = await db.selectFrom('tasks').select('type').execute();
    expect(tasks.filter((t) => t.type === 'social.post')).toHaveLength(3);
  });

  it('imports a Recruitee careers site (DVT): African jobs live, London job and talent pools left out', async () => {
    const za = { city: 'Centurion ', country: 'South Africa', country_code: 'ZA' };
    const offer = (id: number, title: string, over: Record<string, unknown> = {}) => ({
      id, title, status: 'published', description: long('Build data platforms for banks and retailers.'), requirements: '<ul><li>5 years of Java</li></ul>',
      location: 'Centurion, Gauteng, South Africa', ...za, locations: [{ id: 1, ...za }], remote: false, hybrid: true, on_site: false,
      employment_type_code: 'fulltime_permanent', salary: { min: null, max: null, period: null, currency: null }, published_at: recent('2026-12-14 08:23:10 UTC'), close_at: null,
      careers_url: `https://dvtcareers.recruitee.com/o/job-${id}`, careers_apply_url: `https://dvtcareers.recruitee.com/o/job-${id}/c/new`, ...over,
    });
    const gb = { city: 'London', country: 'United Kingdom', country_code: 'GB' };
    const eg = { city: 'Cairo', country: 'Egypt', country_code: 'EG' };
    const feed = { offers: [
      offer(1, 'Senior Java Developer'),
      offer(2, 'Technical Account Manager', { ...gb, locations: [gb] }),
      offer(3, 'Business Analysis Recruitment board (BUS)', { remote: true }),
      offer(4, 'Python Tutor', { remote: true, hybrid: false, locations: [eg, { city: 'Istanbul', country: 'Turkey', country_code: 'TR' }], employment_type_code: 'parttime', salary: { min: '400', max: '900', period: 'month', currency: 'USD' } }),
      // Older careers sites send one place, without a locations list or a country code.
      offer(5, 'Order Controller', { locations: undefined, city: 'Casablanca', country: 'Morocco', country_code: null, hybrid: false, on_site: true }),
    ] };
    const f = fakeFetch({ 'https://dvtcareers.recruitee.com/api/offers/': feed });
    const stats = await runImport(db, { source: await source('recruitee'), adapter: ADAPTERS.recruitee!, ctx: ctx(f), company: await company('dvt') });
    expect(stats).toMatchObject({ fetched: 4, created: 3, rejected: 1 });
    const jobs = await db.selectFrom('jobs').select(['id', 'external_id', 'status', 'workplace', 'eligibility', 'employment_type', 'salary_min', 'salary_period', 'apply_url', 'posted_at', 'description_text']).orderBy('external_id').execute();
    expect(jobs.map((j) => [j.external_id, j.status, j.workplace, j.eligibility])).toEqual([
      ['1', 'live', 'HYBRID', 'COUNTRIES'],
      ['4', 'live', 'REMOTE', 'COUNTRIES'],
      ['5', 'live', 'ONSITE', 'COUNTRIES'],
    ]);
    expect(jobs[0]).toMatchObject({ employment_type: 'full_time', apply_url: 'https://dvtcareers.recruitee.com/o/job-1/c/new' });
    expect(new Date(jobs[0]!.posted_at).toISOString()).toBe(new Date(recent('2026-12-14 08:23:10 UTC')).toISOString());
    expect(jobs[0]!.description_text).toContain('5 years of Java');
    expect(jobs[1]).toMatchObject({ employment_type: 'part_time', salary_min: 400, salary_period: 'MONTH' });
    const c = await db.selectFrom('job_countries').innerJoin('jobs', 'jobs.id', 'job_countries.job_id').select(['jobs.external_id as x', 'job_countries.country_iso2 as c']).orderBy('jobs.external_id').execute();
    expect(c.map((r) => [r.x, r.c])).toEqual([['1', 'ZA'], ['4', 'EG'], ['5', 'MA']]);
  });

  it('imports Remotive within its terms: no Google Jobs, sitemap, social posts, search pings or alert emails', async () => {
    const src = await source('remotive');
    expect([src.enabled, src.allow_google_jobs, src.allow_sitemap, src.allow_social, src.allow_alerts].map(Number)).toEqual([1, 0, 0, 0, 0]);
    const row = (id: number, title: string, loc: string, over = {}) => ({ id, url: `https://remotive.com/remote-jobs/dev/x-${id}`, title, company_name: 'Acme', company_logo: 'https://remotive.com/job/1/logo', category: 'Software Development', job_type: 'full_time', publication_date: recent('2026-12-11T10:23:26'), candidate_required_location: loc, salary: '$40,000 - $50,000', description: long('Build the product with a remote team.'), ...over });
    const f = fakeFetch({ 'https://remotive.com/api/remote-jobs': { 'job-count': 4, jobs: [row(1, 'Lead Developer', 'Worldwide'), row(2, 'Support Agent', 'USA'), row(3, 'Product Designer', 'Africa, Europe', { salary: '', job_type: '' }), row(4, 'Data Analyst', 'Americas, Europe')] } });
    const stats = await runImport(db, { source: src, adapter: ADAPTERS.remotive!, ctx: ctx(f) });
    expect(stats).toMatchObject({ fetched: 4, created: 2, rejected: 2 });
    const jobs = await db.selectFrom('jobs').select(['id', 'external_id', 'status', 'eligibility', 'salary_min', 'salary_period', 'apply_url', 'posted_at']).orderBy('external_id').execute();
    expect(jobs.map((j) => [j.external_id, j.status, j.eligibility])).toEqual([['1', 'live', 'WORLDWIDE'], ['3', 'live', 'AFRICA']]);
    expect(jobs[0]).toMatchObject({ salary_min: 40000, salary_period: 'YEAR', apply_url: 'https://remotive.com/remote-jobs/dev/x-1' });
    expect(new Date(jobs[0]!.posted_at).toISOString()).toBe(new Date(`${recent('2026-12-11T10:23:26')}Z`).toISOString());
    expect(await db.selectFrom('tasks').select('id').where('type', '=', 'social.post').execute()).toHaveLength(0);

    // A confirmed subscriber who matches gets nothing about them, instantly or in a digest.
    for (const [token, frequency] of [['a'.repeat(32), 'instant'], ['b'.repeat(32), 'daily']] as const) {
      await db.insertInto('alerts').values({ email: `${frequency}@example.com`, country_iso2: 'NG', q: '', category_slug: null, workplace: 'remote', frequency, locale: 'en', token, confirmed_at: new Date('2026-12-01T00:00:00Z') }).execute();
    }
    const mails: unknown[] = [];
    const mailer = { send: async (m: unknown) => void mails.push(m) } as unknown as Parameters<typeof sendDigests>[1];
    const card = (await getJob(db, Number(jobs[0]!.id), 'NG'))!;
    expect(await sendInstantAlerts(db, mailer, 'https://korrectjobs.com', card)).toBe(0);
    expect(await sendDigests(db, mailer, 'https://korrectjobs.com', new Date('2026-12-12T07:00:00Z'))).toBe(0);
    expect(mails).toHaveLength(0);

    const prod = loadConfig({ DATABASE_URL: URL_, APP_SECRET: SECRET, APP_ENV: 'production', PUBLIC_URL: 'https://korrectjobs.com' } as NodeJS.ProcessEnv);
    expect((await pingIndexNow(db, prod, (async () => new Response('', { status: 202 })) as unknown as typeof fetch)).sent).toBe(0);
  });

  it('reads Remotive pay only when it is clearly US dollars', () => {
    expect(parseUsdSalary('$40k-$60k')).toEqual({ min: 40000, max: 60000, currency: 'USD', period: 'YEAR' });
    expect(parseUsdSalary('$30 - $45 /hour')).toEqual({ min: 30, max: 45, currency: 'USD', period: 'HOUR' });
    for (const t of ['', null, 'Competitive', 'CA$90,000', '€50,000 - €60,000', '$90,000 CAD', '$500', '$50,000 + 401k + $5,000']) expect(parseUsdSalary(t), String(t)).toBeNull();
  });

  it('reads Jobgether, which stays switched off until they agree', async () => {
    const src = await source('jobgether');
    expect(Number(src.enabled)).toBe(0);
    const asked: string[] = [];
    const row = (id: string, title: string, location: unknown) => ({ id, title, company: 'Acme & Co', url: `https://jobgether.com/offer/${id}`, location, remote: 'Full Remote', contractType: 'Full time', experience: 'Senior (5-10 years)', salaryRange: '60000-80000 EUR', jobFunctions: ['Frontend Developer'], postedAt: recent('2026-12-11T10:00:00.000Z'), matchedOn: null });
    const f = (async (input: string | URL | Request) => {
      asked.push(String(input));
      return Response.json({ jobs: [row('a1', 'Frontend Developer', ['Nigeria', 'Kenya']), row('a2', 'Sales Lead', 'Spain, France')], pagination: { page: 1, limit: 25, hasMore: false } });
    }) as typeof fetch;
    const raws = await ADAPTERS.jobgether!.fetchJobs(ctx(f));
    expect(asked).toHaveLength(5);
    expect(raws).toHaveLength(2);
    expect(raws[0]).toMatchObject({ companyName: 'Acme & Co', locationText: 'Nigeria, Kenya', workplace: 'REMOTE', employmentType: 'full_time', salary: { min: 60000, max: 80000, currency: 'EUR', period: 'YEAR' } });
    expect(raws[0]!.descriptionHtml).toContain('Acme &amp; Co is hiring for Frontend Developer.');
    expect(raws.map((r) => decideEligibility(r, '').eligibility)).toEqual(['COUNTRIES', 'NOT_AFRICA']);
  });

  it('reads the Working Nomads feed, which starts switched off', async () => {
    const src = await source('workingnomads');
    expect(Number(src.enabled)).toBe(0);
    await scheduleImports(db, new Date('2026-12-30T12:00:00Z'));
    const queued = await db.selectFrom('tasks').select('payload').execute();
    expect(queued.some((t) => JSON.stringify(t.payload).includes(`"sourceId":${src.id}`))).toBe(false);
    await db.updateTable('sources').set({ last_run_at: null }).execute();

    const row = (id: number, title: string, company_name: string, location: string) => ({ url: `https://www.workingnomads.com/job/go/${id}/`, title, company_name, category_name: 'Development', tags: 'a,b', location, description: long('Work with a remote product team.'), pub_date: recent('2026-12-10T04:46:00-05:00') });
    const f = fakeFetch({ 'https://www.workingnomads.com/api/exposed_jobs/': [
      row(1, 'Senior Data Engineer', 'lemon.io', 'Europe, Latin America, APAC, Middle East, USA, Canada, Morocco, South Africa'),
      row(2, 'Payments Specialist', 'YNAB', 'Anywhere in PT, MT, CT, ET in the United States'),
      row(3, 'Senior DevOps Engineer (GCP)', 'Proxify', 'Time zone: CET (+/- 3 hours)'),
      row(4, 'AI Data Analyst', 'Peroptyx', 'Italy'),
    ] });
    const stats = await runImport(db, { source: src, adapter: ADAPTERS.workingnomads!, ctx: ctx(f) });
    expect(stats).toMatchObject({ fetched: 4, created: 2, rejected: 2 });
    const jobs = await db.selectFrom('jobs').select(['external_id', 'eligibility', 'apply_url']).orderBy('external_id').execute();
    expect(jobs).toEqual([
      { external_id: '1', eligibility: 'COUNTRIES', apply_url: 'https://www.workingnomads.com/job/go/1/' },
      { external_id: '3', eligibility: 'EMEA', apply_url: 'https://www.workingnomads.com/job/go/3/' },
    ]);
  });

  it('imports a Teamtailor RSS feed (Bamboo): escaped HTML, hybrid Lagos job, paging stops on a short page', async () => {
    const esc = (h: string) => h.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const item = (id: number, title: string, remote: string, city: string, country: string) => `<item>
      <title>${title}</title>
      <description>${esc(long(`The ${title} keeps our books in order & reports monthly.`))}</description>
      <pubDate>Thu, 17 Dec 2026 12:54:45 +0000</pubDate>
      <link>https://bamboo.teamtailor.com/jobs/${id}-${title.toLowerCase().replace(/\W+/g, '-')}</link>
      <remoteStatus>${remote}</remoteStatus>
      <guid>e1ca0245-238b-49c9-800a-${String(id).padStart(12, '0')}</guid>
      <tt:locations><tt:location><tt:name>${country}</tt:name><tt:address>Nathan Terrace</tt:address><tt:zip>106104</tt:zip><tt:city>${city}</tt:city><tt:country>${country}</tt:country></tt:location></tt:locations>
      <tt:department>Finance</tt:department><tt:role></tt:role>
    </item>`;
    const rss = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:tt="https://teamtailor.com/locations"><channel><title>Bamboo</title>
      ${item(8902932, 'Senior Finance Associate', 'hybrid', 'Lagos', 'Nigeria')}
      ${item(8902940, 'Customer Experience Trainee', 'fully', '', 'Nigeria')}
      ${item(8902950, 'Office Manager', 'none', 'London', 'United Kingdom')}
    </channel></rss>`;
    const asked: string[] = [];
    const f = (async (input: string | URL | Request) => {
      asked.push(String(input));
      return new Response(rss, { status: 200, headers: { 'content-type': 'application/rss+xml' } });
    }) as typeof fetch;
    const stats = await runImport(db, { source: await source('teamtailor'), adapter: ADAPTERS.teamtailor!, ctx: ctx(f), company: await company('bamboo') });
    expect(asked).toEqual(['https://bamboo.teamtailor.com/jobs.rss?per_page=200&offset=0']);
    expect(stats).toMatchObject({ fetched: 3, created: 2, rejected: 1 });
    const jobs = await db.selectFrom('jobs').select(['external_id', 'status', 'workplace', 'eligibility', 'apply_url', 'description_html']).orderBy('external_id').execute();
    expect(jobs.map((j) => [j.external_id, j.status, j.workplace, j.eligibility])).toEqual([
      ['8902932', 'live', 'HYBRID', 'COUNTRIES'],
      ['8902940', 'live', 'REMOTE', 'COUNTRIES'],
    ]);
    expect(jobs[0]!.apply_url).toBe('https://bamboo.teamtailor.com/jobs/8902932-senior-finance-associate');
    expect(jobs[0]!.description_html).toContain('<p>The Senior Finance Associate keeps our books in order &amp; reports monthly.</p>');
    const city = await db.selectFrom('jobs').select('city').where('external_id', '=', '8902932').executeTakeFirstOrThrow();
    expect(city.city).toBe('Lagos');
  });

  it('decodes Greenhouse HTML and closes jobs that disappear', async () => {
    const src = await source('greenhouse');
    const co = await company('moniepoint');
    await runImport(db, { source: src, adapter: ADAPTERS.greenhouse!, ctx: ctx(fakeFetch({ 'https://boards-api.greenhouse.io': greenhouseBoard })), company: co, now: new Date('2026-12-12T00:00:00Z') });
    const job = await db.selectFrom('jobs').select('description_html').where('external_id', '=', '101').executeTakeFirstOrThrow();
    expect(job.description_html).toContain('<p>Help customers.</p>');
    const smaller = { jobs: greenhouseBoard.jobs.slice(0, 1) };
    const stats = await runImport(db, { source: src, adapter: ADAPTERS.greenhouse!, ctx: ctx(fakeFetch({ 'https://boards-api.greenhouse.io': smaller })), company: co, now: new Date('2026-12-12T06:00:00Z') });
    expect(stats.closed).toBe(2);
    const live = await db.selectFrom('jobs').select('external_id').where('status', '=', 'live').execute();
    expect(live.map((j) => j.external_id)).toEqual(['101']);
  });

  it('reads RemoteJobs.org: worldwide and Nigeria jobs live, Australia and hybrid dropped, bare Remote not worldwide', async () => {
    let calls = 0;
    const base = fakeFetch({ 'https://remotejobs.org/api/v1/jobs': rjoPage });
    const f = (async (input: string | URL | Request, init?: RequestInit) => {
      calls++;
      return base(input, init);
    }) as typeof fetch;
    const stats = await runImport(db, { source: await source('remotejobsorg'), adapter: ADAPTERS.remotejobsorg!, ctx: ctx(f) });
    // Five countries, one page each because has_more is false; the same jobs are counted once.
    expect(calls).toBe(5);
    expect(stats.fetched).toBe(5);
    const jobs = await db.selectFrom('jobs').select(['external_id', 'status', 'eligibility', 'employment_type', 'salary_min', 'salary_period', 'apply_url']).where('status', '=', 'live').orderBy('external_id').execute();
    expect(jobs.map((j) => [j.external_id, j.eligibility])).toEqual([
      ['r1', 'WORLDWIDE'],
      ['r2', 'COUNTRIES'],
      ['r3', 'COUNTRIES'],
    ]);
    expect(jobs[0]).toMatchObject({ salary_min: 40000, salary_period: 'YEAR', apply_url: 'https://remotejobs.org/remote-jobs/r1' });
    expect(jobs[1]!.employment_type).toBe('internship');
    const r3 = await db.selectFrom('job_countries').innerJoin('jobs', 'jobs.id', 'job_countries.job_id').select('job_countries.country_iso2 as c').where('jobs.external_id', '=', 'r3').execute();
    expect(r3.map((r) => r.c)).toEqual(['NG']);
  });

  it('applies Remote OK rules: worldwide only when the advert says so, scams rejected, US-only text dropped, Europe dropped', async () => {
    const stats = await runImport(db, { source: await source('remoteok'), adapter: ADAPTERS.remoteok!, ctx: ctx(fakeFetch({ 'https://remoteok.com/api': remoteOkFeed })) });
    expect(stats).toMatchObject({ fetched: 4, created: 1, rejected: 3 });
    const job = await db.selectFrom('jobs').selectAll().executeTakeFirstOrThrow();
    expect(job).toMatchObject({ external_id: '9002', eligibility: 'WORLDWIDE', status: 'live', salary_min: 30000, salary_currency: 'USD', salary_period: 'YEAR' });
  });

  it('reads Himalayas country lists and keeps only African countries', async () => {
    await runImport(db, { source: await source('himalayas'), adapter: ADAPTERS.himalayas!, ctx: ctx(fakeFetch({ 'https://himalayas.app/jobs/api/search': himalayasSearch })) });
    const rows = await db.selectFrom('jobs').innerJoin('job_countries', 'job_countries.job_id', 'jobs.id').select(['jobs.title', 'job_countries.country_iso2']).execute();
    expect(rows.map((r) => r.country_iso2).sort()).toEqual(['KE', 'NG', 'RW', 'UG']);
    const backend = await db.selectFrom('jobs').select(['eligibility']).where('title', '=', 'Backend Engineer').executeTakeFirstOrThrow();
    expect(backend.eligibility).toBe('WORLDWIDE');
  });

  it('keeps the careers-feed copy of a job a board also lists, and drops the board copy', async () => {
    await runImport(db, { source: await source('remoteok'), adapter: ADAPTERS.remoteok!, ctx: ctx(fakeFetch({ 'https://remoteok.com/api': remoteOkFeed })) });
    const board = await db.selectFrom('jobs').select(['id', 'dedupe_hash']).where('title', '=', 'Data Analyst').where('status', '=', 'live').executeTakeFirstOrThrow();
    const lumen = await company('lumen-ledger');
    const gh = { jobs: [{ ...greenhouseBoard.jobs[0]!, id: 555, title: 'Data Analyst' }] };
    const stats = await runImport(db, { source: await source('greenhouse'), adapter: ADAPTERS.greenhouse!, ctx: ctx(fakeFetch({ 'https://boards-api.greenhouse.io': gh })), company: { ...lumen, ats_token: 'lumen' } });
    expect(stats).toMatchObject({ created: 1 });
    const copies = await db.selectFrom('jobs').innerJoin('sources', 'sources.id', 'jobs.source_id').select(['sources.slug', 'jobs.status']).where('dedupe_hash', '=', board.dedupe_hash).execute();
    expect(copies.find((c) => c.slug === 'greenhouse')?.status).toBe('live');
    expect(copies.find((c) => c.slug === 'remoteok')?.status).toBe('closed');

    // Next board run: the board copy stays closed and nothing new is created.
    const again = await runImport(db, { source: await source('remoteok'), adapter: ADAPTERS.remoteok!, ctx: ctx(fakeFetch({ 'https://remoteok.com/api': remoteOkFeed })) });
    expect(again.created).toBe(0);
  });

  it('closes jobs that reach 30 days and does not reopen them', async () => {
    await runImport(db, { source: await source('remoteok'), adapter: ADAPTERS.remoteok!, ctx: ctx(fakeFetch({ 'https://remoteok.com/api': remoteOkFeed })) });
    const old = new Date(Date.now() - 31 * 86_400_000);
    const j = await db.selectFrom('jobs').select('id').where('status', '=', 'live').executeTakeFirstOrThrow();
    await db.updateTable('jobs').set({ posted_at: old }).where('id', '=', j.id).execute();
    await closeExpired(db);
    const row = await db.selectFrom('jobs').select('status').where('id', '=', j.id).executeTakeFirstOrThrow();
    expect(row.status).toBe('closed');
    await runImport(db, { source: await source('remoteok'), adapter: ADAPTERS.remoteok!, ctx: ctx(fakeFetch({ 'https://remoteok.com/api': remoteOkFeed })) });
    const after = await db.selectFrom('jobs').select('status').where('id', '=', j.id).executeTakeFirstOrThrow();
    expect(after.status).toBe('closed');
  });

  it('keeps a careers-page job past 30 days while the employer lists it, without announcing it as new', async () => {
    const posted = (days: number) => `${new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 19).replace('T', ' ')} UTC`;
    const offer = (id: number, title: string, days = 150) => ({ id, slug: `job-${id}`, title, status: 'published', published_at: posted(days), description: long('Build software for clients in Johannesburg.'), requirements: '', location: 'Johannesburg, South Africa', country_code: 'ZA', city: 'Johannesburg', remote: false, hybrid: true, careers_url: `https://dvtcareers.recruitee.com/o/job-${id}`, careers_apply_url: `https://dvtcareers.recruitee.com/o/job-${id}/c/new` });
    const go = async (offers: unknown[], now = new Date()) => runImport(db, { now, source: await source('recruitee'), adapter: ADAPTERS.recruitee!, ctx: ctx(fakeFetch({ 'https://dvtcareers.recruitee.com/api/offers/': { offers } })), company: await company('dvt') });
    const state = async () => (await db.selectFrom('jobs').select(['title', 'status']).orderBy('title').execute()).map((j) => `${j.title} ${j.status}`);
    await go([offer(1, 'Flow Master'), offer(2, 'Java Developer')]);
    await closeExpired(db);
    expect(await state()).toEqual(['Flow Master live', 'Java Developer live']);
    expect(await db.selectFrom('tasks').select('id').where('type', 'in', ['alerts.instant', 'social.post']).execute()).toHaveLength(0);
    // The old rule closed them overnight; the next import brings them back.
    await db.updateTable('jobs').set({ status: 'closed', closed_at: new Date() }).execute();
    await go([offer(1, 'Flow Master'), offer(2, 'Java Developer')]);
    expect(await state()).toEqual(['Flow Master live', 'Java Developer live']);
    // The employer takes one down, so it closes here too.
    await go([offer(1, 'Flow Master')], new Date(Date.now() + 3_600_000));
    expect(await state()).toEqual(['Flow Master live', 'Java Developer closed']);
    // Over six months old: an "always hiring" advert. It is never imported, and a live one closes for good.
    await go([offer(1, 'Flow Master'), offer(3, 'Evergreen Role', 200)]);
    expect(await state()).toEqual(['Flow Master live', 'Java Developer closed']);
    await db.updateTable('jobs').set({ posted_at: new Date(Date.now() - 184 * 86_400_000) }).where('title', '=', 'Flow Master').execute();
    await closeExpired(db);
    expect(await state()).toEqual(['Flow Master closed', 'Java Developer closed']);
    await go([offer(1, 'Flow Master', 184)]);
    expect(await state()).toEqual(['Flow Master closed', 'Java Developer closed']);
  });

  it('counts every open job on a company page, not only the first 50', async () => {
    const b = { jobs: Array.from({ length: 60 }, (_, i) => ({ id: 900 + i, title: `Site Engineer ${i}`, absolute_url: `https://boards.greenhouse.io/moniepoint/jobs/${900 + i}`, first_published: new Date(Date.now() - 86_400_000).toISOString(), location: { name: 'Home based - EMEA' }, content: '&lt;p&gt;You will look after customers every day.&lt;/p&gt;'.repeat(10) })) };
    await runImport(db, { source: await source('greenhouse'), adapter: ADAPTERS.greenhouse!, ctx: ctx(fakeFetch({ 'https://boards-api.greenhouse.io': b })), company: await company('moniepoint') });
    const page = await getCompany(db, 'moniepoint', 'NG');
    expect(page!.total).toBe(60);
    expect(page!.jobs).toHaveLength(60);
  });

  it('sends unclear locations to moderation', () => {
    const d = decideEligibility({ externalId: '1', title: 't', companyName: 'c', descriptionHtml: '', applyUrl: null, sourceUrl: null, locationText: 'Remote', postedAt: new Date() }, 'text');
    expect(d.eligibility).toBe('UNCLEAR');
  });
});

describe('live jobs that turn out not to be open to Africa', () => {
  const board = (content: string, name = 'Home based - EMEA') => ({
    jobs: [201, 202].map((id) => ({ id, title: `Account Manager ${id}`, absolute_url: `https://boards.greenhouse.io/moniepoint/jobs/${id}`, first_published: '2026-12-11T11:00:00Z', location: { name }, content: `&lt;p&gt;${content}&lt;/p&gt;` + '&lt;p&gt;You will look after customers every day.&lt;/p&gt;'.repeat(10) })),
  });
  const run = async (b: unknown, now: string) =>
    runImport(db, { source: await source('greenhouse'), adapter: ADAPTERS.greenhouse!, ctx: ctx(fakeFetch({ 'https://boards-api.greenhouse.io': b })), company: await company('moniepoint'), now: new Date(now) });

  it('closes them at the next import, except those a moderator approved, and keeps approved eligibility', async () => {
    await run(board('Join us.'), '2026-12-12T00:00:00Z');
    const jobs = await db.selectFrom('jobs').select(['id', 'status']).orderBy('external_id').execute();
    expect(jobs.map((j) => j.status)).toEqual(['live', 'live']);
    const approved = Number(jobs[1]!.id);
    await db.insertInto('audit_log').values({ action: 'job.approve', target_type: 'job', target_id: String(approved) }).execute();

    await run(board('Open to candidates based in Ireland or the United Kingdom only.'), '2026-12-12T06:00:00Z');
    const after = await db.selectFrom('jobs').select(['id', 'status']).orderBy('external_id').execute();
    expect(after.map((j) => j.status)).toEqual(['closed', 'live']);

    // An import that can't tell who may apply leaves the settled answer alone.
    await run(board('Join us.', 'Remote'), '2026-12-12T12:00:00Z');
    expect(await db.selectFrom('jobs').select(['status', 'eligibility']).where('id', '=', approved).executeTakeFirst()).toMatchObject({ status: 'live', eligibility: 'EMEA' });
  });
});

describe('titles that name a market outside Africa', () => {
  const board = { jobs: [[301, 'Account Executive - UK/Europe'], [302, 'Account Executive - EMEA'], [303, 'Head of Compliance (UAE)']].map(([id, title]) => ({ id, title, absolute_url: `https://boards.greenhouse.io/moniepoint/jobs/${id}`, first_published: '2026-12-11T11:00:00Z', location: { name: 'Remote - EMEA' }, content: '&lt;p&gt;You will look after customers every day.&lt;/p&gt;'.repeat(12) })) };
  const go = async (now: string) => runImport(db, { now: new Date(now), source: await source('greenhouse'), adapter: ADAPTERS.greenhouse!, ctx: ctx(fakeFetch({ 'https://boards-api.greenhouse.io/v1/boards/moniepoint/jobs': board })), company: await company('moniepoint') });
  const state = async () => db.selectFrom('jobs').select(['id', 'external_id', 'status', 'vet_note']).orderBy('external_id').execute();

  it('never come in, and live ones leave at once when the rules change', async () => {
    await go('2026-12-12T09:00:00Z');
    expect((await state()).map((r) => [r.external_id, r.status])).toEqual([['302', 'live']]);

    // Jobs that went live under older rules. Two had been approved: one before the rules changed, one after.
    const base = await db.selectFrom('jobs').selectAll().where('external_id', '=', '302').executeTakeFirstOrThrow();
    const add = async (n: number, title: string, location: string, text = 'You will look after customers every day.') => {
      const { id: _id, ...rest } = base;
      const r = await db.insertInto('jobs').values({ ...rest, external_id: `old-${n}`, title, location_text: location, description_text: text, dedupe_hash: String(n).padStart(64, '0') } as never).executeTakeFirstOrThrow();
      return String(r.insertId);
    };
    await add(1, 'Account Executive (ASEAN)', 'Remote, EMEA');
    await add(2, 'Platform Engineer', 'Remote, EMEA', 'What you bring\nLocated in EU region\nDeep Postgres knowledge');
    await add(3, 'Software Engineer', 'Remote - Americas | Remote - EMEA');
    const before = await add(4, 'Account Executive - UK', 'Remote - EMEA');
    const after = await add(5, 'Payroll Lead (France)', 'Remote - EMEA');
    await add(6, 'Payroll Specialist (France)', 'EMEA', 'This role requires you to be based within the EMEA region.');
    await db.insertInto('audit_log').values([
      { action: 'job.approve', target_type: 'job', target_id: before, created_at: new Date('2026-12-30T10:00:00Z') },
      { action: 'job.reopen', target_type: 'job', target_id: after },
    ]).execute();
    await db.deleteFrom('settings').where('key', '=', 'location_rules').execute();
    expect(await recheckLiveJobs(db)).toBe(4);
    const rows = await state();
    expect(rows.map((r) => `${r.external_id} ${r.status}`)).toEqual(['302 live', 'old-1 closed', 'old-2 closed', 'old-3 closed', 'old-4 closed', 'old-5 live', 'old-6 live']);
    expect(rows.find((r) => r.external_id === 'old-3')!.vet_note).toContain('Main location is outside Africa (americas)');
    // Once per rule change, not on every run.
    expect(await recheckLiveJobs(db)).toBe(0);
  });
});

describe('scam rules', () => {
  it('scores fees and chat apps high and normal ATS posts low', () => {
    expect(scoreScam({ title: 'Data entry', text: 'Pay a registration fee then message us on WhatsApp +234 801 111 2222', companyName: 'X', trusted: false }).score).toBeGreaterThanOrEqual(70);
    expect(scoreScam({ title: 'Backend Engineer', text: 'x'.repeat(300), companyName: 'Acme', trusted: true }).score).toBe(0);
  });
  it('spots outside-Africa restrictions', () => {
    expect(restrictedOutsideAfrica('You must be based in the United States.')).toBe(true);
    expect(restrictedOutsideAfrica('US citizens only')).toBe(true);
    expect(restrictedOutsideAfrica('We hire across Africa and Europe.')).toBe(false);
  });
  it('cleans HTML and fixes broken characters', () => {
    expect(sanitizeJobHtml('<p onclick="x()">Hi <script>alert(1)</script><img src=x></p><a href="javascript:alert(1)">x</a>')).toBe('<p>Hi </p><a rel="nofollow noopener ugc" target="_blank">x</a>');
    expect(fixMojibake('Youâ€™ll')).toBe('You’ll');
  });
});

describe('search and pages', () => {
  beforeEach(async () => {
    await runImport(db, { source: await source('greenhouse'), adapter: ADAPTERS.greenhouse!, ctx: ctx(fakeFetch({ 'https://boards-api.greenhouse.io': greenhouseBoard })), company: await company('moniepoint') });
    await runImport(db, { source: await source('himalayas'), adapter: ADAPTERS.himalayas!, ctx: ctx(fakeFetch({ 'https://himalayas.app': himalayasSearch })) });
  });

  it('shows a Nigerian visitor everything open to Nigeria and a Ghanaian visitor less', async () => {
    const ng = await searchJobs(db, searchJobsDefaults({ country: 'NG' }), 'NG');
    expect(ng.items.map((j) => j.title).sort()).toEqual(['Backend Engineer', 'Customer Support Specialist', 'Sales Lead', 'Site Reliability Engineer']);
    expect(ng.counts).toEqual({ open: 2, africa: 0, emea: 1, worldwide: 1 });
    const gh = await searchJobs(db, searchJobsDefaults({ country: 'GH' }), 'GH');
    expect(gh.items.map((j) => j.title).sort()).toEqual(['Backend Engineer', 'Site Reliability Engineer']);
    expect(ng.items.find((j) => j.title === 'Sales Lead')!.badge.label).toBe('Open to Nigeria');
  });

  it('filters by who can apply, keyword and on-site', async () => {
    const r = await searchJobs(db, searchJobsDefaults({ country: 'NG', who: ['worldwide'] }), 'NG');
    expect(r.items.map((j) => j.title)).toEqual(['Backend Engineer']);
    const k = await searchJobs(db, searchJobsDefaults({ country: 'NG', q: 'support' }), 'NG');
    expect(k.items.map((j) => j.title)).toEqual(['Customer Support Specialist']);
    const local = await searchJobs(db, searchJobsDefaults({ country: 'NG', workplace: 'onsite' }), 'NG');
    expect(local.items.map((j) => j.title)).toEqual(['Branch Operations Officer']);
    expect((await latestLocal(db, 'NG')).map((j) => j.title)).toEqual(['Branch Operations Officer']);
  });

  it('pages with a cursor without repeats', async () => {
    const p1 = await searchJobs(db, searchJobsDefaults({ country: 'NG', limit: 2 }), 'NG');
    expect(p1.items).toHaveLength(2);
    expect(p1.nextCursor).toBeTruthy();
    const p2 = await searchJobs(db, searchJobsDefaults({ country: 'NG', limit: 2, cursor: p1.nextCursor! }), 'NG');
    const ids = [...p1.items, ...p2.items].map((j) => j.id);
    expect(new Set(ids).size).toBe(4);
    expect(p2.nextCursor).toBeNull();
  });

  it('builds FULLTEXT queries and handles short words', () => {
    expect(toFulltext('React developer')).toEqual({ boolean: '+react* +developer*', short: [] });
    expect(toFulltext('QA lead')).toEqual({ boolean: '+lead*', short: ['qa'] });
  });

  it('loads a job page, counts apply clicks and gives hub figures', async () => {
    const row = await db.selectFrom('jobs').select('id').where('external_id', '=', '101').executeTakeFirstOrThrow();
    const job = await getJob(db, row.id, 'NG');
    expect(job).toMatchObject({ title: 'Customer Support Specialist', allowGoogleJobs: true, path: expect.stringMatching(/^\/job\/customer-support-specialist-at-moniepoint-/) });
    expect(await applyTarget(db, row.id)).toEqual({ url: 'https://boards.greenhouse.io/moniepoint/jobs/101' });
    const hub = await hubStats(db, 'NG');
    expect(hub).toMatchObject({ live: 4, country: { name: 'Nigeria' } });
    const himalayasJob = await db.selectFrom('jobs').select('id').where('title', '=', 'Backend Engineer').executeTakeFirstOrThrow();
    expect((await getJob(db, himalayasJob.id, 'NG'))!.allowGoogleJobs).toBe(false);
  });
});

describe('alerts', () => {
  it('confirms, sends a digest with new matches and unsubscribes', async () => {
    const mailer = new LogMailer(() => {});
    expect(await createAlert(db, mailer, 'https://korrectjobs.com', { email: 'ada@example.com', country: 'NG', q: '', workplace: 'remote', frequency: 'daily' })).toEqual({ status: 'sent' });
    const token = /token=([0-9a-f]{32})/.exec(mailer.sent[0]!.text)![1]!;
    expect(await confirmAlert(db, token)).toBeTruthy();
    await db.updateTable('alerts').set({ last_sent_at: new Date('2026-12-09T00:00:00Z') }).execute();
    await runImport(db, { source: await source('greenhouse'), adapter: ADAPTERS.greenhouse!, ctx: ctx(fakeFetch({ 'https://boards-api.greenhouse.io': greenhouseBoard })), company: await company('moniepoint') });
    const sent = await sendDigests(db, mailer, 'https://korrectjobs.com', new Date('2026-12-12T07:00:00Z'));
    expect(sent).toBe(1);
    expect(mailer.sent[1]!.subject).toMatch(/^2 new jobs/);
    expect(mailer.sent[1]!.headers?.['List-Unsubscribe']).toContain(token);
    expect(await unsubscribeAlert(db, token)).toBe(true);
  });

  it('sends the monthly report once per address on the 1st, and not when switched off', async () => {
    const mailer = new LogMailer(() => {});
    for (const [email, q] of [['bola@example.com', ''], ['bola@example.com', 'design'], ['chi@example.com', '']] as const) {
      await createAlert(db, mailer, 'https://korrectjobs.com', { email, country: 'NG', q, workplace: 'remote', frequency: 'weekly' });
    }
    await db.updateTable('alerts').set({ confirmed_at: new Date() }).where('email', 'in', ['bola@example.com', 'chi@example.com']).execute();
    await runImport(db, { source: await source('greenhouse'), adapter: ADAPTERS.greenhouse!, ctx: ctx(fakeFetch({ 'https://boards-api.greenhouse.io': greenhouseBoard })), company: await company('moniepoint') });
    const before = mailer.sent.length;
    expect(await sendMonthlyReport(db, mailer, 'https://korrectjobs.com', new Date('2026-12-02T07:00:00Z'))).toBe(0);
    expect(await sendMonthlyReport(db, mailer, 'https://korrectjobs.com', new Date('2027-01-01T07:00:00Z'))).toBe(2);
    const sent = mailer.sent.slice(before);
    expect(sent.map((m) => m.to).sort()).toEqual(['bola@example.com', 'chi@example.com']);
    expect(sent[0]!.subject).toBe('Your December 2026 remote jobs report for Nigeria');
    expect(sent[0]!.text).toMatch(/remote jobs are open to people in Nigeria on Korrect Jobs today/);
    expect(sent[0]!.headers?.['List-Unsubscribe']).toMatch(/unsubscribe\?token=/);
    expect(await sendMonthlyReport(db, mailer, 'https://korrectjobs.com', new Date('2027-01-01T09:00:00Z'))).toBe(0);
    await setMonthlyReport(db, false, 0 as unknown as number);
    expect(await sendMonthlyReport(db, mailer, 'https://korrectjobs.com', new Date('2027-02-01T07:00:00Z'))).toBe(0);
  });
});

describe('cities and logos', () => {
  it('finds the city in location text, whole words only', () => {
    expect(detectCity('Lagos, Nigeria')?.slug).toBe('lagos');
    expect(detectCity('Lekki Phase 1, Lagos State')?.slug).toBe('lagos');
    expect(detectCity('Sandton, South Africa')?.slug).toBe('johannesburg');
    expect(detectCity('Remote')).toBeUndefined();
    expect(detectCity('Ilagos street')).toBeUndefined();
  });

  it('lists on-site jobs in a city', async () => {
    await runImport(db, { source: await source('greenhouse'), adapter: ADAPTERS.greenhouse!, ctx: ctx(fakeFetch({ 'https://boards-api.greenhouse.io': greenhouseBoard })), company: await company('moniepoint') });
    const id = (await db.selectFrom('jobs').select('id').where('status', '=', 'live').executeTakeFirstOrThrow()).id;
    await db.updateTable('jobs').set({ workplace: 'ONSITE', eligibility: 'COUNTRIES', location_text: 'Ikeja, Lagos', city: null }).where('id', '=', id).execute();
    await db.insertInto('job_countries').values({ job_id: id, country_iso2: 'NG' }).ignore().execute();
    expect(await tagCities(db)).toBeGreaterThanOrEqual(1);
    const lagos = await cityJobs(db, cityBySlug('lagos')!);
    expect(lagos.items.map((j) => j.id)).toContain(id);
    expect((await cityJobs(db, cityBySlug('nairobi')!)).total).toBe(0);
  });

  it('saves real images, refuses SVG and other files, and falls back to the letter', async () => {
    const png = new Uint8Array(200);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script>' + ' '.repeat(100) + '</svg>');
    const [a, b] = await db.selectFrom('companies').select('id').orderBy('id').limit(2).execute();
    await db.updateTable('companies').set({ logo_url: null }).execute();
    await db.updateTable('companies').set({ logo_url: 'https://cdn.example.com/good.png', logo_file: null, logo_checked_at: null }).where('id', '=', a!.id).execute();
    await db.updateTable('companies').set({ logo_url: 'https://cdn.example.com/evil.svg', logo_file: null, logo_checked_at: null }).where('id', '=', b!.id).execute();
    const f = (async (u: string | URL | Request) => new Response(String(u).endsWith('.png') ? png : svg, { status: 200 })) as typeof fetch;
    const dir = mkdtempSync(join(tmpdir(), 'logos-'));
    const config = loadConfig({ DATABASE_URL: URL_, APP_SECRET: SECRET, LOGO_DIR: dir } as NodeJS.ProcessEnv);
    expect(await cacheLogos(db, config, f)).toEqual({ saved: 1, failed: 1 });
    const rows = await db.selectFrom('companies').select(['id', 'logo_url', 'logo_file', 'logo_checked_at']).where('id', 'in', [a!.id, b!.id]).orderBy('id').execute();
    expect(rows[0]!.logo_file).toMatch(new RegExp(`^${a!.id}-[0-9a-f]{10}\\.png$`));
    expect(readdirSync(dir)).toEqual([rows[0]!.logo_file]);
    expect(logoUrlOf(rows[0]!)).toBe(`/logos/${rows[0]!.logo_file}`);
    expect(logoUrlOf(rows[1]!)).toBeNull();
  });
});

describe('sign-in', () => {
  it('logs staff in with password and authenticator code, and locks after 5 failures', async () => {
    const { totpSecret } = await setStaffAccount(db, SECRET, 'owner@korrectjobs.com', 'a-long-staff-password', 'admin');
    expect(await staffLogin(db, SECRET, { email: 'owner@korrectjobs.com', password: 'a-long-staff-password' })).toEqual({ ok: false, reason: 'totp_required' });
    const ok = await staffLogin(db, SECRET, { email: 'owner@korrectjobs.com', password: 'a-long-staff-password', totp: totp(totpSecret) });
    expect(ok.ok).toBe(true);
    for (let i = 0; i < 5; i++) await staffLogin(db, SECRET, { email: 'owner@korrectjobs.com', password: 'wrong-password-123' });
    expect(await staffLogin(db, SECRET, { email: 'owner@korrectjobs.com', password: 'a-long-staff-password', totp: totp(totpSecret) })).toEqual({ ok: false, reason: 'locked' });
    expect(await staffLogin(db, SECRET, { email: 'nobody@korrectjobs.com', password: 'whatever-password' })).toEqual({ ok: false, reason: 'invalid' });
  });

  it('counts wrong authenticator codes toward the lock and accepts each code once', async () => {
    const { totpSecret } = await setStaffAccount(db, SECRET, 'editor@korrectjobs.com', 'a-long-staff-password', 'editor');
    const login = (code: string) => staffLogin(db, SECRET, { email: 'editor@korrectjobs.com', password: 'a-long-staff-password', totp: code });
    const code = totp(totpSecret);
    expect((await login(code)).ok).toBe(true);
    // The same code again, even within its 30 seconds, is refused.
    expect(await login(code)).toEqual({ ok: false, reason: 'invalid' });
    for (let i = 0; i < 4; i++) expect(await login('000000')).toEqual({ ok: false, reason: 'invalid' });
    // Five wrong codes (the reused one included) lock the account, even with the right password.
    expect(await login(totp(totpSecret, Date.now() + 30_000))).toEqual({ ok: false, reason: 'locked' });
  });

  it('marks only staff sign-in sessions as staff', async () => {
    const u = await db.insertInto('users').values({ email: 'flag@korrectjobs.com', role: 'admin' }).executeTakeFirstOrThrow();
    const link = await createSession(db, Number(u.insertId), 'ua');
    const staff = await createSession(db, Number(u.insertId), 'ua', true);
    expect(await getSessionUser(db, link.token)).toMatchObject({ role: 'admin', staff: false });
    expect(await getSessionUser(db, staff.token)).toMatchObject({ role: 'admin', staff: true });
  });

  it('stores only a hash of the session and uses login links once', async () => {
    const u = await db.insertInto('users').values({ email: 'seeker@example.com' }).executeTakeFirstOrThrow();
    const s = await createSession(db, Number(u.insertId), 'ua');
    expect(await getSessionUser(db, s.token)).toMatchObject({ email: 'seeker@example.com' });
    const stored = await db.selectFrom('sessions').select('id_hash').executeTakeFirstOrThrow();
    expect(stored.id_hash).not.toBe(s.token);
    const t = await createLoginToken(db, 'seeker@example.com', 'login');
    expect(await consumeLoginToken(db, t, 'login')).toMatchObject({ email: 'seeker@example.com' });
    expect(await consumeLoginToken(db, t, 'login')).toBeNull();
  });
});

describe('queue, moderation, reports, employers and worker', () => {
  it('claims each task once and retries failures', async () => {
    await enqueue(db, 't', { a: 1 });
    const [a] = await claimTasks(db, 'w1');
    expect(await claimTasks(db, 'w2')).toHaveLength(0);
    await failTask(db, a!, 'boom');
    const row = await db.selectFrom('tasks').selectAll().executeTakeFirstOrThrow();
    expect(row).toMatchObject({ status: 'queued', attempts: 1, last_error: 'boom' });
    await completeTask(db, a!.id);
  });

  it('lets an employer post, confirm by email and wait for review; a moderator approves', async () => {
    const mailer = new LogMailer(() => {});
    const r = await submitEmployerJob(db, mailer, 'https://korrectjobs.com', {
      title: 'Customer Support Agent', companyName: 'Harbourline', companyWebsite: 'https://harbourline.example', contactEmail: 'hr@harbourline.example',
      workplace: 'REMOTE', who: 'COUNTRIES', countries: ['NG', 'GH'], city: '', employmentType: 'full_time', category: 'customer-support',
      description: 'Answer customer questions by chat and email.\n\n'.repeat(8), applyUrl: 'https://harbourline.example/apply', applyEmail: undefined,
      salaryMin: undefined, salaryMax: undefined, salaryCurrency: undefined, salaryPeriod: undefined,
    });
    expect(r.status).toBe('check_email');
    const token = /token=([A-Za-z0-9_-]+)/.exec(mailer.sent[0]!.text)![1]!;
    expect(await verifyEmployerJob(db, token)).toEqual({ jobId: r.jobId, status: 'in_review' });
    const queue = await moderationQueue(db);
    expect(queue.map((q) => q.id)).toContain(r.jobId);
    const staff = await db.insertInto('users').values({ email: 'mod@korrectjobs.com', role: 'moderator' }).executeTakeFirstOrThrow();
    expect(await approveJob(db, r.jobId, Number(staff.insertId))).toBe(true);
    const job = await db.selectFrom('jobs').select(['status']).where('id', '=', r.jobId).executeTakeFirstOrThrow();
    expect(job.status).toBe('live');
  });

  it('sends a post under a verified company to review unless the poster is on the company domain', async () => {
    await db.insertInto('companies').values({ slug: 'tidewater', name: 'Tidewater', website: 'https://www.tidewater.example', ats_enabled: 0, verified_at: new Date() }).execute();
    const post = async (contactEmail: string) => {
      const mailer = new LogMailer(() => {});
      const r = await submitEmployerJob(db, mailer, 'https://korrectjobs.com', {
        title: `Support Agent ${contactEmail}`, companyName: 'Tidewater', companyWebsite: 'https://tidewater-jobs.example', contactEmail,
        workplace: 'REMOTE', who: 'AFRICA', countries: [], city: '', employmentType: 'full_time', category: 'customer-support',
        description: 'Answer customer questions by chat and email.\n\n'.repeat(8), applyUrl: 'https://tidewater-jobs.example/apply', applyEmail: undefined,
        salaryMin: undefined, salaryMax: undefined, salaryCurrency: undefined, salaryPeriod: undefined,
      });
      return verifyEmployerJob(db, /token=([A-Za-z0-9_-]+)/.exec(mailer.sent[0]!.text)![1]!);
    };
    expect((await post('stranger@gmail.com'))?.status).toBe('in_review');
    expect((await post('jobs@tidewater-jobs.example'))?.status).toBe('in_review');
    expect((await post('hr@tidewater.example'))?.status).toBe('live');
  });

  it('matches a poster email to the company website', () => {
    expect(emailMatchesWebsite('hr@acme.com', 'https://www.acme.com')).toBe(true);
    expect(emailMatchesWebsite('hr@acme.com', 'https://careers.acme.com/jobs')).toBe(true);
    expect(emailMatchesWebsite('hr@mail.acme.com', 'acme.com')).toBe(true);
    expect(emailMatchesWebsite('hr@gmail.com', 'https://acme.com')).toBe(false);
    expect(emailMatchesWebsite('hr@notacme.com', 'https://acme.com')).toBe(false);
    expect(emailMatchesWebsite('hr@acme.com', null)).toBe(false);
    expect(emailMatchesWebsite('hr@acme.com', 'javascript:alert(1)')).toBe(false);
  });

  it('never sends an applicant to a script or data address', async () => {
    await runImport(db, { source: await source('greenhouse'), adapter: ADAPTERS.greenhouse!, ctx: ctx(fakeFetch({ 'https://boards-api.greenhouse.io': greenhouseBoard })), company: await company('moniepoint') });
    const job = await db.selectFrom('jobs').select('id').where('external_id', '=', '101').executeTakeFirstOrThrow();
    await db.updateTable('jobs').set({ status: 'live' }).where('id', '=', job.id).execute();
    const before = await db.selectFrom('jobs').select(['apply_url', 'source_url']).where('id', '=', job.id).executeTakeFirstOrThrow();
    await db.updateTable('jobs').set({ apply_url: 'javascript:alert(1)', source_url: 'https://example.com/job' }).where('id', '=', job.id).execute();
    expect(await applyTarget(db, job.id)).toEqual({ url: 'https://example.com/job' });
    await db.updateTable('jobs').set({ apply_url: 'data:text/html,hi', source_url: null }).where('id', '=', job.id).execute();
    expect(await applyTarget(db, job.id)).toBeNull();
    await db.updateTable('jobs').set(before).where('id', '=', job.id).execute();
  });

  it('hides a job after three scam reports from different people and rate-limits one person', async () => {
    await runImport(db, { source: await source('greenhouse'), adapter: ADAPTERS.greenhouse!, ctx: ctx(fakeFetch({ 'https://boards-api.greenhouse.io': greenhouseBoard })), company: await company('moniepoint') });
    const job = await db.selectFrom('jobs').select('id').where('external_id', '=', '101').executeTakeFirstOrThrow();
    for (const ip of ['1.1.1.1', '2.2.2.2', '3.3.3.3']) expect(await createReport(db, job.id, { reason: 'scam', detail: '' }, ip, SECRET)).toBe('ok');
    expect((await db.selectFrom('jobs').select('status').where('id', '=', job.id).executeTakeFirstOrThrow()).status).toBe('pending');
    for (let i = 0; i < 4; i++) await createReport(db, job.id, { reason: 'other', detail: '' }, '1.1.1.1', SECRET);
    expect(await createReport(db, job.id, { reason: 'other', detail: '' }, '1.1.1.1', SECRET)).toBe('rate_limited');
  });

  it('runs the worker: schedules due imports, runs them, and never overlaps', async () => {
    await db.updateTable('sources').set({ enabled: 0 }).execute();
    await db.updateTable('sources').set({ enabled: 1, last_run_at: null }).where('slug', 'in', ['greenhouse', 'remoteok']).execute();
    await db.updateTable('companies').set({ ats_enabled: 0 }).where('slug', '!=', 'moniepoint').execute();
    const config = loadConfig({ DATABASE_URL: URL_, APP_SECRET: SECRET, APP_ENV: 'local' } as NodeJS.ProcessEnv);
    const f = fakeFetch({ 'https://boards-api.greenhouse.io': greenhouseBoard, 'https://remoteok.com/api': remoteOkFeed });
    const res = await runWorker({ db, config, mailer: new LogMailer(() => {}), fetch: f, log: () => {}, now: new Date('2026-12-12T03:00:00Z') });
    expect(res.ran).toBeGreaterThanOrEqual(2);
    const live = await db.selectFrom('jobs').select(sql<number>`COUNT(*)`.as('n')).where('status', '=', 'live').executeTakeFirstOrThrow();
    expect(Number(live.n)).toBe(4);
    await db.updateTable('sources').set({ enabled: 1 }).execute();
    await db.updateTable('companies').set({ ats_enabled: 1 }).execute();
  });
});

describe('system status', () => {
  it('reports a stalled worker until the worker runs, then a healthy one', async () => {
    const { systemStatus } = await import('./status.js');
    await db.deleteFrom('settings').execute();
    await db.deleteFrom('import_runs').execute();
    const before = await systemStatus(db, new Date());
    expect(before.workerStale).toBe(true);
    expect(before.ok).toBe(false);
    await db.updateTable('sources').set({ enabled: 0 }).execute();
    await db.updateTable('sources').set({ enabled: 1, last_run_at: null }).where('slug', '=', 'greenhouse').execute();
    await db.updateTable('companies').set({ ats_enabled: 0 }).where('slug', '!=', 'moniepoint').execute();
    const config = loadConfig({ DATABASE_URL: URL_, APP_SECRET: SECRET, APP_ENV: 'local' } as NodeJS.ProcessEnv);
    await runWorker({ db, config, mailer: new LogMailer(() => {}), fetch: fakeFetch({ 'https://boards-api.greenhouse.io': greenhouseBoard }), log: () => {} });
    const after = await systemStatus(db, new Date());
    expect(after).toMatchObject({ ok: true, workerStale: false, liveJobs: 3 });
    expect(after.sources).toEqual([expect.objectContaining({ slug: 'greenhouse', stale: false })]);
    const later = await systemStatus(db, new Date(Date.now() + 25 * 60_000));
    expect(later.workerStale).toBe(true);
    // Company-board sources with no companies never run, so they must not count as stale.
    await db.updateTable('sources').set({ enabled: 1 }).where('slug', 'in', ['greenhouse', 'lever']).execute();
    const muchLater = await systemStatus(db, new Date(Date.now() + 2 * 86_400_000));
    expect(muchLater.sources.map((s) => s.slug)).toEqual(['greenhouse']);
    await db.updateTable('sources').set({ enabled: 1 }).execute();
    await db.updateTable('companies').set({ ats_enabled: 1 }).execute();
  });
});

describe('IndexNow', () => {
  it('sends new job pages once from production and remembers where it stopped', async () => {
    await runImport(db, { source: await source('remoteok'), adapter: ADAPTERS.remoteok!, ctx: ctx(fakeFetch({ 'https://remoteok.com/api': remoteOkFeed })) });
    const prod = loadConfig({ DATABASE_URL: URL_, APP_SECRET: SECRET, APP_ENV: 'production', PUBLIC_URL: 'https://korrectjobs.com' } as NodeJS.ProcessEnv);
    const bodies: { urlList: string[]; key: string; keyLocation: string }[] = [];
    const f = (async (_u: string | URL | Request, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      return new Response('', { status: 202 });
    }) as typeof fetch;
    const first = await pingIndexNow(db, prod, f);
    expect(first.sent).toBe(1);
    expect(bodies[0]!.urlList[0]).toMatch(/^https:\/\/korrectjobs\.com\/job\//);
    expect(bodies[0]!.keyLocation).toBe('https://korrectjobs.com/indexnow.txt');
    expect(bodies[0]!.key).toBe(indexNowKey(prod));
    expect((await pingIndexNow(db, prod, f)).sent).toBe(0);
    const staging = loadConfig({ DATABASE_URL: URL_, APP_SECRET: SECRET, APP_ENV: 'staging' } as NodeJS.ProcessEnv);
    expect((await pingIndexNow(db, staging, f)).skipped).toBe('not production');
  });
});

describe('settings values', () => {
  it('reads JSON columns whether the driver decoded them or not', async () => {
    const { parseJsonValue } = await import('./worker.js');
    expect(parseJsonValue('2026-12-12')).toBe('2026-12-12');
    expect(parseJsonValue('"2026-12-12"')).toBe('2026-12-12');
    expect(parseJsonValue('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonValue({ a: 1 })).toEqual({ a: 1 });
    expect(parseJsonValue(null)).toBeNull();
  });

  it('runs the daily step twice in a row without failing', async () => {
    const config = loadConfig({ DATABASE_URL: URL_, APP_SECRET: SECRET, APP_ENV: 'local' } as NodeJS.ProcessEnv);
    await db.updateTable('sources').set({ enabled: 0 }).execute();
    const deps = { db, config, mailer: new LogMailer(() => {}), fetch: fakeFetch({}), log: () => {}, now: new Date('2026-12-14T07:00:00Z') };
    await expect(runWorker(deps)).resolves.toMatchObject({ ran: 0 });
    await expect(runWorker(deps)).resolves.toMatchObject({ ran: 0 });
    await db.updateTable('sources').set({ enabled: 1 }).execute();
  });
});
