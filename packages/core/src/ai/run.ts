import type { Database } from '@kjobs/db';
import { sql } from '@kjobs/db';
import { getSetting, setSetting } from '../worker.js';
import { createLsaEmbedder, type Embedder } from './embedder.js';
import { packLsa, trainLsa, unpackLsa, type LsaModel } from './lsa.js';
import { scoreJobsWithModel, trainScamModel, type ScamModel } from './scam-model.js';
import { embedPendingJobs } from './semantic.js';

export interface AiStatus {
  updatedAt: string;
  embeddings: 'ready' | 'off' | 'error';
  embedModel: string | null;
  error?: string;
  embeddedLiveJobs: number;
  liveJobs: number;
  waiting: number;
  scamModel:
    | { status: 'trained'; trainedAt: string; examples: ScamModel['examples']; metrics: ScamModel['metrics'] }
    | { status: 'waiting'; scams: number; safe: number; needed: number }
    | { status: 'off' };
}

/** Runs cut off while the model was working before the model switches itself off. */
export const MAX_CRASHES = 3;

/** The LSA model is retrained once a day on the newest live and waiting posts. */
export const LSA_RETRAIN_HOURS = 24;

/**
 * Loads the stored LSA model, retraining it first when it is missing or a day old.
 * Returns null while there are too few posts to learn from.
 */
export async function ensureLsaModel(db: Database, now = new Date(), log: (m: string) => void = () => {}): Promise<LsaModel | null> {
  const row = await db.selectFrom('ml_models').select(['data', 'trained_at']).where('name', '=', 'lsa').executeTakeFirst();
  if (row && now.getTime() - new Date(row.trained_at).getTime() < LSA_RETRAIN_HOURS * 3_600_000) return unpackLsa(row.data);
  const posts = await db
    .selectFrom('jobs')
    .select(['title', sql<string>`LEFT(description_text, 3000)`.as('text')])
    .where('status', 'in', ['live', 'pending'])
    .orderBy('posted_at', 'desc')
    .limit(8000)
    .execute();
  const started = Date.now();
  // The title counts three times: it says more about the job than any one sentence of the body.
  const model = trainLsa(posts.map((p) => `${p.title} ${p.title} ${p.title} ${p.text ?? ''}`), { now });
  if (!model) return row ? unpackLsa(row.data) : null;
  const data = packLsa(model);
  await db.insertInto('ml_models').values({ name: 'lsa', trained_at: now, data }).onDuplicateKeyUpdate({ trained_at: now, data }).execute();
  log(`ai: trained LSA on ${model.docs} posts, ${model.terms.length} terms, ${model.dims} dimensions in ${Date.now() - started} ms`);
  return model;
}

/**
 * One worker run's AI work: embed new or changed jobs (time-boxed), retrain the fraud model
 * once a day, score jobs in shadow mode, and record what happened for the back office and the
 * health check. Any failure here is logged and never stops imports or alerts.
 */
export async function runAi(db: Database, embedderOrLsa: Embedder | null | 'lsa', opts: { now?: Date; budgetMs?: number; log?: (m: string) => void } = {}): Promise<AiStatus> {
  const now = opts.now ?? new Date();
  const log = opts.log ?? console.log;
  let embedder: Embedder | null = null;
  if (embedderOrLsa === 'lsa') {
    const model = await ensureLsaModel(db, now, log).catch((e) => {
      log(`ai: LSA training failed: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    });
    embedder = model ? createLsaEmbedder(model) : null;
  } else embedder = embedderOrLsa;
  let embeddings: AiStatus['embeddings'] = embedder ? 'ready' : 'off';
  let error: string | undefined;
  let waiting = 0;
  // Circuit breaker: a run marks the attempt before touching the model and clears it after. If the
  // process is killed mid-way (out of memory on a shared host), the mark stays. After 3 such runs the
  // model stays off until someone clears `ai_crashes`, so imports and alerts are never held hostage.
  const crashes = Number((await getSetting<number>(db, 'ai_crashes')) ?? 0) + ((await getSetting<string>(db, 'ai_attempt')) ? 1 : 0);
  if (embedder && crashes >= MAX_CRASHES) {
    embeddings = 'error';
    error = `Stopped after the worker was cut off ${crashes} times while running the model. Clear the ai_crashes setting to try again.`;
    await setSetting(db, 'ai_crashes', crashes);
  } else if (embedder) {
    await setSetting(db, 'ai_crashes', crashes);
    await setSetting(db, 'ai_attempt', now.toISOString());
    try {
      const r = await embedPendingJobs(db, embedder, { budgetMs: opts.budgetMs ?? 90_000, limit: 5000 });
      waiting = r.waiting;
      if (r.embedded) log(`ai: embedded ${r.embedded} jobs, ${r.waiting} waiting`);
    } catch (e) {
      embeddings = 'error';
      error = (e instanceof Error ? e.message : String(e)).slice(0, 300);
      log(`ai: embeddings failed: ${error}`);
    }
    await db.deleteFrom('settings').where('key', '=', 'ai_attempt').execute();
    await setSetting(db, 'ai_crashes', 0);
  }

  const today = now.toISOString().slice(0, 10);
  let scamModel: AiStatus['scamModel'] = { status: 'off' };
  try {
    if ((await getSetting<string>(db, 'scam_model_trained_on')) !== today) {
      const t = await trainScamModel(db, now);
      await setSetting(db, 'scam_model_trained_on', today);
      if (t.status === 'trained') log(`ai: fraud model trained on ${t.model.examples.scams} scams and ${t.model.examples.safe} safe jobs; recall ${t.model.metrics.recall}`);
      else await setSetting(db, 'scam_model_waiting', { scams: t.scams, safe: t.safe });
    }
    const model = await getSetting<ScamModel>(db, 'scam_model');
    if (model?.weights?.length) {
      const n = await scoreJobsWithModel(db, now);
      if (n) log(`ai: fraud model scored ${n} jobs (shadow mode)`);
      scamModel = { status: 'trained', trainedAt: model.trainedAt, examples: model.examples, metrics: model.metrics };
    } else {
      const w = (await getSetting<{ scams: number; safe: number }>(db, 'scam_model_waiting')) ?? { scams: 0, safe: 0 };
      scamModel = { status: 'waiting', ...w, needed: 15 };
    }
  } catch (e) {
    log(`ai: fraud model failed: ${e instanceof Error ? e.message : String(e)}`);
  }

  const counts = await db
    .selectFrom('jobs')
    .leftJoin('job_embeddings as e', 'e.job_id', 'jobs.id')
    .select((eb) => [eb.fn.countAll<number>().as('live'), eb.fn.count<number>('e.job_id').as('embedded')])
    .where('jobs.status', '=', 'live')
    .executeTakeFirst()
    .catch(() => undefined);
  const status: AiStatus = {
    updatedAt: now.toISOString(),
    embeddings,
    embedModel: embedder?.model ?? null,
    ...(error ? { error } : {}),
    embeddedLiveJobs: Number(counts?.embedded ?? 0),
    liveJobs: Number(counts?.live ?? 0),
    waiting,
    scamModel,
  };
  await setSetting(db, 'ai_status', status);
  return status;
}
