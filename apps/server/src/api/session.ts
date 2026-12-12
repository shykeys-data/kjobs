import { Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { getSessionUser, type Config, type SessionUser } from '@kjobs/core';
import type { Database } from '@kjobs/db';
import { CONFIG, DB } from '../tokens.js';
import { ProblemException } from '../http/problem.js';
import { SESSION_COOKIE, sessionToken } from '../http/request.js';

@Injectable()
export class Sessions {
  constructor(@Inject(DB) private readonly db: Database, @Inject(CONFIG) private readonly config: Config) {}

  user(req: Request): Promise<SessionUser | null> {
    return getSessionUser(this.db, sessionToken(req));
  }

  async requireStaff(req: Request): Promise<SessionUser> {
    const u = await this.user(req);
    if (!u) throw new ProblemException('unauthorized');
    if (u.role !== 'admin' && u.role !== 'moderator') throw new ProblemException('forbidden');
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
