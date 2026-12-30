import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, runMigrations, seedReferenceData, sql, type Database } from '@kjobs/db';
import { searchQuerySchema } from '@kjobs/shared';
import type { Embedder } from './ai/embedder.js';
import { centroid, dot, fromBuffer, normalize, rrf, toBuffer, topK } from './ai/vector.js';
import { VectorCache, embedPendingJobs, relatedForSearch, semanticSimilar, similarJobsSmart } from './ai/semantic.js';
import { MAX_LABELS_PER_COMPANY, MIN_LABELS_PER_CLASS, capPerCompany, collectLabels, crossValidate, scoreJobsWithModel, trainLogistic, trainScamModel } from './ai/scam-model.js';
import { MAX_CRASHES, runAi } from './ai/run.js';
import { getSetting, setSetting } from './worker.js';
import { approveJob, rejectJob } from './admin.js';

const URL_ = process.env.TEST_DATABASE_URL ?? 'mysql://kjobs:kjobs-local-pass@127.0.0.1:3306/kjobs_test';
let db: Database;
let staff: number;

/**
 * Stand-in for the real model: words map to "meaning groups", so "frontend" and "react" land on
 * the same axis the way a trained model puts them close together. Good enough to test the plumbing.
 */
const GROUPS: Record<string, number> = { frontend: 0, react: 0, javascript: 0, ui: 0, accountant: 1, finance: 1, bookkeeping: 1, ledger: 1, nurse: 2, clinic: 2, patient: 2 };
function fakeEmbedder(model = 'fake-e5'): Embedder & { calls: number } {
  const e = {
    model,
    calls: 0,
    async embed(texts: string[]) {
      e.calls += texts.length;
      return texts.map((t) => {
        const v = new Float32Array(8);
        for (const w of t.toLowerCase().split(/[^a-z]+/)) if (w in GROUPS) v[GROUPS[w]!]! += 1;
        v[7] = 0.05;
        return normalize(v);
      });
    },
  };
  return e;
}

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
  for (const t of ['ml_models', 'job_embeddings', 'job_scam_reasons', 'job_countries', 'jobs', 'audit_log', 'settings']) await sql.raw(`DELETE FROM ${t}`).execute(db);
});

let n = 0;
async function newCompany(): Promise<number> {
  n++;
  const r = await db.insertInto('companies').values({ slug: `ai-co-${n}`, name: `AI Co ${n}`, website: 'https://example.com' }).executeTakeFirstOrThrow();
  return Number(r.insertId);
}
async function job(title: string, text: string, opts: { status?: 'live' | 'pending'; eligibility?: 'WORLDWIDE' | 'AFRICA'; source?: string; rules?: string[]; company?: number } = {}): Promise<number> {
  n++;
  const src = await db.selectFrom('sources').select('id').where('slug', '=', opts.source ?? 'remoteok').executeTakeFirstOrThrow();
  const co = opts.company !== undefined ? { id: opts.company } : await db.selectFrom('companies').select('id').orderBy('id').executeTakeFirstOrThrow();
  const now = new Date(Date.UTC(2026, 11, 20, 0, n));
  const r = await db
    .insertInto('jobs')
    .values({
      source_id: src.id,
      company_id: co.id,
      external_id: `ai-${n}`,
      title,
      description_html: `<p>${text}</p>`,
      description_text: text,
      workplace: 'REMOTE',
      eligibility: opts.eligibility ?? 'WORLDWIDE',
      status: opts.status ?? 'live',
      posted_at: now,
      published_at: opts.status === 'pending' ? null : now,
      dedupe_hash: `h${n}`,
    })
    .executeTakeFirstOrThrow();
  const id = Number(r.insertId);
  if (opts.rules?.length) await db.insertInto('job_scam_reasons').values(opts.rules.map((code) => ({ job_id: id, code, detail: code }))).execute();
  return id;
}

describe('vector helpers', () => {
  it('round-trips vectors through MySQL bytes and merges ranked lists', () => {
    const v = normalize(new Float32Array([3, 4, 0]));
    expect(Array.from(fromBuffer(toBuffer(v))).map((x) => Math.round(x * 1000) / 1000)).toEqual([0.6, 0.8, 0]);
    expect(dot(v, v)).toBeCloseTo(1, 5);
    expect(Array.from(centroid([new Float32Array([1, 0]), new Float32Array([0, 1])])!).map((x) => Math.round(x * 1000) / 1000)).toEqual([0.707, 0.707]);
    // Item 2 is second in both lists, so fusion puts it ahead of items ranked first only once.
    expect(rrf([[1, 2, 3], [4, 2, 5]])[0]).toBe(2);
    expect(topK(new Float32Array([1, 0]), [[1, new Float32Array([0, 1])], [2, new Float32Array([1, 0])]], 1)[0]!.id).toBe(2);
  });
});

