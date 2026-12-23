import { Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { getSessionUser, type Config, type SessionUser } from '@kjobs/core';
import type { Database } from '@kjobs/db';
import { can, isStaffRole, type Permission } from '@kjobs/shared';
import { CONFIG, DB } from '../tokens.js';
import { ProblemException } from '../http/problem.js';
import { SESSION_COOKIE, sessionToken } from '../http/request.js';

@Injectable()
export class Sessions {
  constructor(@Inject(DB) private readonly db: Database, @Inject(CONFIG) private readonly config: Config) {}

  user(req: Request): Promise<SessionUser | null> {
    return getSessionUser(this.db, sessionToken(req));
  }

  /** Signed-in staff with this permission, or 401/403. Every admin endpoint names the permission it needs. */
  async requireStaff(req: Request, perm: Permission = 'view'): Promise<SessionUser> {
    const u = await this.user(req);
    if (!u) throw new ProblemException('unauthorized');
    if (!isStaffRole(u.role)) throw new ProblemException('forbidden');
    // Only staff sign-in (password plus authenticator code) opens the back office, never an emailed link.
    if (!u.staff) throw new ProblemException('unauthorized', 'Sign in with your password and authenticator code.');
    if (!can(u.role, perm)) throw new ProblemException('forbidden', `Your role (${u.role}) cannot do this.`);
    return u;
  }

  setCookie(res: Response, token: string, expires: Date): void {
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: this.config.APP_ENV !== 'local',
      sameSite: 'lax',
      path: '/',
      expires,
    });
  }

  clearCookie(res: Response): void {
    res.clearCookie(SESSION_COOKIE, { path: '/' });
  }
}
