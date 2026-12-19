import type { Adapter } from '../types.js';
import { remoteOk } from './remoteok.js';
import { jobicy } from './jobicy.js';
import { himalayas } from './himalayas.js';
import { arbeitnow } from './arbeitnow.js';
import { greenhouse } from './greenhouse.js';
import { lever } from './lever.js';
import { ashby } from './ashby.js';
import { workable } from './workable.js';
import { remoteJobsOrg } from './remotejobsorg.js';
import { teamtailor } from './teamtailor.js';

export const ADAPTERS: Record<string, Adapter> = Object.fromEntries(
  [remoteOk, jobicy, himalayas, arbeitnow, remoteJobsOrg, greenhouse, lever, ashby, workable, teamtailor].map((a) => [a.slug, a]),
);

/** Sources that read one company's board at a time. */
export const ATS_SLUGS = ['greenhouse', 'lever', 'ashby', 'workable', 'teamtailor'] as const;
