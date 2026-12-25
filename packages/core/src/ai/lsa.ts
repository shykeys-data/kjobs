/**
 * Latent semantic analysis, trained on our own job posts. No downloads and no native packages:
 * TF-IDF over the corpus, then a randomized truncated SVD (Halko, Martinsson and Tropp, 2011)
 * reduces each post to a short "meaning" vector. Words that appear in similar posts (react,
 * frontend, javascript) end up pointing the same way, so posts match without sharing words.
 */

const STOP = new Set(
  (
    'a an and are as at be been but by for from has have he her his i if in into is it its me my no not of on or our she so than that the their them then there these they this to was we were what when where which who will with you your ' +
    'will can may must also all any about over more most other such only own same very just able per via within across including ' +
    'le la les un une des du de et en est pour par sur au aux dans que qui ne pas nous vous vos nos ce cette ces son sa ses leur leurs avec sans plus etre avoir ' +
    'job jobs role team work working company position candidate candidates apply application looking join opportunity experience years year strong good'
  ).split(' '),
);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/c\+\+/g, 'cplusplus')
    .replace(/c#/g, 'csharp')
    .replace(/\.net\b/g, 'dotnet')
    .replace(/node\.js/g, 'nodejs')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && w.length <= 30 && !STOP.has(w) && !/^\d+$/.test(w));
}

export interface LsaModel {
  trainedAt: string;
  dims: number;
  terms: string[];
  idf: Float32Array;
  /** Term vectors already divided by the singular values (terms x dims, row-major): a post's vector is the sum of its weighted term rows. */
  termVecs: Float32Array;
  docs: number;
}

interface Sparse {
  rows: number;
  cols: number;
  /** Column-compressed: for document j, entries colPtr[j]..colPtr[j+1]. */
  colPtr: Int32Array;
  rowIdx: Int32Array;
  vals: Float32Array;
}

/** A tiny seeded generator, so training is repeatable for the same posts. */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) / 4294967296) * 2 - 1;
  };
}

/** Y (rows x k) = A (rows x cols) * X (cols x k). */
function mulAX(A: Sparse, X: Float64Array, k: number): Float64Array {
  const Y = new Float64Array(A.rows * k);
  for (let j = 0; j < A.cols; j++) {
    for (let p = A.colPtr[j]!; p < A.colPtr[j + 1]!; p++) {
      const r = A.rowIdx[p]!;
      const v = A.vals[p]!;
      for (let c = 0; c < k; c++) Y[r * k + c]! += v * X[j * k + c]!;
    }
  }
  return Y;
}

/** Z (cols x k) = A^T (cols x rows) * Q (rows x k). */
function mulATQ(A: Sparse, Q: Float64Array, k: number): Float64Array {
  const Z = new Float64Array(A.cols * k);
  for (let j = 0; j < A.cols; j++) {
    for (let p = A.colPtr[j]!; p < A.colPtr[j + 1]!; p++) {
      const r = A.rowIdx[p]!;
      const v = A.vals[p]!;
      for (let c = 0; c < k; c++) Z[j * k + c]! += v * Q[r * k + c]!;
    }
  }
  return Z;
}

/** Orthonormalises the k columns of M (n x k) in place, modified Gram-Schmidt. */
function orthonormalize(M: Float64Array, n: number, k: number): void {
  for (let c = 0; c < k; c++) {
    for (let prev = 0; prev < c; prev++) {
      let d = 0;
      for (let i = 0; i < n; i++) d += M[i * k + c]! * M[i * k + prev]!;
      for (let i = 0; i < n; i++) M[i * k + c]! -= d * M[i * k + prev]!;
    }
    let norm = 0;
    for (let i = 0; i < n; i++) norm += M[i * k + c]! ** 2;
    norm = Math.sqrt(norm) || 1;
    for (let i = 0; i < n; i++) M[i * k + c]! /= norm;
  }
}