describe('semantic matching', () => {
  it('embeds new and changed jobs only, live first', async () => {
    const e = fakeEmbedder();
    const a = await job('Frontend Developer', 'Build UI with React');
    await job('Accountant', 'Keep the ledger', { status: 'pending' });
    expect(await embedPendingJobs(db, e)).toEqual({ embedded: 2, waiting: 0 });
    expect(await embedPendingJobs(db, e)).toEqual({ embedded: 0, waiting: 0 });
    await db.updateTable('jobs').set({ last_seen_at: new Date() }).where('id', '=', a).execute();
    expect((await embedPendingJobs(db, e)).embedded).toBe(0);
    await db.updateTable('jobs').set({ description_text: 'Build UI with React and JavaScript' }).where('id', '=', a).execute();
    expect((await embedPendingJobs(db, e)).embedded).toBe(1);
    // A different model means every vector is rebuilt.
    expect((await embedPendingJobs(db, fakeEmbedder('fake-v2'))).embedded).toBe(2);
  });

  it('finds similar jobs by meaning and tops up from the fallback', async () => {
    const fe = await job('Frontend Developer', 'React UI work');
    const react = await job('React Engineer', 'JavaScript and UI');
    await job('Finance Officer', 'Bookkeeping and ledger');
    await job('Clinic Nurse', 'Patient care');
    await embedPendingJobs(db, fakeEmbedder());
    const cache = new VectorCache(0);
    const sim = await semanticSimilar(db, fe, 'NG', 1, cache);
    expect(sim!.map((j) => j.id)).toEqual([react]);
    const smart = await similarJobsSmart(db, { id: fe, categorySlug: 'engineering' }, 'NG', 2, async () => [], cache);
    expect(smart.byMeaning).toBe(true);
    // No vector yet: the caller's fallback decides.
    const fresh = await job('Nurse', 'Clinic shifts');
    const fb = await similarJobsSmart(db, { id: fresh, categorySlug: 'health' }, 'NG', 2, async () => [], cache);
    expect(fb).toEqual({ items: [], byMeaning: false });
  });

  it('shows related roles that match by meaning but not by keyword', async () => {
    const hit = await job('Frontend Developer', 'UI and JavaScript');
    const related = await job('React Engineer', 'Component library work in React');
    await job('Accountant', 'Ledger and finance');
    await embedPendingJobs(db, fakeEmbedder());
    const q = searchQuerySchema.parse({ q: 'frontend', sort: 'relevance' });
    const found = await relatedForSearch(db, q, 'NG', [hit], 4, new VectorCache(0));
    expect(found.map((j) => j.id)).toEqual([related]);
  });
});

describe('fraud model (shadow mode)', () => {
  it('only counts scam rejections as scams', async () => {
    const a = await job('A', 'x', { status: 'pending' });
    const b = await job('B', 'x', { status: 'pending' });
    const c = await job('C', 'x', { status: 'pending' });
    await approveJob(db, a, staff);
    await rejectJob(db, b, staff, 'Asks applicants for money');
    await rejectJob(db, c, staff, 'Duplicate');
    const labels = await collectLabels(db);
    expect([...labels.entries()].sort()).toEqual([
      [a, 0],
      [b, 1],
    ]);
  });

  it('learns a separable pattern', () => {
    const X = [...Array(40)].map((_, i) => [i % 2, 1 - (i % 2), Math.random() * 0.1]);
    const y = X.map((x) => x[0]!);
    const m = trainLogistic(X, y);
    expect(m.weights[0]!).toBeGreaterThan(m.weights[1]!);
    expect(crossValidate(X, y)).toMatchObject({ precision: 1, recall: 1, accuracy: 1 });
  });

  it('counts at most a few decisions per employer', async () => {
    const one = await newCompany();
    const ids: number[] = [];
    for (let i = 0; i < 6; i++) {
      const id = await job(`Sales Agent ${i}`, 'x', { status: 'pending', company: one });
      await approveJob(db, id, staff);
      ids.push(id);
    }
    const capped = await capPerCompany(db, await collectLabels(db));
    expect([...capped.keys()].sort((a, b) => a - b)).toEqual(ids.slice(-MAX_LABELS_PER_COMPANY));
  });

  it('reads rule hits with today\'s rules, so fixed rules stop teaching old mistakes', async () => {
    // Stored at import under the old fee rule; today's rule sees an honest "we never charge fees" notice.
    const id = await job('Sales Agent', 'M-KOPA never charges recruitment, processing or interview fees.', { status: 'pending', rules: ['fee_requested'] });
    await approveJob(db, id, staff);
    for (let i = 0; i < MIN_LABELS_PER_CLASS; i++) {
      const s = await job(`Earn daily ${i}`, 'Pay a registration fee. Message us on WhatsApp +234 801 111 2222', { status: 'pending', company: await newCompany() });
      await rejectJob(db, s, staff, 'Asks applicants for money');
      const ok = await job(`Engineer ${i}`, 'Normal job description with clear duties', { status: 'pending', company: await newCompany() });
      await approveJob(db, ok, staff);
    }
    const trained = await trainScamModel(db, new Date('2026-12-25T06:00:00Z'));
    expect(trained.status).toBe('trained');
    // Too few examples for the meaning vector: rule, source and length features only.
    if (trained.status === 'trained') expect(trained.model.dims).toBe(0);
    await scoreJobsWithModel(db, new Date('2026-12-25T06:01:00Z'));
    const p = await db.selectFrom('jobs').select('ml_scam_prob').where('id', '=', id).executeTakeFirstOrThrow();
    expect(Number(p.ml_scam_prob)).toBeLessThan(0.5);
  });

  it('waits for enough decisions, then trains, scores and never changes a job status', async () => {
    expect(await trainScamModel(db)).toEqual({ status: 'waiting', scams: 0, safe: 0 });
    for (let i = 0; i < MIN_LABELS_PER_CLASS; i++) {
      const s = await job(`Earn daily ${i}`, 'Pay a registration fee. Message us on WhatsApp +234 801 111 2222', { status: 'pending', company: await newCompany() });
      await rejectJob(db, s, staff, 'Asks applicants for money');
      const ok = await job(`Engineer ${i}`, 'Normal job description with clear duties', { status: 'pending', company: await newCompany() });
      await approveJob(db, ok, staff);
    }
    const trained = await trainScamModel(db, new Date('2026-12-25T06:00:00Z'));
    expect(trained.status).toBe('trained');
    if (trained.status === 'trained') expect(trained.model.metrics.recall).toBe(1);
    const suspect = await job('Easy money', 'Pay a small fee to start. Text us on WhatsApp +234 802 222 3333', { status: 'pending' });
    const fine = await job('Backend Engineer', 'APIs and databases', { status: 'pending' });
    expect(await scoreJobsWithModel(db, new Date('2026-12-25T06:01:00Z'))).toBeGreaterThan(0);
    const rows = await db.selectFrom('jobs').select(['id', 'status', 'ml_scam_prob']).where('id', 'in', [suspect, fine]).execute();
    const p = new Map(rows.map((r) => [Number(r.id), Number(r.ml_scam_prob)]));
    expect(p.get(suspect)!).toBeGreaterThan(0.8);
    expect(p.get(fine)!).toBeLessThan(0.2);
    expect(rows.every((r) => r.status === 'pending')).toBe(true);
  });
});

