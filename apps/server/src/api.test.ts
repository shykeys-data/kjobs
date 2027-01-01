import 'reflect-metadata';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Fixture dates from December 2026 move with the calendar, because imports skip jobs past their age limit. */
const DRIFT_MS = Math.max(0, Math.floor((Date.now() - Date.UTC(2027, 0, 1)) / 86_400_000)) * 86_400_000;
const recent = (s: string): string => new Date(Date.parse(s) + DRIFT_MS).toISOString();
const LOGOS = mkdtempSync(join(tmpdir(), 'kj-logos-'));
import type { INestApplication } from '@nestjs/common';
import { createDb, runMigrations, seedReferenceData, sql, type Database } from '@kjobs/db';
import { ADAPTERS, LogMailer, createLoginToken, createSession, inviteStaff, loadConfig, runImport, setStaffAccount, totp } from '@kjobs/core';
import { createApp } from './app.js';
import { mountWeb } from './web.js';
import { RateLimiter } from './http/rate-limit.js';

const URL_ = process.env.TEST_DATABASE_URL ?? 'mysql://kjobs:kjobs-local-pass@127.0.0.1:3306/kjobs_test';
const SECRET = 'test-secret-test-secret-test-secret-123';
const ORIGIN = 'https://staging.korrectjobs.com';
let db: Database;
let app: INestApplication;
let mailer: LogMailer;
let http: ReturnType<typeof request>;

const board = {
  jobs: [
    { id: 201, title: 'Customer Support Specialist', absolute_url: 'https://boards.greenhouse.io/moniepoint/jobs/201', first_published: recent('2026-12-10T09:00:00Z'), location: { name: 'Remote, Nigeria' }, content: '&lt;p&gt;Help customers by chat and email across our markets.&lt;/p&gt;'.repeat(5) },
    { id: 202, title: 'Site Reliability Engineer', absolute_url: 'https://boards.greenhouse.io/moniepoint/jobs/202', first_published: recent('2026-12-11T09:00:00Z'), location: { name: 'Remote - EMEA' }, content: '&lt;p&gt;Keep the platform running well for millions of people.&lt;/p&gt;'.repeat(5) },
  ],
};
const fakeFetch = (async () => new Response(JSON.stringify(board), { status: 200 })) as unknown as typeof fetch;

beforeAll(async () => {
  db = createDb({ url: URL_, connectionLimit: 3 });
  await sql`SET FOREIGN_KEY_CHECKS = 0`.execute(db);
  const tables = await sql<{ t: string }>`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE()`.execute(db);
  for (const { t } of tables.rows) await sql.raw(`DROP TABLE \`${t}\``).execute(db);
  await sql`SET FOREIGN_KEY_CHECKS = 1`.execute(db);
  await runMigrations(db, undefined, () => {});
  await seedReferenceData(db);
  const source = await db.selectFrom('sources').selectAll().where('slug', '=', 'greenhouse').executeTakeFirstOrThrow();
  const company = await db.selectFrom('companies').selectAll().where('slug', '=', 'moniepoint').executeTakeFirstOrThrow();
  await runImport(db, { source, adapter: ADAPTERS.greenhouse!, company, ctx: { userAgent: 't', fetch: fakeFetch, log: () => {} } });
  mailer = new LogMailer(() => {});
  const config = loadConfig({ DATABASE_URL: URL_, APP_SECRET: SECRET, APP_ENV: 'staging', PUBLIC_URL: ORIGIN } as NodeJS.ProcessEnv);
  app = await createApp({ db, config, mailer, limiter: new RateLimiter() });
  await app.init();
  http = request(app.getHttpServer());
});

afterAll(async () => {
  await app?.close();
  await db?.destroy();
});

beforeEach(() => {
  mailer.sent.length = 0;
});

async function jobPath(externalId: string): Promise<string> {
  const r = await http.get('/api/jobs?country=NG');
  const job = r.body.items.find((j: { applyUrl?: string; path: string; title: string }) => j.path.length > 0 && (externalId === '201' ? j.title.startsWith('Customer') : j.title.startsWith('Site')));
  return job.path.replace('/job/', '');
}

