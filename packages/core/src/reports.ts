import type { ReportCreate } from '@kjobs/shared';
import type { Database } from '@kjobs/db';
import { sha256 } from './util/crypto.js';

const MAX_REPORTS_PER_HOUR = 5;
/** This many open scam or fee reports hide a job until a moderator looks. */
const AUTO_HIDE_REPORTS = 3;

export async function createReport(db: Database, jobId: number, input: ReportCreate, ip: string, secret: string): Promise<'ok' | 'rate_limited' | 'not_found'> {
  const job = await db.selectFrom('jobs').select(['id', 'status']).where('id', '=', jobId).executeTakeFirst();
  if (!job) return 'not_found';
  const ipHash = sha256(`${secret}:${ip}`);
  const recent = await db
    .selectFrom('reports')
    .select((eb) => eb.fn.countAll<number>().as('n'))
    .where('ip_hash', '=', ipHash)
    .where('created_at', '>', new Date(Date.now() - 3_600_000))
    .executeTakeFirst();
  if (Number(recent?.n ?? 0) >= MAX_REPORTS_PER_HOUR) return 'rate_limited';
  await db.insertInto('reports').values({ job_id: jobId, reason: input.reason, detail: input.detail || null, email: input.email ?? null, ip_hash: ipHash }).execute();
  if (input.reason === 'scam' || input.reason === 'fee_requested') {
    const open = await db
      .selectFrom('reports')
      .select((eb) => eb.fn.count<number>('ip_hash').distinct().as('n'))
      .where('job_id', '=', jobId)
      .where('status', '=', 'open')
      .where('reason', 'in', ['scam', 'fee_requested'])
      .executeTakeFirst();
    if (Number(open?.n ?? 0) >= AUTO_HIDE_REPORTS && job.status === 'live') {
      await db.updateTable('jobs').set({ status: 'pending' }).where('id', '=', jobId).execute();
    }
  }
  return 'ok';
}