/** Eigen-decomposition of a small symmetric matrix (k x k) by cyclic Jacobi rotations. */
function jacobiEigen(S: Float64Array, k: number): { values: Float64Array; vectors: Float64Array } {
  const A = Float64Array.from(S);
  const V = new Float64Array(k * k);
  for (let i = 0; i < k; i++) V[i * k + i] = 1;
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < k; p++) for (let q = p + 1; q < k; q++) off += A[p * k + q]! ** 2;
    if (off < 1e-18) break;
    for (let p = 0; p < k; p++) {
      for (let q = p + 1; q < k; q++) {
        const apq = A[p * k + q]!;
        if (Math.abs(apq) < 1e-15) continue;
        const theta = (A[q * k + q]! - A[p * k + p]!) / (2 * apq);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let r = 0; r < k; r++) {
          const arp = A[r * k + p]!;
          const arq = A[r * k + q]!;
          A[r * k + p] = c * arp - s * arq;
          A[r * k + q] = s * arp + c * arq;
        }
        for (let r = 0; r < k; r++) {
          const apr = A[p * k + r]!;
          const aqr = A[q * k + r]!;
          A[p * k + r] = c * apr - s * aqr;
          A[q * k + r] = s * apr + c * aqr;
        }
        for (let r = 0; r < k; r++) {
          const vrp = V[r * k + p]!;
          const vrq = V[r * k + q]!;
          V[r * k + p] = c * vrp - s * vrq;
          V[r * k + q] = s * vrp + c * vrq;
        }
      }
    }
  }
  const values = new Float64Array(k);
  for (let i = 0; i < k; i++) values[i] = A[i * k + i]!;
  return { values, vectors: V };
}

export interface TrainOptions {
  dims?: number;
  maxTerms?: number;
  minDf?: number;
  maxDfRatio?: number;
  seed?: number;
  now?: Date;
}

/**
 * Learns term vectors from documents. `docs` are already-joined texts (title repeated to weigh
 * it more). Returns null when there are too few documents to learn anything useful.
 */
export function trainLsa(docs: string[], opts: TrainOptions = {}): LsaModel | null {
  const tokenized = docs.map(tokenize);
  const df = new Map<string, number>();
  for (const toks of tokenized) for (const t of new Set(toks)) df.set(t, (df.get(t) ?? 0) + 1);
  const minDf = opts.minDf ?? 2;
  const maxDf = Math.max(minDf + 1, Math.floor((opts.maxDfRatio ?? 0.5) * docs.length));
  const terms = [...df.entries()]
    .filter(([, n]) => n >= minDf && n <= maxDf)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, opts.maxTerms ?? 20_000)
    .map(([t]) => t);
  const dims = Math.min(opts.dims ?? 96, Math.floor(docs.length / 3), terms.length - 1);
  if (docs.length < 12 || dims < 4) return null;

  const index = new Map(terms.map((t, i) => [t, i]));
  const idf = new Float32Array(terms.length);
  terms.forEach((t, i) => (idf[i] = Math.log((1 + docs.length) / (1 + df.get(t)!)) + 1));

  // TF-IDF with sublinear term frequency, each document scaled to unit length.
  const colPtr = new Int32Array(docs.length + 1);
  const rowIdx: number[] = [];
  const vals: number[] = [];
  tokenized.forEach((toks, j) => {
    const tf = new Map<number, number>();
    for (const t of toks) {
      const i = index.get(t);
      if (i !== undefined) tf.set(i, (tf.get(i) ?? 0) + 1);
    }
    const entries = [...tf.entries()].map(([i, n]) => [i, (1 + Math.log(n)) * idf[i]!] as const);
    const norm = Math.sqrt(entries.reduce((s, [, v]) => s + v * v, 0)) || 1;
    for (const [i, v] of entries) {
      rowIdx.push(i);
      vals.push(v / norm);
    }
    colPtr[j + 1] = rowIdx.length;
  });
  const A: Sparse = { rows: terms.length, cols: docs.length, colPtr, rowIdx: Int32Array.from(rowIdx), vals: Float32Array.from(vals) };

  // Randomized range finder with two power iterations, oversampled by 10.
  const k = Math.min(dims + 10, docs.length, terms.length);
  const rand = rng(opts.seed ?? 42);
  const omega = new Float64Array(A.cols * k);
  for (let i = 0; i < omega.length; i++) omega[i] = rand();
  let Q = mulAX(A, omega, k);
  orthonormalize(Q, A.rows, k);
  for (let it = 0; it < 2; it++) {
    const Z = mulATQ(A, Q, k);
    orthonormalize(Z, A.cols, k);
    Q = mulAX(A, Z, k);
    orthonormalize(Q, A.rows, k);
  }
  // B = Q^T A (k x cols); B B^T = (A^T Q)^T (A^T Q).
  const Bt = mulATQ(A, Q, k);
  const BBt = new Float64Array(k * k);
  for (let j = 0; j < A.cols; j++) for (let a = 0; a < k; a++) for (let b = a; b < k; b++) BBt[a * k + b]! += Bt[j * k + a]! * Bt[j * k + b]!;
  for (let a = 0; a < k; a++) for (let b = 0; b < a; b++) BBt[a * k + b] = BBt[b * k + a]!;
  const { values, vectors } = jacobiEigen(BBt, k);
  const order = [...values.keys()].sort((a, b) => values[b]! - values[a]!).slice(0, dims);

  // U = Q * Ub; fold-in vectors are U / sigma, so a document maps to U^T x / sigma.
  const termVecs = new Float32Array(terms.length * dims);
  order.forEach((col, d) => {
    const sigma = Math.sqrt(Math.max(values[col]!, 1e-12));
    for (let i = 0; i < terms.length; i++) {
      let u = 0;
      for (let c = 0; c < k; c++) u += Q[i * k + c]! * vectors[c * k + col]!;
      termVecs[i * dims + d] = u / sigma;
    }
  });
  return { trainedAt: (opts.now ?? new Date()).toISOString(), dims, terms, idf, termVecs, docs: docs.length };
}

