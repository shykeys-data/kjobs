import { hash, verify } from '@node-rs/argon2';
import type { Database, Role, StaffRole } from '@kjobs/db';
import { isStaffRole } from '@kjobs/shared';
import { decrypt, encrypt, newTotpSecret, randomToken, sha256, totpStep } from './util/crypto.js';

export const SESSION_DAYS = 30;
export const STAFF_SESSION_HOURS = 12;
const LOGIN_TOKEN_MINUTES = 20;
/** Employers often confirm a job post later in the day, so their link lasts 24 hours. */
const EMPLOYER_TOKEN_MINUTES = 24 * 60;
const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;

export interface SessionUser {
  id: number;
  email: string;
  role: Role;
  /** True only when the session came from staff sign-in. Admin access needs it. */
  staff?: boolean;
}

/** Argon2id with OWASP's minimum: 19 MiB, 2 passes. */
export function hashPassword(password: string): Promise<string> {
  return hash(password, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });
}

/** Creates a session and returns the raw cookie value. Only its SHA-256 is stored. */
export async function createSession(db: Database, userId: number, userAgent: string | null, staff = false): Promise<{ token: string; expires: Date }> {
  const token = randomToken();
  const expires = new Date(Date.now() + (staff ? STAFF_SESSION_HOURS * 3_600_000 : SESSION_DAYS * 86_400_000));
  await db.insertInto('sessions').values({ id_hash: sha256(token), user_id: userId, staff: staff ? 1 : 0, expires_at: expires, user_agent: userAgent?.slice(0, 255) ?? null }).execute();
  return { token, expires };
}

export async function getSessionUser(db: Database, token: string | undefined | null): Promise<SessionUser | null> {
  if (!token || token.length > 200) return null;
  const row = await db
    .selectFrom('sessions')
    .innerJoin('users', 'users.id', 'sessions.user_id')
    .select(['users.id', 'users.email', 'users.role', 'sessions.staff', 'sessions.expires_at', 'sessions.last_seen_at'])
    .where('sessions.id_hash', '=', sha256(token))
    .where('users.disabled_at', 'is', null)
    .executeTakeFirst();
  if (!row || new Date(row.expires_at) < new Date()) return null;
  if (Date.now() - new Date(row.last_seen_at).getTime() > 3_600_000) {
    await db.updateTable('sessions').set({ last_seen_at: new Date() }).where('id_hash', '=', sha256(token)).execute();
  }
  return { id: row.id, email: row.email, role: row.role, staff: Number(row.staff) === 1 };
}

export async function destroySession(db: Database, token: string | undefined | null): Promise<void> {
  if (token) await db.deleteFrom('sessions').where('id_hash', '=', sha256(token)).execute();
}

/** One-time sign-in link for job seekers and employers. Returns the raw token for the email. */
export async function createLoginToken(db: Database, email: string, purpose: 'login' | 'alert_confirm' | 'employer_verify' | 'staff_invite', refId: number | null = null, meta: string | null = null): Promise<string> {
  const token = randomToken();
  await db
    .insertInto('login_tokens')
    .values({ token_hash: sha256(token), email, purpose, ref_id: refId, meta, expires_at: new Date(Date.now() + (purpose === 'employer_verify' || purpose === 'staff_invite' ? EMPLOYER_TOKEN_MINUTES : LOGIN_TOKEN_MINUTES) * 60_000) })
    .execute();
  return token;
}

/** Uses a token once. Returns its email and reference, or null when invalid, used or expired. */
export async function consumeLoginToken(db: Database, token: string, purpose: 'login' | 'alert_confirm' | 'employer_verify' | 'staff_invite'): Promise<{ email: string; refId: number | null; meta: string | null } | null> {
  if (!token || token.length > 200) return null;
  const h = sha256(token);
  const row = await db.selectFrom('login_tokens').selectAll().where('token_hash', '=', h).where('purpose', '=', purpose).executeTakeFirst();
  if (!row || row.used_at || new Date(row.expires_at) < new Date()) return null;
  const r = await db.updateTable('login_tokens').set({ used_at: new Date() }).where('token_hash', '=', h).where('used_at', 'is', null).executeTakeFirst();
  if (Number(r.numUpdatedRows ?? 0) !== 1) return null;
  return { email: row.email, refId: row.ref_id, meta: row.meta ?? null };
}

