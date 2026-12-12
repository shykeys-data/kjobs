import type { Database } from '@kjobs/db';
import { sql } from 'kysely';

/**
 * A small job queue in MySQL, since shared hosting has no Redis. The cron worker
 * claims due tasks with FOR UPDATE SKIP LOCKED, so two overlapping runs never take
 * the same task.
 */
export async function enqueue(db: Database, type: string, payload: Record<string, unknown>, runAt: Date = new Date()): Promise<void> {
  // DATETIME rounds to whole seconds (half a second can round up); store the floor so a task is due at once.
  const at = new Date(Math.floor(runAt.getTime() / 1000) * 1000);
  await db.insertInto('tasks').values({ type, payload: JSON.stringify(payload), run_at: at }).execute();
}

export interface ClaimedTask {
  id: number;
  type: string;
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
}

export async function claimTasks(db: Database, workerId: string, limit = 20, now = new Date()): Promise<ClaimedTask[]> {
  return db.transaction().execute(async (trx) => {
    const rows = await sql<{ id: number; type: string; payload: unknown; attempts: number; max_attempts: number }>`
      SELECT id, type, payload, attempts, max_attempts FROM tasks
      WHERE status = 'queued' AND run_at <= ${now}
      ORDER BY run_at, id
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED`.execute(trx);
    if (rows.rows.length === 0) return [];
    await trx
      .updateTable('tasks')
      .set({ status: 'running', locked_at: now, locked_by: workerId, attempts: sql`attempts + 1` })
      .where('id', 'in', rows.rows.map((r) => r.id))
      .execute();
    return rows.rows.map((r) => ({
      id: r.id,
      type: r.type,
      payload: (typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload) as Record<string, unknown>,
      attempts: r.attempts + 1,
      max_attempts: r.max_attempts,
    }));
  });
}

export async function completeTask(db: Database, id: number): Promise<void> {
  await db.updateTable('tasks').set({ status: 'done', finished_at: new Date(), locked_at: null }).where('id', '=', id).execute();
}

/** Retries with backoff (1, 4, 9, 16 minutes); fails for good after max_attempts. */
export async function failTask(db: Database, task: ClaimedTask, error: string): Promise<void> {
  const final = task.attempts >= task.max_attempts;
  await db
    .updateTable('tasks')
    .set({
      status: final ? 'failed' : 'queued',
      last_error: error.slice(0, 1000),
      locked_at: null,
      run_at: new Date(Date.now() + task.attempts * task.attempts * 60_000),
      finished_at: final ? new Date() : null,
    })
    .where('id', '=', task.id)
    .execute();
}

/** Tasks stuck in "running" (a worker died mid-run) go back to the queue after 15 minutes. */
export async function releaseStuckTasks(db: Database, now = new Date()): Promise<number> {
  const r = await db
    .updateTable('tasks')
    .set({ status: 'queued', locked_at: null, locked_by: null })
    .where('status', '=', 'running')
    .where('locked_at', '<', new Date(now.getTime() - 15 * 60_000))
    .executeTakeFirst();
  return Number(r.numUpdatedRows ?? 0);
}

/** Old finished tasks are removed after 14 days to keep the table small. */
export async function pruneTasks(db: Database, now = new Date()): Promise<void> {
  await db.deleteFrom('tasks').where('status', 'in', ['done', 'failed']).where('finished_at', '<', new Date(now.getTime() - 14 * 86_400_000)).execute();
}
