import { sql, type Database } from '@kjobs/db';
import { getSetting, setSetting } from '../worker.js';
import { scoreScam } from '../imports/scam.js';
import { fromBuffer } from './vector.js';

/**
 * Fraud classification, shadow mode. A logistic regression learns from moderators' own
 * decisions: the rule hits plus the job's meaning (its embedding). It writes a scam probability
 * on each job for moderators to see. It never publishes, rejects or hides anything by itself;
 * the rules and the moderators stay in charge until it has proved itself against them.
 */

/** The rule codes from imports/scam.ts, in a fixed order: one feature each. */
export const RULE_CODES = [
  'fee_requested',
  'crypto_or_investment',
  'chat_app_contact',
  'mlm_language',
  'pressure_language',
  'link_shortener',
  'personal_email',
  'no_company_website',
  'all_caps_title',
  'pay_too_good',
  'thin_description',
] as const;

/** Reject reasons that mean "scam". "Duplicate" or "Job has closed" are not scams and aren't used. */
export const SCAM_REJECT_REASONS = ['Asks applicants for money', 'Fake or unverifiable company', 'Not a real job post'];

/** Training waits until moderators have made this many decisions of each kind (after the per-employer cap). */
export const MIN_LABELS_PER_CLASS = 15;

/**
 * At most this many labels per employer and class. 22 near-identical M-KOPA approvals would otherwise
 * count as 22 independent "safe" examples and teach the model whatever those adverts have in common.
 */
export const MAX_LABELS_PER_COMPANY = 3;

/**
 * The job's meaning (96 numbers) joins the features only once each class has this many examples.
 * Below it the model learns from the 16 rule, source and length features alone: with 15 scams,
 * 112 features would let it memorise the examples instead of learning from them.
 */
export const MIN_LABELS_FOR_MEANING = 50;

export interface ScamModel {
  version: 1;
  trainedAt: string;
  embedModel: string | null;
  dims: number;
  weights: number[];
  bias: number;
  examples: { scams: number; safe: number };
  /** 5-fold cross-validation at a 0.5 threshold. */
  metrics: { precision: number; recall: number; accuracy: number };
}

export interface FeatureInput {
  rules: Set<string>;
  tier: string;
  textLength: number;
  vec: Float32Array | null;
}

export function features(f: FeatureInput, dims: number): number[] {
  const x: number[] = RULE_CODES.map((c) => (f.rules.has(c) ? 1 : 0));
  x.push(f.tier === 'A' ? 1 : 0, f.tier === 'B' ? 1 : 0, f.tier === 'C' ? 1 : 0);
  x.push(Math.log1p(f.textLength) / 10);
  x.push(f.vec ? 1 : 0);
  for (let i = 0; i < dims; i++) x.push(f.vec?.[i] ?? 0);
  return x;
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));

export function predict(w: number[], b: number, x: number[]): number {
  let z = b;
  for (let i = 0; i < w.length; i++) z += w[i]! * (x[i] ?? 0);
  return sigmoid(z);
}

/**
 * Batch gradient descent with L2 regularisation and class weights, so a handful of scams among
 * many safe jobs still pull their weight. Plain TypeScript: a few hundred examples train in
 * milliseconds and the model is a list of numbers stored in `settings`.
 */
export function trainLogistic(X: number[][], y: number[], opts: { epochs?: number; lr?: number; l2?: number } = {}): { weights: number[]; bias: number } {
  const epochs = opts.epochs ?? 400;
  const lr = opts.lr ?? 0.5;
  const l2 = opts.l2 ?? 0.01;
  const n = X.length;
  const d = X[0]?.length ?? 0;
  const pos = y.filter((v) => v === 1).length;
  const wPos = pos ? n / (2 * pos) : 1;
  const wNeg = n - pos ? n / (2 * (n - pos)) : 1;
  const w = new Array<number>(d).fill(0);
  let b = 0;
  for (let e = 0; e < epochs; e++) {
    const gw = new Array<number>(d).fill(0);
    let gb = 0;
    for (let i = 0; i < n; i++) {
      const cw = y[i] === 1 ? wPos : wNeg;
      const err = (predict(w, b, X[i]!) - y[i]!) * cw;
      for (let j = 0; j < d; j++) gw[j]! += err * X[i]![j]!;
      gb += err;
    }
    for (let j = 0; j < d; j++) w[j]! -= lr * (gw[j]! / n + l2 * w[j]!);
    b -= lr * (gb / n);
  }
  return { weights: w, bias: b };
}