describe('AI worker step', () => {
  it('trains LSA on our own posts once a day and embeds every live job with it', async () => {
    const titles = ['Frontend Developer', 'React Engineer', 'Accountant', 'Finance Officer', 'Clinic Nurse', 'Registered Nurse'];
    const bodies = ['React UI components in JavaScript and CSS', 'JavaScript React components and UI', 'Ledger, invoices and reconciliation', 'Finance ledger and tax', 'Patient care in the clinic', 'Clinic patient care and medication'];
    for (let i = 0; i < 18; i++) await job(titles[i % 6]!, bodies[i % 6]!);
    const first = await runAi(db, 'lsa', { now: new Date('2026-12-25T06:00:00Z'), log: () => {} });
    expect(first.embeddings).toBe('ready');
    expect(first.embedModel).toMatch(/^lsa-\d+d-2026-12-25T06:00$/);
    expect(first.embeddedLiveJobs).toBe(18);
    const again = await runAi(db, 'lsa', { now: new Date('2026-12-25T12:00:00Z'), log: () => {} });
    expect(again.embedModel).toBe(first.embedModel);
    const nextDay = await runAi(db, 'lsa', { now: new Date('2026-12-26T07:00:00Z'), log: () => {} });
    expect(nextDay.embedModel).toMatch(/2026-12-26T07:00$/);
    expect(nextDay.embeddedLiveJobs).toBe(18);
  });

  it('waits quietly while there are too few posts to learn from', async () => {
    await job('Frontend Developer', 'React');
    const s = await runAi(db, 'lsa', { log: () => {} });
    expect(s).toMatchObject({ embeddings: 'off', embedModel: null });
  });

  it('records status, survives a broken model, and stops after repeated crashes', async () => {
    await job('Frontend Developer', 'React');
    const ok = await runAi(db, fakeEmbedder(), { log: () => {} });
    expect(ok).toMatchObject({ embeddings: 'ready', embeddedLiveJobs: 1, liveJobs: 1, scamModel: { status: 'waiting', needed: MIN_LABELS_PER_CLASS } });
    expect(await getSetting(db, 'ai_attempt')).toBeNull();

    const broken: Embedder = { model: 'broken', embed: async () => Promise.reject(new Error('model download failed')) };
    const bad = await runAi(db, broken, { log: () => {} });
    expect(bad).toMatchObject({ embeddings: 'error', error: 'model download failed' });

    // Simulate runs killed mid-way: the attempt mark is left behind each time.
    await setSetting(db, 'ai_crashes', MAX_CRASHES - 1);
    await setSetting(db, 'ai_attempt', '2026-12-25T06:00:00Z');
    const e = fakeEmbedder();
    const stopped = await runAi(db, e, { log: () => {} });
    expect(stopped.embeddings).toBe('error');
    expect(stopped.error).toContain('cut off');
    expect(e.calls).toBe(0);
  });
});
