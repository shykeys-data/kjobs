import { sql, type Database } from '@kjobs/db';
import type { SearchQuery } from '@kjobs/shared';
import { applyFilters, cardsQuery, countriesFor, openTo, toCard, toFulltext, type CardRow, type JobCard } from '../jobs.js';
import type { Embedder } from './embedder.js';
import { centroid, dot, fromBuffer, toBuffer, topK } from './vector.js';

/** What gets embedded: title, company and the start of the description. The hash covers what changes. */
const HASH_SQL = sql<string>`SHA2(CONCAT_WS('\n', jobs.title, LEFT(jobs.description_text, 1500)), 256)`;

/**
 * Embeds jobs that have no vector yet, or whose title or description changed since. Live jobs
 * first, newest first, so the pages people see get vectors before anything else.
 */
export async function embedPendingJobs(
  db: Database,
  embedder: Embedder,
  opts: { limit?: number; budgetMs?: number } = {},
): Promise<{ embedded: number; waiting: number }> {
  const started = Date.now();
  const limit = opts.limit ?? 200;
  const budget = opts.budgetMs ?? 120_000;
  const base = () =>
    db
      .selectFrom('jobs')
      .innerJoin('companies', 'companies.id', 'jobs.company_id')
      .leftJoin('job_embeddings as e', 'e.job_id', 'jobs.id')
      .where('jobs.status', 'in', ['live', 'pending'])
      .where((eb) => eb.or([eb('e.job_id', 'is', null), eb('e.model', '!=', embedder.model), eb('e.content_hash', '!=', HASH_SQL)]));
  const rows = await base()
    .select(['jobs.id', 'jobs.title', 'companies.name as company', sql<string>`LEFT(jobs.description_text, 1500)`.as('text'), HASH_SQL.as('hash')])
    .orderBy(sql`jobs.status = 'live'`, 'desc')
    .orderBy('jobs.posted_at', 'desc')
    .limit(limit)
    .execute();
  let embedded = 0;
  for (let i = 0; i < rows.length && Date.now() - started < budget; i += 16) {
    const batch = rows.slice(i, i + 16);
    const vecs = await embedder.embed(batch.map((r) => `${r.title}\n${r.company}\n${r.text ?? ''}`), 'passage');
    for (let j = 0; j < batch.length; j++) {
      const v = vecs[j]!;
      const values = { job_id: batch[j]!.id, model: embedder.model, content_hash: batch[j]!.hash, dims: v.length, vec: toBuffer(v), created_at: new Date() };
      await db
        .insertInto('job_embeddings')
        .values(values)
        .onDuplicateKeyUpdate({ model: values.model, content_hash: values.content_hash, dims: values.dims, vec: values.vec, created_at: values.created_at })
        .execute();
      embedded++;
    }
  }
  const left = await base().select(sql<number>`COUNT(*)`.as('n')).executeTakeFirst();
  return { embedded, waiting: Number(left?.n ?? 0) };
}

/**
 * Vectors of live jobs, held in memory and reloaded every few minutes. A few thousand jobs of
 * 384 numbers is a few megabytes, and comparing against all of them takes milliseconds, so no
 * vector database is needed at this size.
 */
export class VectorCache {
  private vecs = new Map<number, Float32Array>();
  private loadedAt = 0;
  private loading: Promise<void> | null = null;
  constructor(private readonly ttlMs = 5 * 60_000) {}

  get size(): number {
    return this.vecs.size;
  }

  get(id: number): Float32Array | undefined {
    return this.vecs.get(id);
  }

  async ensure(db: Database): Promise<void> {
    if (Date.now() - this.loadedAt < this.ttlMs) return;
    this.loading ??= this.load(db).finally(() => {
      this.loading = null;
    });
    await this.loading;
  }

  invalidate(): void {
    this.loadedAt = 0;
  }

  private async load(db: Database): Promise<void> {
    try {
      const rows = await db
        .selectFrom('job_embeddings as e')
        .innerJoin('jobs', 'jobs.id', 'e.job_id')
        .select(['e.job_id', 'e.vec'])
        .where('jobs.status', '=', 'live')
        .execute();
      const next = new Map<number, Float32Array>();
      for (const r of rows) next.set(Number(r.job_id), fromBuffer(r.vec));
      this.vecs = next;
    } catch {
      // Table not there yet (before migration 006) or the database blinked: keep what we had.
    }
    this.loadedAt = Date.now();
  }
}

/** Absolute floor for "Related roles": below this, two posts share too little meaning to suggest. */
export const RELATED_MIN_SCORE = 0.3;

/** One cache per process, shared by every page. */
export const vectorCache = new VectorCache();