describe('public API', () => {
  it('reports health with no caching', async () => {
    const r = await http.get('/api/health').expect(200);
    expect(r.body).toMatchObject({ status: 'ok', env: 'staging' });
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['content-security-policy']).toContain("frame-ancestors 'none'");
  });

  it('searches by the visitor country, with badges and counts', async () => {
    const r = await http.get('/api/jobs?country=NG').expect(200);
    expect(r.body.items.map((j: { title: string }) => j.title).sort()).toEqual(['Customer Support Specialist', 'Site Reliability Engineer']);
    const gh = await http.get('/api/jobs?country=GH').expect(200);
    // A Cloudflare country header sent from outside Cloudflare is ignored (falls back to Nigeria).
    const fake = await http.get('/api/jobs').set('CF-IPCountry', 'GH').expect(200);
    expect(fake.body.items).toHaveLength(2);
    expect(gh.body.items.map((j: { title: string }) => j.title)).toEqual(['Site Reliability Engineer']);
  });

  it('rejects bad filters with RFC 9457 problem details', async () => {
    const r = await http.get('/api/jobs?limit=500&workplace=moon').expect(422);
    expect(r.headers['content-type']).toContain('application/problem+json');
    expect(r.body).toMatchObject({ type: 'https://korrectjobs.com/problems/validation-error', status: 422, instance: '/api/jobs' });
    expect(r.body.errors.map((e: { field: string }) => e.field).sort()).toEqual(['limit', 'workplace']);
  });

  it('shows a job, redirects apply clicks and 404s unknown jobs', async () => {
    const slug = await jobPath('201');
    const job = await http.get(`/api/jobs/${slug}`).expect(200);
    expect(job.body).toMatchObject({ title: 'Customer Support Specialist', status: 'live' });
    const go = await http.get(`/api/jobs/${slug}/apply`).expect(302);
    expect(go.headers.location).toBe('https://boards.greenhouse.io/moniepoint/jobs/201');
    const r = await http.get('/api/jobs/nothing-here-zzzzzz').expect(404);
    expect(r.body.type).toBe('https://korrectjobs.com/problems/not-found');
  });

  it('hides pending jobs and answers 410 for closed ones', async () => {
    const slug = await jobPath('202');
    await db.updateTable('jobs').set({ status: 'pending' }).where('external_id', '=', '202').execute();
    await http.get(`/api/jobs/${slug}`).expect(404);
    await db.updateTable('jobs').set({ status: 'closed', closed_at: new Date() }).where('external_id', '=', '202').execute();
    const r = await http.get(`/api/jobs/${slug}`).expect(410);
    expect(r.body.title).toBe('This job has closed');
    await db.updateTable('jobs').set({ status: 'live', closed_at: null }).where('external_id', '=', '202').execute();
  });

  it('serves a country hub', async () => {
    const r = await http.get('/api/countries/ng').expect(200);
    expect(r.body).toMatchObject({ live: 2, country: { name: 'Nigeria' } });
    await http.get('/api/countries/fr').expect(404);
  });
});

describe('writes', () => {
  it('blocks cross-site POSTs', async () => {
    await http.post('/api/alerts').set('Origin', 'https://evil.example').send({ email: 'a@example.com' }).expect(403);
  });

  it('creates an alert and sends a confirm email; rate limits after 5 an hour', async () => {
    const body = { email: 'ada@example.com', country: 'NG', q: 'support', workplace: 'remote', frequency: 'daily' };
    await http.post('/api/alerts').set('Origin', ORIGIN).send(body).expect(202);
    expect(mailer.sent[0]!.to).toBe('ada@example.com');
    const token = /token=([0-9a-f]{32})/.exec(mailer.sent[0]!.text)![1];
    await http.post('/api/alerts/confirm').set('Origin', ORIGIN).send({ token }).expect(201);
    for (let i = 0; i < 4; i++) await http.post('/api/alerts').set('Origin', ORIGIN).send({ ...body, q: `q${i}` });
    const r = await http.post('/api/alerts').set('Origin', ORIGIN).send({ ...body, q: 'one more' }).expect(429);
    expect(Number(r.headers['retry-after'])).toBeGreaterThan(0);
    await http.post(`/api/alerts/unsubscribe?token=${token}`).expect(201);
  });

  it('signs in by email link, sets an httpOnly cookie and signs out', async () => {
    await http.post('/api/auth/magic-link').set('Origin', ORIGIN).send({ email: 'Seeker@Example.com' }).expect(202);
    const token = /token=([A-Za-z0-9_-]+)/.exec(mailer.sent[0]!.text)![1];
    const v = await http.post('/api/auth/verify').set('Origin', ORIGIN).send({ token }).expect(201);
    const cookie = v.headers['set-cookie']![0]!;
    expect(cookie).toMatch(/^kj_s=.+HttpOnly.+Secure.+SameSite=Lax/);
    const me = await http.get('/api/auth/me').set('Cookie', cookie.split(';')[0]!).expect(200);
    expect(me.body.user).toEqual({ email: 'seeker@example.com', role: 'seeker' });
    await http.post('/api/auth/verify').set('Origin', ORIGIN).send({ token }).expect(401);
    await http.post('/api/auth/logout').set('Origin', ORIGIN).set('Cookie', cookie.split(';')[0]!).expect(204);
    const after = await http.get('/api/auth/me').set('Cookie', cookie.split(';')[0]!).expect(200);
    expect(after.body.user).toBeNull();
  });
});

