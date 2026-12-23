import { Body, Controller, Get, HttpCode, Inject, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  confirmAlert, consumeLoginToken, createAlert, createLoginToken, createSession, destroySession, emailLayout, escapeHtml,
  findOrCreateUser, staffLogin, completeStaffSetup, submitEmployerJob, unsubscribeAlert, verifyEmployerJob, audit, type Config, type Mailer,
} from '@kjobs/core';
import { alertCreateSchema, isStaffRole, jobPostSchema, magicLinkSchema, staffLoginSchema } from '@kjobs/shared';
import QRCode from 'qrcode';

const staffSetupSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/), password: z.string().min(12).max(200) });
import type { Database } from '@kjobs/db';
import { z } from 'zod';
import { CONFIG, DB, MAILER } from '../tokens.js';
import { ProblemException } from '../http/problem.js';
import { parse } from '../http/validate.js';
import { RateLimiter } from '../http/rate-limit.js';
import { clientIp, sessionToken } from '../http/request.js';
import { Sessions } from './session.js';

const tokenSchema = z.object({ token: z.string().trim().min(16).max(128) });

@Controller()
export class AccountController {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CONFIG) private readonly config: Config,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(RateLimiter) private readonly limiter: RateLimiter,
    @Inject(Sessions) private readonly sessions: Sessions,
  ) {}

  // ---- Job alerts ----

  @Post('alerts')
  @HttpCode(202)
  async createAlert(@Body() body: unknown, @Req() req: Request) {
    this.limiter.check(`alert:${clientIp(req)}`, 5, 3_600_000);
    const input = parse(alertCreateSchema, body);
    const r = await createAlert(this.db, this.mailer, this.config.PUBLIC_URL, input);
    if (r.status === 'limit') throw new ProblemException('duplicate', 'This email already has 10 alerts. Remove one to add another.');
    return { status: 'check_email' };
  }

  @Post('alerts/confirm')
  async confirm(@Body() body: unknown) {
    const alert = await confirmAlert(this.db, parse(tokenSchema, body).token);
    if (!alert) throw new ProblemException('not-found', 'This link has expired or was already used.');
    return { status: 'confirmed' };
  }

  /** Works as the RFC 8058 one-click target (POST with ?token=) and from the page. */
  @Post('alerts/unsubscribe')
  async unsubscribe(@Body() body: unknown, @Query('token') qToken?: string) {
    const token = qToken ?? parse(tokenSchema, body).token;
    await unsubscribeAlert(this.db, token);
    return { status: 'unsubscribed' };
  }

  // ---- Sign-in by email link ----

  @Post('auth/magic-link')
  @HttpCode(202)
  async magicLink(@Body() body: unknown, @Req() req: Request) {
    const { email } = parse(magicLinkSchema, body);
    this.limiter.check(`magic:${clientIp(req)}`, 10, 3_600_000);
    this.limiter.check(`magic:${email}`, 3, 900_000);
    // Staff sign in with a password and authenticator code only, so their addresses get no link.
    // The answer stays the same, so it reveals nothing about which addresses are staff.
    const existing = await this.db.selectFrom('users').select('role').where('email', '=', email).executeTakeFirst();
    if (existing && isStaffRole(existing.role)) return { status: 'check_email' };
    const token = await createLoginToken(this.db, email, 'login');
    const url = `${this.config.PUBLIC_URL}/sign-in/verify?token=${token}`;
    await this.mailer.send({
      to: email,
      subject: 'Your Korrect Jobs sign-in link',
      text: `Sign in to Korrect Jobs: ${url}\n\nThe link works once and expires in 20 minutes. If you didn't ask for it, ignore this email.`,
      html: emailLayout('Sign in to Korrect Jobs', `<p><a href="${escapeHtml(url)}">Sign in to Korrect Jobs</a></p><p>The link works once and expires in 20 minutes. If you didn't ask for it, ignore this email.</p>`),
    });
    // Same answer whether or not the address has an account.
    return { status: 'check_email' };
  }

  @Post('auth/verify')
  async verify(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const used = await consumeLoginToken(this.db, parse(tokenSchema, body).token, 'login');
    if (!used) throw new ProblemException('unauthorized', 'This link has expired or was already used. Ask for a new one.');
    const user = await findOrCreateUser(this.db, used.email);
    // A link made before an address became staff must not open a session for a staff account.
    if (isStaffRole(user.role)) throw new ProblemException('unauthorized', 'Staff sign in with a password and authenticator code.');
    const s = await createSession(this.db, user.id, req.header('user-agent') ?? null);
    this.sessions.setCookie(res, s.token, s.expires);
    return { user: { email: user.email, role: user.role } };
  }

  @Post('auth/logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await destroySession(this.db, sessionToken(req));
    this.sessions.clearCookie(res);
  }

  @Get('auth/me')
  async me(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'private, no-store');
    const u = await this.sessions.user(req);
    return { user: u ? { email: u.email, role: u.role } : null };
  }

  // ---- Staff sign-in: password plus authenticator code ----

  @Post('staff/login')
  async staffLogin(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.limiter.check(`staff:${clientIp(req)}`, 10, 900_000);
    const input = parse(staffLoginSchema, body);
    const r = await staffLogin(this.db, this.config.APP_SECRET, input);
    if (!r.ok) {
      if (r.reason === 'totp_required') return { status: 'totp_required' };
      if (r.reason === 'locked') throw new ProblemException('rate-limited', 'Too many failed tries. Wait 15 minutes.', undefined, { 'Retry-After': '900' });
      throw new ProblemException('unauthorized', 'Email, password or code is wrong.');
    }
    const s = await createSession(this.db, r.user.id, req.header('user-agent') ?? null, true);
    this.sessions.setCookie(res, s.token, s.expires);
    await audit(this.db, r.user.id, 'staff.login', undefined, { ip: clientIp(req) });
    return { status: 'ok', user: { email: r.user.email, role: r.user.role } };
  }

  /** Finishes an emailed staff invite: sets the password and returns the authenticator secret, shown once. */
  @Post('staff/setup')
  async staffSetup(@Body() body: unknown, @Req() req: Request) {
    this.limiter.check(`setup:${clientIp(req)}`, 10, 3_600_000);
    const input = parse(staffSetupSchema, body);
    const r = await completeStaffSetup(this.db, this.config.APP_SECRET, input.token, input.password);
    if (!r) throw new ProblemException('not-found', 'This setup link has expired or was already used. Ask for a new one.');
    const otpauth = `otpauth://totp/${encodeURIComponent(`Korrect Jobs:${r.email}`)}?secret=${r.totpSecret}&issuer=${encodeURIComponent('Korrect Jobs')}&digits=6&period=30`;
    const qrSvg = await QRCode.toString(otpauth, { type: 'svg', margin: 1, width: 220, color: { dark: '#042B52', light: '#FFFFFF' } });
    return { email: r.email, totpSecret: r.totpSecret, otpauth, qrSvg };
  }

  // ---- Employer job posts ----

  @Post('employer/jobs')
  @HttpCode(202)
  async postJob(@Body() body: unknown, @Req() req: Request) {
    this.limiter.check(`post:${clientIp(req)}`, 5, 3_600_000);
    const input = parse(jobPostSchema, body);
    const r = await submitEmployerJob(this.db, this.mailer, this.config.PUBLIC_URL, input);
    if (r.status === 'rejected') throw new ProblemException('validation-error', 'This post looks like it asks applicants for money or private chats. We can’t publish it.');
    return { status: 'check_email' };
  }

  @Post('employer/jobs/verify')
  async verifyJob(@Body() body: unknown) {
    const r = await verifyEmployerJob(this.db, parse(tokenSchema, body).token);
    if (!r) throw new ProblemException('not-found', 'This link has expired or was already used.');
    return r;
  }
}
