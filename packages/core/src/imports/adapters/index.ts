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
import { recruitee } from './recruitee.js';
import { workingNomads } from './workingnomads.js';
import { remotive } from './remotive.js';
import { jobgether } from './jobgether.js';

export const ADAPTERS: Record<string, Adapter> = Object.fromEntries(
  [remoteOk, jobicy, himalayas, arbeitnow, remoteJobsOrg, greenhouse, lever, ashby, workable, teamtailor, recruitee, workingNomads, remotive, jobgether].map((a) => [a.slug, a]),
);

/** Sources that read one company's board at a time. */
export const ATS_SLUGS = ['greenhouse', 'lever', 'ashby', 'workable', 'teamtailor', 'recruitee'] as const;
