import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalize } from './vector.js';

/** Turns text into vectors. The worker uses the local model; tests use a fake. */
export interface Embedder {
  readonly model: string;
  embed(texts: string[], kind: 'passage' | 'query'): Promise<Float32Array[]>;
}

/** Default model: multilingual (English and French), 384 numbers per text, about 120 MB quantised. */
export const DEFAULT_EMBED_MODEL = 'Xenova/multilingual-e5-small';

export function modelDir(dir: string): string {
  return isAbsolute(dir) ? dir : resolve(fileURLToPath(new URL('../../../../', import.meta.url)), dir);
}

/**
 * Runs an ONNX sentence-embedding model inside Node with transformers.js. The model downloads
 * once into `dir` (shared between releases) and loads lazily on first use. One CPU thread, so a
 * shared host isn't starved. E5 models expect "query: " and "passage: " prefixes.
 */
export function createLocalEmbedder(opts: { model?: string; dir: string }): Embedder {
  const model = opts.model ?? DEFAULT_EMBED_MODEL;
  type Extractor = (texts: string[], o: { pooling: 'mean'; normalize: boolean }) => Promise<{ data: Float32Array; dims: number[] }>;
  let loading: Promise<Extractor> | null = null;
  const load = async (): Promise<Extractor> => {
    const t = await import('@huggingface/transformers');
    t.env.cacheDir = modelDir(opts.dir);
    t.env.allowLocalModels = true;
    const extractor = await t.pipeline('feature-extraction', model, {
      dtype: 'q8',
      session_options: { intraOpNumThreads: 1, interOpNumThreads: 1 },
    } as never);
    return extractor as unknown as Extractor;
  };
  return {
    model,
    async embed(texts, kind) {
      if (!texts.length) return [];
      loading ??= load().catch((e) => {
        loading = null;
        throw e;
      });
      const extract = await loading;
      const out: Float32Array[] = [];
      for (let i = 0; i < texts.length; i += 8) {
        const batch = texts.slice(i, i + 8).map((t) => `${kind}: ${t}`);
        const res = await extract(batch, { pooling: 'mean', normalize: true });
        const dims = res.dims.at(-1)!;
        for (let j = 0; j < batch.length; j++) out.push(normalize(res.data.slice(j * dims, (j + 1) * dims)));
      }
      return out;
    },
  };
}