describe('staff and admin', () => {
  it('keeps admin routes closed to visitors and seekers', async () => {
    await http.get('/api/admin/queue').expect(401);
  });

  it('never opens the back office from an emailed sign-in link', async () => {
    await setStaffAccount(db, SECRET, 'linkstaff@korrectjobs.com', 'a-long-staff-password', 'admin');
    // Staff addresses get the same answer but no link.
    await http.post('/api/auth/magic-link').set('Origin', ORIGIN).send({ email: 'linkstaff@korrectjobs.com' }).expect(202);
    expect(mailer.sent).toHaveLength(0);
    // A link made before the address became staff is refused.
    const token = await createLoginToken(db, 'linkstaff@korrectjobs.com', 'login');
    await http.post('/api/auth/verify').set('Origin', ORIGIN).send({ token }).expect(401);
    // A session that didn't come from staff sign-in can't reach admin routes, whatever the role.
    const u = await db.selectFrom('users').select('id').where('email', '=', 'linkstaff@korrectjobs.com').executeTakeFirstOrThrow();
    const s = await createSession(db, u.id, 'ua');
    await http.get('/api/admin/queue').set('Cookie', `kj_s=${s.token}`).expect(401);
  });

  it('refuses script and data addresses in a job post', async () => {
    const post = { title: 'Support Agent', companyName: 'Scriptco', companyWebsite: 'https://scriptco.example', contactEmail: 'hr@scriptco.example', workplace: 'REMOTE', who: 'AFRICA', employmentType: 'full_time', category: 'customer-support', description: 'Help customers by chat and email every day. '.repeat(6) };
    await http.post('/api/employer/jobs').set('Origin', ORIGIN).send({ ...post, applyUrl: 'javascript:alert(1)' }).expect(422);
    await http.post('/api/employer/jobs').set('Origin', ORIGIN).send({ ...post, applyUrl: 'data:text/html,hi' }).expect(422);
    await http.post('/api/employer/jobs').set('Origin', ORIGIN).send({ ...post, companyWebsite: 'javascript:alert(1)', applyUrl: 'https://scriptco.example/apply' }).expect(422);
  });

  it('lets staff sign in with a code and approve a job', async () => {
    const { totpSecret } = await setStaffAccount(db, SECRET, 'mod@korrectjobs.com', 'a-long-staff-password', 'moderator');
    const first = await http.post('/api/staff/login').set('Origin', ORIGIN).send({ email: 'mod@korrectjobs.com', password: 'a-long-staff-password' }).expect(201);
    expect(first.body.status).toBe('totp_required');
    await http.post('/api/staff/login').set('Origin', ORIGIN).send({ email: 'mod@korrectjobs.com', password: 'wrong-password-1', totp: '000000' }).expect(401);
    const ok = await http.post('/api/staff/login').set('Origin', ORIGIN).send({ email: 'mod@korrectjobs.com', password: 'a-long-staff-password', totp: totp(totpSecret) }).expect(201);
    const cookie = ok.headers['set-cookie']![0]!.split(';')[0]!;
    await db.updateTable('jobs').set({ status: 'pending' }).where('external_id', '=', '201').execute();
    const q = await http.get('/api/admin/queue').set('Cookie', cookie).expect(200);
    const id = q.body.items[0].id;
    await http.post(`/api/admin/jobs/${id}/approve`).set('Origin', ORIGIN).set('Cookie', cookie).send({}).expect(201);
    const row = await db.selectFrom('jobs').select('status').where('id', '=', id).executeTakeFirstOrThrow();
    expect(row.status).toBe('live');
    const log = await db.selectFrom('audit_log').select('action').execute();
    expect(log.map((l) => l.action)).toEqual(expect.arrayContaining(['staff.login']));
  });

  it('sets up an admin from an emailed invite and manages company feeds', async () => {
    const config = loadConfig({ DATABASE_URL: URL_, APP_SECRET: SECRET, APP_ENV: 'staging', PUBLIC_URL: ORIGIN, ADMIN_PATH: 'desk-test1' } as NodeJS.ProcessEnv);
    await inviteStaff(db, mailer, ORIGIN, config.ADMIN_PATH, 'owner@korrectjobs.com');
    const mail = mailer.sent.at(-1)!;
    expect(mail.to).toBe('owner@korrectjobs.com');
    const token = /#setup=([A-Za-z0-9_-]{43})/.exec(mail.text)![1]!;

    await http.post('/api/staff/setup').set('Origin', ORIGIN).send({ token, password: 'short' }).expect(422);
    const setup = await http.post('/api/staff/setup').set('Origin', ORIGIN).send({ token, password: 'owner-long-password' }).expect(201);
    expect(setup.body.qrSvg).toContain('<svg');
    // The link works once.
    await http.post('/api/staff/setup').set('Origin', ORIGIN).send({ token, password: 'owner-long-password' }).expect(404);

    const ok = await http
      .post('/api/staff/login')
      .set('Origin', ORIGIN)
      .send({ email: 'owner@korrectjobs.com', password: 'owner-long-password', totp: totp(setup.body.totpSecret) })
      .expect(201);
    const cookie = ok.headers['set-cookie']![0]!.split(';')[0]!;
    await http.post('/api/admin/companies').set('Origin', ORIGIN).set('Cookie', cookie).send({ name: 'Test Feed Co', website: '', atsType: 'ashby', atsToken: 'test-feed' }).expect(201);
    const list = await http.get('/api/admin/companies').set('Cookie', cookie).expect(200);
    const added = list.body.items.find((c: { name: string }) => c.name === 'Test Feed Co');
    expect(added).toMatchObject({ ats_type: 'ashby', ats_enabled: false });
    await http.post(`/api/admin/companies/${added.id}/feed`).set('Origin', ORIGIN).set('Cookie', cookie).send({ enabled: true }).expect(204);
    const row = await db.selectFrom('companies').select('ats_enabled').where('id', '=', added.id).executeTakeFirstOrThrow();
    expect(row.ats_enabled).toBe(1);
  });

  async function signIn(email: string, role: 'owner' | 'admin' | 'moderator' | 'editor' | 'viewer'): Promise<string> {
    const { totpSecret } = await setStaffAccount(db, SECRET, email, 'a-long-staff-password', role);
    const ok = await http.post('/api/staff/login').set('Origin', ORIGIN).send({ email, password: 'a-long-staff-password', totp: totp(totpSecret) }).expect(201);
    return ok.headers['set-cookie']![0]!.split(';')[0]!;
  }

  it('gives each role only its own powers, and never caches admin answers', async () => {
    const boss = await signIn('boss@korrectjobs.com', 'owner');
    const me = await http.get('/api/admin/me').set('Cookie', boss).expect(200);
    expect(me.headers['cache-control']).toBe('private, no-store');
    expect(me.body).toMatchObject({ role: 'owner', grantable: ['owner', 'admin', 'moderator', 'editor', 'viewer'] });

    // Staging sends no email, so the invite link comes back to the owner.
    const inv = await http.post('/api/admin/team/invite').set('Origin', ORIGIN).set('Cookie', boss).send({ email: 'helper@example.com', role: 'moderator' }).expect(201);
    expect(inv.body.status).toBe('link');
    const token = /#setup=([A-Za-z0-9_-]{43})/.exec(inv.body.link)![1]!;
    const setup = await http.post('/api/staff/setup').set('Origin', ORIGIN).send({ token, password: 'helper-long-password' }).expect(201);
    const login = await http.post('/api/staff/login').set('Origin', ORIGIN).send({ email: 'helper@example.com', password: 'helper-long-password', totp: totp(setup.body.totpSecret) }).expect(201);
    const mod = login.headers['set-cookie']![0]!.split(';')[0]!;
    const helper = await db.selectFrom('users').select(['id', 'role', 'invited_by']).where('email', '=', 'helper@example.com').executeTakeFirstOrThrow();
    expect(helper.role).toBe('moderator');

    // A moderator rejects; the job leaves the queue at once; rejecting twice is fine.
    await db.updateTable('jobs').set({ status: 'pending' }).where('external_id', '=', '201').execute();
    const q = await http.get('/api/admin/queue').set('Cookie', mod).expect(200);
    const id = q.body.items[0].id;
    await http.post(`/api/admin/jobs/${id}/reject`).set('Origin', ORIGIN).set('Cookie', mod).send({ reason: 'Not a real job post' }).expect(201);
    await http.post(`/api/admin/jobs/${id}/reject`).set('Origin', ORIGIN).set('Cookie', mod).send({ reason: 'Not a real job post' }).expect(201);
    const after = await http.get('/api/admin/queue').set('Cookie', mod).expect(200);
    expect(after.body.items.map((i: { id: number }) => i.id)).not.toContain(id);
    // ...but cannot manage the team or switch sources.
    await http.post('/api/admin/team/invite').set('Origin', ORIGIN).set('Cookie', mod).send({ email: 'x@example.com', role: 'viewer' }).expect(403);
    await http.get('/api/admin/audit').set('Cookie', mod).expect(403);

    // A viewer sees everything and changes nothing.
    const viewer = await signIn('look@korrectjobs.com', 'viewer');
    await http.get('/api/admin/jobs?status=all').set('Cookie', viewer).expect(200);
    await http.post(`/api/admin/jobs/${id}/reopen`).set('Origin', ORIGIN).set('Cookie', viewer).send({}).expect(403);

    // An admin cannot make owners or touch them.
    const adm = await signIn('ops@korrectjobs.com', 'admin');
    await http.post('/api/admin/team/invite').set('Origin', ORIGIN).set('Cookie', adm).send({ email: 'y@example.com', role: 'owner' }).expect(403);
    const bossId = (await db.selectFrom('users').select('id').where('email', '=', 'boss@korrectjobs.com').executeTakeFirstOrThrow()).id;
    await http.post(`/api/admin/team/${bossId}/remove`).set('Origin', ORIGIN).set('Cookie', adm).send({}).expect(403);

    // Owners edit and reopen jobs, change roles and remove people, who are signed out at once.
    await http.post(`/api/admin/jobs/${id}`).set('Origin', ORIGIN).set('Cookie', boss).send({ title: 'Customer Support Specialist (edited)', eligibility: 'COUNTRIES', countries: ['NG', 'GH'] }).expect(201);
    await http.post(`/api/admin/jobs/${id}/reopen`).set('Origin', ORIGIN).set('Cookie', boss).send({}).expect(201);
    const edited = await db.selectFrom('jobs').select(['title', 'status']).where('id', '=', id).executeTakeFirstOrThrow();
    expect(edited).toEqual({ title: 'Customer Support Specialist (edited)', status: 'live' });
    await http.post(`/api/admin/team/${helper.id}/role`).set('Origin', ORIGIN).set('Cookie', boss).send({ role: 'editor' }).expect(204);
    await http.post(`/api/admin/team/${helper.id}/remove`).set('Origin', ORIGIN).set('Cookie', boss).send({}).expect(204);
    await http.get('/api/admin/me').set('Cookie', mod).expect(401);
    await http.post(`/api/admin/team/${bossId}/remove`).set('Origin', ORIGIN).set('Cookie', boss).send({}).expect(403);

    const audit = await http.get('/api/admin/audit').set('Cookie', boss).expect(200);
    expect(audit.body.items.map((a: { action: string }) => a.action)).toEqual(expect.arrayContaining(['staff.invite', 'job.reject', 'job.edit', 'job.reopen', 'staff.role', 'staff.remove']));
    for (const path of ['/api/admin/overview', '/api/admin/runs', '/api/admin/alerts', '/api/admin/team']) await http.get(path).set('Cookie', boss).expect(200);
  });
});