export async function findOrCreateUser(db: Database, email: string, role: Role = 'seeker'): Promise<SessionUser> {
  const existing = await db.selectFrom('users').select(['id', 'email', 'role']).where('email', '=', email).executeTakeFirst();
  if (existing) return existing;
  const r = await db.insertInto('users').values({ email, role, email_verified_at: new Date() }).executeTakeFirstOrThrow();
  return { id: Number(r.insertId), email, role };
}

export type StaffLoginResult =
  | { ok: true; user: SessionUser }
  | { ok: false; reason: 'invalid' | 'locked' | 'totp_required' };

/**
 * Staff sign-in: password plus an authenticator code. Five wrong tries lock the
 * account for 15 minutes. The same message covers unknown email and wrong password.
 */
export async function staffLogin(db: Database, secret: string, input: { email: string; password: string; totp?: string }): Promise<StaffLoginResult> {
  const u = await db.selectFrom('users').selectAll().where('email', '=', input.email).executeTakeFirst();
  if (!u || !u.password_hash || !isStaffRole(u.role) || u.disabled_at) {
    // Spend the same time as a real check so response timing reveals nothing.
    await verify('$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$4lS7ERuB/CxUeGFYzqZGtUvTZ3ghlUQhVhxvQsVWqSE', input.password).catch(() => false);
    return { ok: false, reason: 'invalid' };
  }
  if (u.locked_until && new Date(u.locked_until) > new Date()) return { ok: false, reason: 'locked' };
  // A wrong password and a wrong authenticator code both count toward the lock.
  const fail = async (): Promise<StaffLoginResult> => {
    const failed = u.failed_logins + 1;
    await db
      .updateTable('users')
      .set({ failed_logins: failed >= MAX_FAILED_LOGINS ? 0 : failed, locked_until: failed >= MAX_FAILED_LOGINS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null })
      .where('id', '=', u.id)
      .execute();
    return { ok: false, reason: 'invalid' };
  };
  const passwordOk = await verify(u.password_hash, input.password).catch(() => false);
  if (!passwordOk) return fail();
  let step: number | null = null;
  if (u.totp_secret_enc) {
    if (!input.totp) return { ok: false, reason: 'totp_required' };
    step = totpStep(decrypt(u.totp_secret_enc, secret), input.totp);
    // A code works once: a step at or before the last one used is refused.
    if (step === null || (u.totp_last_step != null && step <= Number(u.totp_last_step))) return fail();
  }
  let done = db
    .updateTable('users')
    .set({ failed_logins: 0, locked_until: null, last_login_at: new Date(), ...(step !== null ? { totp_last_step: step } : {}) })
    .where('id', '=', u.id);
  // Two sign-ins racing with the same code: only the first one to save the step gets in.
  if (step !== null) done = done.where((eb) => eb.or([eb('totp_last_step', 'is', null), eb('totp_last_step', '<', step)]));
  const saved = await done.executeTakeFirst();
  if (step !== null && Number(saved.numUpdatedRows ?? 0) !== 1) return { ok: false, reason: 'invalid' };
  return { ok: true, user: { id: u.id, email: u.email, role: u.role } };
}

/** Creates or resets a staff account from the command line. Returns the TOTP secret to add to an authenticator app. */
export async function setStaffAccount(db: Database, secret: string, email: string, password: string, role: StaffRole, invitedBy: number | null = null): Promise<{ totpSecret: string }> {
  if (password.length < 12) throw new Error('Use a password of at least 12 characters.');
  const totpSecret = newTotpSecret();
  const values = { password_hash: await hashPassword(password), totp_secret_enc: encrypt(totpSecret, secret), totp_last_step: null, role, failed_logins: 0, locked_until: null, disabled_at: null, ...(invitedBy ? { invited_by: invitedBy } : {}) };
  const existing = await db.selectFrom('users').select('id').where('email', '=', email).executeTakeFirst();
  if (existing) await db.updateTable('users').set(values).where('id', '=', existing.id).execute();
  else await db.insertInto('users').values({ email, email_verified_at: new Date(), ...values }).execute();
  return { totpSecret };
}

export async function audit(db: Database, userId: number | null, action: string, target?: { type: string; id: string | number }, detail?: Record<string, unknown>): Promise<void> {
  await db
    .insertInto('audit_log')
    .values({ user_id: userId, action, target_type: target?.type ?? null, target_id: target ? String(target.id) : null, detail: detail ? JSON.stringify(detail) : null })
    .execute();
}
