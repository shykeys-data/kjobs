import { data, redirect } from 'react-router';
import type { Route } from './+types/legacy-job';
import { getJob } from '@kjobs/core';
import { idFromJobSlug } from '@kjobs/shared';

/** Job links sent before the brief's /job/… URLs went live (alert emails since 12 Dec 2026). */
export async function loader({ params, context }: Route.LoaderArgs) {
  const id = idFromJobSlug(params.slug);
  const job = id ? await getJob(context.db, id, context.country) : null;
  if (!job || job.status === 'pending' || job.status === 'rejected') throw data(null, { status: 404 });
  throw redirect(job.path, 301);
}
