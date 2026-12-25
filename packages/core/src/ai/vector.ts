/** Small vector helpers. Every stored vector is L2-normalised, so cosine similarity is a dot product. */

export function toBuffer(v: Float32Array): Buffer {
  const b = Buffer.alloc(v.length * 4);
  for (let i = 0; i < v.length; i++) b.writeFloatLE(v[i]!, i * 4);
  return b;
}

export function fromBuffer(b: Buffer | Uint8Array): Float32Array {
  const buf = Buffer.isBuffer(b) ? b : Buffer.from(b);
  const v = new Float32Array(buf.length / 4);
  for (let i = 0; i < v.length; i++) v[i] = buf.readFloatLE(i * 4);
  return v;
}

export function normalize(v: Float32Array): Float32Array {
  let n = 0;
  for (let i = 0; i < v.length; i++) n += v[i]! * v[i]!;
  n = Math.sqrt(n) || 1;
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i]! / n;
  return out;
}

export function dot(a: Float32Array, b: Float32Array): number {
  const n = Math.min(a.length, b.length);
  let s = 0;
  for (let i = 0; i < n; i++) s += a[i]! * b[i]!;
  return s;
}

/** Normalised mean of several vectors: the "average meaning" of a set of jobs. */
export function centroid(vs: Float32Array[]): Float32Array | null {
  if (!vs.length) return null;
  const out = new Float32Array(vs[0]!.length);
  for (const v of vs) for (let i = 0; i < out.length; i++) out[i]! += v[i] ?? 0;
  return normalize(out);
}

/** Top `k` ids by similarity to `query`, highest first. */
export function topK(query: Float32Array, candidates: Iterable<[number, Float32Array]>, k: number): { id: number; score: number }[] {
  const scored: { id: number; score: number }[] = [];
  for (const [id, v] of candidates) scored.push({ id, score: dot(query, v) });
  scored.sort((a, b) => b.score - a.score || b.id - a.id);
  return scored.slice(0, k);
}

/**
 * Reciprocal rank fusion: merges ranked lists without needing their scores to share a scale.
 * k = 60 is the constant from Cormack, Clarke and Buettcher (2009).
 */
export function rrf(lists: number[][], k = 60): number[] {
  const score = new Map<number, number>();
  for (const list of lists) list.forEach((id, rank) => score.set(id, (score.get(id) ?? 0) + 1 / (k + rank + 1)));
  return [...score.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]).map(([id]) => id);
}