/** A document's meaning vector: TF-IDF weights times the term vectors, unit length. Zero vector if no known words. */
export function lsaVector(model: LsaModel, text: string, index = termIndex(model)): Float32Array {
  const tf = new Map<number, number>();
  for (const t of tokenize(text)) {
    const i = index.get(t);
    if (i !== undefined) tf.set(i, (tf.get(i) ?? 0) + 1);
  }
  const v = new Float32Array(model.dims);
  for (const [i, n] of tf) {
    const w = (1 + Math.log(n)) * model.idf[i]!;
    for (let d = 0; d < model.dims; d++) v[d]! += w * model.termVecs[i * model.dims + d]!;
  }
  let norm = 0;
  for (let d = 0; d < model.dims; d++) norm += v[d]! ** 2;
  norm = Math.sqrt(norm);
  if (norm > 0) for (let d = 0; d < model.dims; d++) v[d]! /= norm;
  return v;
}

const indexes = new WeakMap<LsaModel, Map<string, number>>();
export function termIndex(model: LsaModel): Map<string, number> {
  let m = indexes.get(model);
  if (!m) {
    m = new Map(model.terms.map((t, i) => [t, i]));
    indexes.set(model, m);
  }
  return m;
}

/** Packs a model into one buffer for the database: a JSON header, then the float arrays. */
export function packLsa(model: LsaModel): Buffer {
  const header = Buffer.from(JSON.stringify({ trainedAt: model.trainedAt, dims: model.dims, terms: model.terms, docs: model.docs }), 'utf8');
  const out = Buffer.alloc(4 + header.length + model.idf.byteLength + model.termVecs.byteLength);
  out.writeUInt32LE(header.length, 0);
  header.copy(out, 4);
  Buffer.from(model.idf.buffer, model.idf.byteOffset, model.idf.byteLength).copy(out, 4 + header.length);
  Buffer.from(model.termVecs.buffer, model.termVecs.byteOffset, model.termVecs.byteLength).copy(out, 4 + header.length + model.idf.byteLength);
  return out;
}

export function unpackLsa(buf: Buffer): LsaModel {
  const len = buf.readUInt32LE(0);
  const h = JSON.parse(buf.subarray(4, 4 + len).toString('utf8')) as { trainedAt: string; dims: number; terms: string[]; docs: number };
  const off = 4 + len;
  const nTerms = h.terms.length;
  const copy = (start: number, count: number) => {
    const f = new Float32Array(count);
    for (let i = 0; i < count; i++) f[i] = buf.readFloatLE(start + i * 4);
    return f;
  };
  return { ...h, idf: copy(off, nTerms), termVecs: copy(off + nTerms * 4, nTerms * h.dims) };
}