async function cardsInOrder(db: Database, ids: number[], visitor: string): Promise<JobCard[]> {
  if (!ids.length) return [];
  const rows = (await cardsQuery(db).where('jobs.id', 'in', ids).execute()) as CardRow[];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const countries = await countriesFor(db, ids);
  return ids.filter((id) => byId.has(id)).map((id) => toCard(byId.get(id)!, countries.get(id) ?? [], visitor));
}

/** Newest-first ids of live jobs a visitor can apply to, as the pool to rank by meaning. */
async function candidateIds(db: Database, visitor: string, excludeId: number): Promise<number[]> {
  const rows = await db
    .selectFrom('jobs')
    .select('jobs.id')
    .where('jobs.status', '=', 'live')
    .where('jobs.id', '!=', excludeId)
    .where((eb) => openTo(eb, visitor))
    .orderBy('jobs.posted_at', 'desc')
    .limit(5000)
    .execute();
  return rows.map((r) => Number(r.id));
}

/**
 * Jobs closest in meaning to this one, among jobs the visitor can apply to.
 * Returns null when this job has no vector yet, so the caller can fall back.
 */
export async function semanticSimilar(db: Database, jobId: number, visitor: string, limit: number, cache = vectorCache): Promise<JobCard[] | null> {
  await cache.ensure(db);
  const v = cache.get(jobId);
  if (!v) return null;
  const pool = await candidateIds(db, visitor, jobId);
  const ranked = topK(v, pool.flatMap((id) => (cache.get(id) ? [[id, cache.get(id)!] as [number, Float32Array]] : [])), limit);
  return cardsInOrder(db, ranked.map((r) => r.id), visitor);
}

/**
 * "Related roles" under a keyword search: jobs that mean the same thing but don't share the words.
 * Pseudo-relevance feedback: the vectors of the top keyword hits stand in for the query, so no
 * model runs while the page loads. A job qualifies only when it stands out from the pool: at
 * least 1.5 standard deviations above the average candidate (when there are 10 or more), and
 * above an absolute floor.
 */
export async function relatedForSearch(
  db: Database,
  q: SearchQuery,
  visitor: string,
  shownIds: number[],
  limit = 4,
  cache = vectorCache,
): Promise<JobCard[]> {
  if (!q.q || !shownIds.length) return [];
  await cache.ensure(db);
  const seeds = shownIds.slice(0, 5).flatMap((id) => (cache.get(id) ? [cache.get(id)!] : []));
  const c = centroid(seeds);
  if (!c) return [];
  const ft = toFulltext(q.q).boolean;
  let pool = db
    .selectFrom('jobs')
    .select('jobs.id')
    .where(applyFilters({ ...q, q: '' }, { includeWho: true }))
    .where('jobs.id', 'not in', shownIds)
    .orderBy('jobs.posted_at', 'desc')
    .limit(5000);
  if (ft) pool = pool.where(sql<boolean>`NOT MATCH(jobs.title, jobs.description_text) AGAINST (${ft} IN BOOLEAN MODE)`);
  const ids = (await pool.execute()).map((r) => Number(r.id));
  const withVec = ids.flatMap((id) => (cache.get(id) ? [[id, cache.get(id)!] as [number, Float32Array]] : []));
  if (!withVec.length) return [];
  const scores = withVec.map(([, v]) => dot(c, v));
  const mean = scores.reduce((s, x) => s + x, 0) / scores.length;
  const sd = Math.sqrt(scores.reduce((s, x) => s + (x - mean) ** 2, 0) / scores.length);
  // With a handful of candidates the spread means little, so only the absolute floor applies.
  const floor = scores.length >= 10 ? Math.max(RELATED_MIN_SCORE, mean + 1.5 * sd) : RELATED_MIN_SCORE;
  const ranked = topK(c, withVec, limit).filter((r) => r.score >= floor);
  return cardsInOrder(db, ranked.map((r) => r.id), visitor);
}

/**
 * "Similar jobs" on a job page: by meaning when this job has a vector, topped up with the
 * newest jobs in the same field when there aren't enough close matches yet.
 */
export async function similarJobsSmart(
  db: Database,
  job: Pick<JobCard, 'id' | 'categorySlug'>,
  visitor: string,
  limit: number,
  fallback: (exclude: number[]) => Promise<JobCard[]>,
  cache = vectorCache,
): Promise<{ items: JobCard[]; byMeaning: boolean }> {
  const semantic = await semanticSimilar(db, job.id, visitor, limit, cache).catch(() => null);
  if (!semantic?.length) return { items: await fallback([]), byMeaning: false };
  if (semantic.length >= limit) return { items: semantic, byMeaning: true };
  const extra = (await fallback(semantic.map((j) => j.id))).filter((j) => !semantic.some((s) => s.id === j.id));
  return { items: [...semantic, ...extra].slice(0, limit), byMeaning: true };
}