describe('staging safety', () => {
  it('tells search engines not to index staging', async () => {
    const r = await http.get('/api/health').expect(200);
    expect(r.headers['x-robots-tag']).toBe('noindex, nofollow');
  });
});

describe('deep health', () => {
  it('reports degraded until the importer has run', async () => {
    await db.deleteFrom('settings').execute();
    const r = await http.get('/api/health/deep').expect(503);
    expect(r.body).toMatchObject({ status: 'degraded', workerStale: true });
    expect(r.headers['cache-control']).toBe('no-store');
  });
});

describe('Google tags on production', () => {
  let web: INestApplication;
  let page: ReturnType<typeof request>;
  beforeAll(async () => {
    const config = loadConfig({ DATABASE_URL: URL_, APP_SECRET: SECRET, APP_ENV: 'production', PUBLIC_URL: ORIGIN } as NodeJS.ProcessEnv);
    web = await createApp({ db, config, mailer, limiter: new RateLimiter() });
    await mountWeb(web, { db, config, mailer });
    await web.init();
    page = request(web.getHttpServer());
  });
  afterAll(async () => {
    await web?.close();
  });

  it('loads the Analytics tag with the page nonce and allows its hosts, AdSense too', async () => {
    const home = await page.get('/').expect(200);
    const csp = home.headers['content-security-policy'] as string;
    const nonce = /'nonce-([^']+)'/.exec(csp)![1]!;
    expect(home.text).toContain(`<script async="" nonce="${nonce}" src="https://www.googletagmanager.com/gtm.js?id=GTM-KFJ2SH67"></script>`);
    expect(home.text).toContain("gtag('js',new Date())");
    expect(home.text).toContain('adsbygoogle.js?client=ca-pub-9741732903227479');
    expect(csp).toMatch(/script-src [^;]*https:\/\/www\.googletagmanager\.com/);
    expect(csp).toMatch(/connect-src [^;]*https:\/\/\*\.google-analytics\.com/);
  });

  it('loads ad code only on pages with real content, and the account tag on every page', async () => {
    const TAG = '<meta name="google-adsense-account" content="ca-pub-9741732903227479"/>';
    for (const path of ['/', '/fr', '/guides/get-paid-remote-job-africa', '/remote-jobs-africa-report']) {
      const r = await page.get(path).expect(200);
      expect(r.text, path).toContain('adsbygoogle.js');
      expect(r.text, path).toContain(TAG);
    }
    for (const path of ['/contact', '/about', '/privacy', '/terms', '/post-a-job', '/alerts', '/jobs', '/companies', '/guides', '/remote-jobs-comoros', '/no-such-page', '/job/gone-zz']) {
      const r = await page.get(path);
      expect(r.text, path).not.toContain('adsbygoogle.js');
      expect(r.text, path).toContain(TAG);
    }
  });
});