export function crossValidate(X: number[][], y: number[], folds = 5): ScamModel['metrics'] {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let correct = 0;
  for (let f = 0; f < folds; f++) {
    const trainX: number[][] = [];
    const trainY: number[] = [];
    const testIdx: number[] = [];
    X.forEach((x, i) => {
      if (i % folds === f) testIdx.push(i);
      else {
        trainX.push(x);
        trainY.push(y[i]!);
      }
    });
    if (!testIdx.length || new Set(trainY).size < 2) continue;
    const m = trainLogistic(trainX, trainY);
    for (const i of testIdx) {
      const yes = predict(m.weights, m.bias, X[i]!) >= 0.5;
      if (yes && y[i] === 1) tp++;
      if (yes && y[i] === 0) fp++;
      if (!yes && y[i] === 1) fn++;
      if (yes === (y[i] === 1)) correct++;
    }
  }
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return { precision: round(tp + fp ? tp / (tp + fp) : 0), recall: round(tp + fn ? tp / (tp + fn) : 0), accuracy: round(X.length ? correct / X.length : 0) };
}

interface JobFeatureRow {
  id: number;
  tier: string;
  len: number;
  vec: Buffer | null;
  model: string | null;
  title: string;
  text: string | null;
  applyUrl: string | null;
  applyEmail: string | null;
  companyName: string;
  companyWebsite: string | null;
}

async function featureRows(db: Database, ids: number[]): Promise<Map<number, FeatureInput & { model: string | null }>> {
  const out = new Map<number, FeatureInput & { model: string | null }>();
  if (!ids.length) return out;
  const rows = (await db
    .selectFrom('jobs')
    .innerJoin('sources', 'sources.id', 'jobs.source_id')
    .leftJoin('job_embeddings as e', 'e.job_id', 'jobs.id')
    .innerJoin('companies', 'companies.id', 'jobs.company_id')
    .select([
      'jobs.id',
      'sources.tier',
      sql<number>`CHAR_LENGTH(jobs.description_text)`.as('len'),
      'e.vec',
      'e.model',
      'jobs.title',
      'jobs.description_text as text',
      'jobs.apply_url as applyUrl',
      'jobs.apply_email as applyEmail',
      'companies.name as companyName',
      'companies.website as companyWebsite',
    ])
    .where('jobs.id', 'in', ids)
    .execute()) as unknown as JobFeatureRow[];
  for (const r of rows) {
    // Rule hits from today's rules, not the ones stored at import: when a rule is fixed (the fee rule
    // once flagged honest "we never charge fees" notices), old decisions stop teaching the old mistake.
    const rules = scoreScam({
      title: r.title,
      text: r.text ?? '',
      companyName: r.companyName,
      companyWebsite: r.companyWebsite,
      applyUrl: r.applyUrl,
      applyEmail: r.applyEmail,
      trusted: r.tier === 'A' || r.tier === 'B',
    }).reasons.map((x) => x.code);
    out.set(Number(r.id), {
      rules: new Set(rules),
      tier: r.tier,
      textLength: Number(r.len ?? 0),
      vec: r.vec ? fromBuffer(r.vec) : null,
      model: r.model,
    });
  }
  return out;
}

/** Each job's latest moderator decision, as a label: 1 = rejected as a scam, 0 = approved. */
export async function collectLabels(db: Database): Promise<Map<number, 0 | 1>> {
  const rows = await db
    .selectFrom('audit_log')
    .select(['target_id', 'action', 'detail', 'id'])
    .where('target_type', '=', 'job')
    .where('action', 'in', ['job.approve', 'job.reject'])
    .orderBy('id', 'asc')
    .execute();
  const labels = new Map<number, 0 | 1>();
  for (const r of rows) {
    const id = Number(r.target_id);
    if (r.action === 'job.approve') labels.set(id, 0);
    else {
      const detail = typeof r.detail === 'string' ? safeJson(r.detail) : r.detail;
      const reason = String((detail as { reason?: string } | null)?.reason ?? '');
      if (SCAM_REJECT_REASONS.includes(reason)) labels.set(id, 1);
      else labels.delete(id);
    }
  }
  return labels;
}

