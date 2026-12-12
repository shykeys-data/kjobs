import type { z } from 'zod';
import { ProblemException } from './problem.js';

/** Parses input with a zod schema; failures become a 422 listing each field. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input ?? {});
  if (r.success) return r.data;
  const errors = r.error.issues.map((i) => ({ field: i.path.join('.') || '(body)', message: i.message }));
  throw new ProblemException('validation-error', 'Some fields need fixing.', errors);
}