describe('email link pages', () => {
  let web: INestApplication;
  let page: ReturnType<typeof request>;
  beforeAll(async () => {
    const config = loadConfig({ DATABASE_URL: URL_, APP_SECRET: SECRET, APP_ENV: 'staging', PUBLIC_URL: ORIGIN } as NodeJS.ProcessEnv);
    web = await createApp({ db, config, mailer, limiter: new RateLimiter() });
    await mountWeb(web, { db, config, mailer });
    await web.init();
    page = request(web.getHttpServer());
  });
  afterAll(async () => {
    await web?.close();
  });

  it('confirms an alert from the email link, then unsubscribes with a button and with one-click', async () => {
    await page.post('/api/alerts').set('Origin', ORIGIN).send({ email: 'links@example.com', country: 'NG', frequency: 'daily' }).expect(202);
    const token = /token=([0-9a-f]{32})/.exec(mailer.sent.at(-1)!.text)![1]!;
    const ok = await page.get(`/alerts/confirm?token=${token}`).expect(200);
    expect(ok.text).toContain('Your job alert is on');
    expect(ok.text).toContain('links@example.com');
    const ask = await page.get(`/alerts/unsubscribe?token=${token}`).expect(200);
    expect(ask.text).toContain('<form method="post"');
    let row = await db.selectFrom('alerts').select('unsubscribed_at').where('token', '=', token).executeTakeFirstOrThrow();
    expect(row.unsubscribed_at).toBeNull();
    // Gmail's one-click unsubscribe: a POST with no Origin header.
    await page.post(`/alerts/unsubscribe?token=${token}`).type('form').send('List-Unsubscribe=One-Click').expect(200);
    row = await db.selectFrom('alerts').select('unsubscribed_at').where('token', '=', token).executeTakeFirstOrThrow();
    expect(row.unsubscribed_at).not.toBeNull();
  });

  it('shows a friendly page for a bad confirm link', async () => {
    const r = await page.get('/alerts/confirm?token=nope').expect(404);
    expect(r.text).toContain('This link has expired');
  });

  it('moves job links from older emails to the job page', async () => {
    const slug = await jobPath('202');
    const r = await page.get(`/jobs/${slug}`).expect(301);
    expect(r.headers.location).toBe(`/job/${slug}`);
  });
});

