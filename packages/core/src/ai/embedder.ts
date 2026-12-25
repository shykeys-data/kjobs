import { lsaVector, termIndex, type LsaModel } from './lsa.js';

/** Turns text into unit-length vectors. Production uses the LSA model trained on our posts; tests use a fake. */
export interface Embedder {
  readonly model: string;
  embed(texts: string[], kind: 'passage' | 'query'): Promise<Float32Array[]>;
}

/** The model name changes with every retrain, so vectors from an older model are rebuilt. */
export function lsaModelName(m: LsaModel): string {
  return `lsa-${m.dims}d-${m.trainedAt.slice(0, 16)}`;
}

export function createLsaEmbedder(m: LsaModel): Embedder {
  const index = termIndex(m);
  return {
    model: lsaModelName(m),
    async embed(texts) {
      return texts.map((t) => lsaVector(m, t, index));
    },
  };
}