/** Keeps each employer's latest MAX_LABELS_PER_COMPANY labels per class (job ids grow over time). */
export async function capPerCompany(db: Database, labels: Map<number, 0 | 1>): Promise<Map<number, 0 | 1>> {
  const ids = [...labels.keys()];
  if (!ids.length) return labels;
  const rows = await db.selectFrom('jobs').select(['id', 'company_id']).where('id', 'in', ids).execute();
  const companyOf = new Map(rows.map((r) => [Number(r.id), Number(r.company_id)]));
  const seen = new Map<string, number>();
  const out = new Map<number, 0 | 1>();
  for (const id of ids.sort((a, b) => b - a)) {
    const company = companyOf.get(id);
    if (company === undefined) continue;
    const key = `${company}:${labels.get(id)}`;
    const n = seen.get(key) ?? 0;
    if (n >= MAX_LABELS_PER_COMPANY) continue;
    seen.set(key, n + 1);
    out.set(id, labels.get(id)!);
  }
  return out;
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

export type TrainResult = { status: 'trained'; model: ScamModel } | { status: 'waiting'; scams: number; safe: number };

/** Trains on every labelled job and stores the model in settings. Needs enough decisions of each kind first. */
export async function trainScamModel(db: Database, now = new Date()): Promise<TrainResult> {
  const labels = await capPerCompany(db, await collectLabels(db));
  const ids = [...labels.keys()];
  const feats = await featureRows(db, ids);
  const perClass = [...labels.values()].reduce((c, v) => ((c[v] += 1), c), [0, 0] as [number, number]);
  const useMeaning = Math.min(perClass[0], perClass[1]) >= MIN_LABELS_FOR_MEANING;
  const embedModels = [...feats.values()].map((f) => f.model).filter(Boolean) as string[];
  const embedModel = useMeaning && embedModels.length ? mostCommon(embedModels) : null;
  const dims = embedModel ? ([...feats.values()].find((f) => f.vec && f.model === embedModel)?.vec?.length ?? 0) : 0;
  const X: number[][] = [];
  const y: number[] = [];
  for (const id of ids) {
    const f = feats.get(id);
    if (!f) continue;
    X.push(features({ ...f, vec: f.model === embedModel ? f.vec : null }, dims));
    y.push(labels.get(id)!);
  }
  const scams = y.filter((v) => v === 1).length;
  const safe = y.length - scams;
  if (scams < MIN_LABELS_PER_CLASS || safe < MIN_LABELS_PER_CLASS) return { status: 'waiting', scams, safe };
  const metrics = crossValidate(X, y);
  const { weights, bias } = trainLogistic(X, y);
  const model: ScamModel = { version: 1, trainedAt: now.toISOString(), embedModel, dims, weights, bias, examples: { scams, safe }, metrics };
  await setSetting(db, 'scam_model', model);
  return { status: 'trained', model };
}

function mostCommon(xs: string[]): string {
  const c = new Map<string, number>();
  for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0]![0];
}

/**
 * Writes the model's scam probability on live and waiting jobs it hasn't scored since it was
 * last trained. Shadow mode: only `ml_scam_prob` changes, never the job's status.
 */
export async function scoreJobsWithModel(db: Database, now = new Date(), limit = 500): Promise<number> {
  const model = await getSetting<ScamModel>(db, 'scam_model');
  if (!model?.weights?.length) return 0;
  const rows = await db
    .selectFrom('jobs')
    .select('id')
    .where('status', 'in', ['live', 'pending'])
    .where((eb) => eb.or([eb('ml_scored_at', 'is', null), eb('ml_scored_at', '<', new Date(model.trainedAt))]))
    .orderBy(sql`status = 'pending'`, 'desc')
    .orderBy('id', 'desc')
    .limit(limit)
    .execute();
  const ids = rows.map((r) => Number(r.id));
  const feats = await featureRows(db, ids);
  let scored = 0;
  for (const id of ids) {
    const f = feats.get(id);
    if (!f) continue;
    const p = predict(model.weights, model.bias, features({ ...f, vec: f.model === model.embedModel ? f.vec : null }, model.dims));
    await db.updateTable('jobs').set({ ml_scam_prob: p.toFixed(3), ml_scored_at: now }).where('id', '=', id).execute();
    scored++;
  }
  return scored;
}