describe('website pages', () => {
  let web: INestApplication;
  let page: ReturnType<typeof request>;
  beforeAll(async () => {
    const config = loadConfig({ DATABASE_URL: URL_, APP_SECRET: SECRET, APP_ENV: 'staging', PUBLIC_URL: ORIGIN, LOGO_DIR: LOGOS } as NodeJS.ProcessEnv);
    web = await createApp({ db, config, mailer, limiter: new RateLimiter() });
    await mountWeb(web, { db, config, mailer });
    await web.init();
    page = request(web.getHttpServer());
  });
  afterAll(async () => {
    await web?.close();
  });

  it('renders a job page with its title pattern, plain first sentence and JobPosting markup', async () => {
    const slug = await jobPath('202');
    const r = await page.get(`/job/${slug}`).expect(200);
    expect(r.text).toMatch(/<title>[^<(]+ \(Remote, [^)]+\) at Moniepoint \| Korrect Jobs<\/title>/);
    expect(r.text).toContain(`<link rel="canonical" href="${ORIGIN}/job/${slug}"/>`);
    expect(r.text).toMatch(/Moniepoint is hiring a remote [^;]+; full-time, posted /);
    expect(r.text).toContain('"@type":"JobPosting"');
    expect(r.text).toContain('"jobLocationType":"TELECOMMUTE"');
    const csp = r.headers['content-security-policy'] as string;
    const nonce = /'nonce-([^']+)'/.exec(csp)![1]!;
    expect(nonce).toMatch(/^[0-9a-f]{32}$/);
    expect(r.text).toContain(`nonce="${nonce}"`);
  });

  it('redirects a job slug that no longer matches the title to the right address', async () => {
    const slug = await jobPath('202');
    const id = slug.split('-').pop();
    const r = await page.get(`/job/old-title-${id}`).expect(301);
    expect(r.headers.location).toBe(`/job/${slug}`);
  });

  it('serves the home page, a country hub and search, and 404s unknown hubs', async () => {
    const home = await page.get('/').expect(200);
    expect(home.text).toContain('open to you');
    const hub = await page.get('/remote-jobs-nigeria').expect(200);
    expect(hub.text).toContain('Remote jobs open to applicants in Nigeria');
    expect(hub.text).toContain('"@type":"CollectionPage"');
    const search = await page.get('/jobs?q=support').expect(200);
    expect(search.text).toContain('<meta name="robots" content="noindex, follow"/>');
    await page.get('/remote-jobs-atlantis').expect(404);
    await page.get('/job/nothing-here-zzzzzz').expect(404);
  });

  it('serves the admin page only at the private path, out of search engines', async () => {
    const r = await page.get('/team-local').expect(200);
    expect(r.headers['x-robots-tag']).toBe('noindex, nofollow');
    expect(r.text).toContain('/team-local/app.js');
    await page.get('/team-local/app.js').expect(200);
  });

  it('keeps staging out of search engines and lists sitemaps and llms.txt', async () => {
    const robots = await page.get('/robots.txt').expect(200);
    expect(robots.text).toContain('Disallow: /');
    const index = await page.get('/sitemap.xml').expect(200);
    expect(index.text).toContain(`${ORIGIN}/sitemaps/jobs.xml`);
    const jobs = await page.get('/sitemaps/jobs.xml').expect(200);
    expect(jobs.text).toContain(`${ORIGIN}/job/`);
    const llms = await page.get('/llms.txt').expect(200);
    expect(llms.text).toContain('# Korrect Jobs');
  });

  it('recommends jobs from the terms the browser sends, leaving out jobs already opened', async () => {
    const none = await page.get('/recommend').expect(200);
    expect(none.body).toEqual({ items: [] });
    const r = await page.get('/recommend?t=support&c=not-a-category').expect(200);
    expect(r.headers['cache-control']).toBe('private, max-age=300');
    expect(r.body.items.length).toBeGreaterThan(0);
    expect(r.body.items[0].reason).toBe('Because you searched “support”');
    expect(r.body.items[0].job.addedIso).toMatch(/^\d{4}-\d\d-\d\dT/);
    const ids = r.body.items.map((i: { job: { id: number } }) => i.job.id).join(',');
    const again = await page.get(`/recommend?t=support&x=${ids}`).expect(200);
    expect(again.body.items.filter((i: { job: { id: number } }) => ids.split(',').includes(String(i.job.id)))).toEqual([]);
  });

  it('serves the live report, llms-full.txt, the IndexNow key and hub questions', async () => {
    const rep = await page.get('/remote-jobs-africa-report').expect(200);
    expect(rep.text).toContain('"@type":"Dataset"');
    expect(rep.text).toMatch(/Korrect Jobs lists [\d,]+ live remote jobs that people living in Africa can apply to/);
    const full = await page.get('/llms-full.txt').expect(200);
    expect(full.text).toContain('## Current figures');
    const key = await page.get('/indexnow.txt').expect(200);
    expect(key.text).toMatch(/^[0-9a-f]{32}$/);
    const hub = await page.get('/remote-jobs-nigeria').expect(200);
    expect(hub.text).toContain('"@type":"FAQPage"');
    expect(hub.text).toContain('Do I have to pay to apply?');
    const sm = await page.get('/sitemaps/pages.xml');
    if (sm.status === 200) expect(sm.text).toContain('/remote-jobs-africa-report');
  });

  it('serves city pages and saved logos', async () => {
    const lagos = await page.get('/jobs-in-lagos').expect(200);
    expect(lagos.text).toMatch(/<h1>Jobs in (<!-- -->)?Lagos<\/h1>/);
    expect(lagos.text).toContain('noindex, follow');
    expect(lagos.text).toContain('"@type":"FAQPage"');
    await page.get('/jobs-in-atlantis').expect(404);
    writeFileSync(join(LOGOS, '1-abcdef1234.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const logo = await page.get('/logos/1-abcdef1234.png').expect(200);
    expect(logo.headers['cache-control']).toContain('immutable');
    expect(logo.headers['x-content-type-options']).toBe('nosniff');
    await page.get('/logos/missing.png').expect(404);
  });

  it('serves ads.txt for the publisher but shows no ads outside production', async () => {
    const txt = await page.get('/ads.txt').expect(200);
    expect(txt.text).toBe('google.com, pub-9741732903227479, DIRECT, f08c47fec0942fa0\n');
    const home = await page.get('/').expect(200);
    expect(home.text).not.toContain('adsbygoogle');
    expect(home.text).not.toContain('googletagmanager');
    expect(home.headers['content-security-policy']).toContain("frame-src 'none'");
  });

  it('takes an alert sign-up from the website form', async () => {
    const r = await page.post('/alerts').set('Origin', ORIGIN).type('form').send('email=site%40example.com&country=NG&frequency=daily&workplace=remote');
    expect(r.status).toBe(200);
    expect(mailer.sent.at(-1)!.to).toBe('site@example.com');
  });

  describe('French pages', () => {
    it('serves country pages in French with language tags for both versions', async () => {
      const hub = await page.get('/fr/remote-jobs-nigeria').expect(200);
      expect(hub.text).toContain('<html lang="fr"');
      expect(hub.text).toContain('Emplois à distance ouverts aux candidats au Nigeria');
      expect(hub.text).toContain('Dois-je payer pour postuler ?');
      expect(hub.text).toContain(`<link rel="canonical" href="${ORIGIN}/fr/remote-jobs-nigeria"/>`);
      expect(hub.text).toContain('"inLanguage":"fr"');
      // Hubs below the indexing threshold (as here, with test data) carry no language pairs; pages that are indexed do.
      const about = await page.get('/fr/about').expect(200);
      // HTML attribute names ignore case; React writes hrefLang.
      expect(about.text.toLowerCase()).toContain(`hreflang="en" href="${ORIGIN}/about"`);
      expect(about.text.toLowerCase()).toContain(`hreflang="x-default" href="${ORIGIN}/about"`);
      const en = await page.get('/about').expect(200);
      expect(en.text).toContain('<html lang="en"');
      expect(en.text.toLowerCase()).toContain(`hreflang="fr" href="${ORIGIN}/fr/about"`);
    });

    it('keeps the French home, city, guide and info pages in French', async () => {
      const home = await page.get('/fr/').expect(200);
      expect(home.text).toContain('Emplois à distance ouverts au Nigeria');
      expect(home.text).toContain('href="/fr/companies"');
      const lagos = await page.get('/fr/jobs-in-lagos').expect(200);
      expect(lagos.text).toMatch(/<h1>Offres d’emploi à Lagos<\/h1>/);
      const guide = await page.get('/fr/guides/spot-a-fake-remote-job').expect(200);
      expect(guide.text).toContain('Comment repérer une fausse offre');
      const privacy = await page.get('/fr/privacy').expect(200);
      expect(privacy.text).toContain('Politique de confidentialité');
      expect(privacy.text).toContain('fait foi');
      const report = await page.get('/fr/remote-jobs-africa-report').expect(200);
      expect(report.text).toMatch(/Korrect Jobs recense [\d\s\u202f\u00a0]+ emplois à distance en ligne/);
    });

    it('points Google to the English job page and keeps job markup there', async () => {
      const slug = await jobPath('201');
      const fr = await page.get(`/fr/job/${slug}`).expect(200);
      expect(fr.text).toContain(`<link rel="canonical" href="${ORIGIN}/job/${slug}"/>`);
      expect(fr.text).not.toContain('"@type":"JobPosting"');
      expect(fr.text.toLowerCase()).not.toContain('rel="alternate" hreflang=');
      expect(fr.text).toContain('Postuler chez');
      const en = await page.get(`/job/${slug}`).expect(200);
      expect(en.text).toContain('"@type":"JobPosting"');
    });

    it('saves the language choice and sends French readers to the French home page', async () => {
      const r = await page.get('/language?lang=fr&to=%2Fcompanies').expect(302);
      expect(r.headers.location).toBe('/fr/companies');
      expect(String(r.headers['set-cookie'])).toContain('kj_lang=fr');
      const back = await page.get('/language?lang=en&to=%2Ffr%2Fcompanies').expect(302);
      expect(back.headers.location).toBe('/companies');
      const away = await page.get('/language?lang=fr&to=%2F%2Fevil.example').expect(302);
      expect(away.headers.location).toBe('/fr/');
      const home = await page.get('/').set('Cookie', 'kj_lang=fr').expect(302);
      expect(home.headers.location).toBe('/fr/');
      await page.get('/').set('Cookie', 'kj_lang=en').expect(200);
    });

    it('lists French pages in their own sitemaps and in a French llms.txt', async () => {
      const index = await page.get('/sitemap.xml').expect(200);
      expect(index.text).toContain(`${ORIGIN}/sitemaps/fr-hubs.xml`);
      const hubs = await page.get('/sitemaps/fr-hubs.xml').expect(200);
      expect(hubs.text).toContain(`<loc>${ORIGIN}/fr/remote-jobs-africa</loc>`);
      expect(hubs.text).toContain('hreflang="en"');
      const pages = await page.get('/sitemaps/fr-pages.xml').expect(200);
      expect(pages.text).toContain(`${ORIGIN}/fr/guides/spot-a-fake-remote-job`);
      expect(pages.text).not.toContain('/job/');
      const llms = await page.get('/fr/llms.txt').expect(200);
      expect(llms.text).toContain('# Korrect Jobs (français)');
      const en = await page.get('/llms.txt').expect(200);
      expect(en.text).toContain(`${ORIGIN}/fr/llms.txt`);
    });

    it('sends French alert emails for alerts made on French pages', async () => {
      const r = await page.post('/fr/alerts').set('Origin', ORIGIN).type('form').send('email=fr%40example.com&country=SN&frequency=daily&workplace=remote');
      expect(r.status).toBe(200);
      const mail = mailer.sent.at(-1)!;
      expect(mail.to).toBe('fr@example.com');
      expect(mail.subject).toBe('Confirmez votre alerte Korrect Jobs');
      expect(mail.text).toContain('au Sénégal');
      expect(mail.text).toContain('&lang=fr');
      const row = await db.selectFrom('alerts').select(['locale', 'token']).where('email', '=', 'fr@example.com').executeTakeFirstOrThrow();
      expect(row.locale).toBe('fr');
      const ok = await page.get(`/alerts/confirm?token=${row.token}&lang=fr`).expect(200);
      expect(ok.text).toContain('Votre alerte emploi est activée');
    });

    it('opens French pages for visitors from French-speaking countries, unless they chose English or are a bot', async () => {
      const ng = await page.get('/companies').expect(200);
      expect(ng.text).not.toContain('Passer en français');
      const sn = await page.get('/companies?country=SN').expect(302);
      expect(sn.headers.location).toBe('/fr/companies?country=SN');
      await page.get('/fr/companies?country=SN').expect(200);
      const chose = await page.get('/companies?country=SN').set('Cookie', 'kj_lang=en').expect(200);
      expect(chose.text).not.toContain('Passer en français');
      const bot = await page.get('/companies?country=SN').set('User-Agent', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)').expect(200);
      expect(bot.text).toContain('<html lang="en"');
    });
  });
});
