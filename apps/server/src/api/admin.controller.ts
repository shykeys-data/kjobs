import { Body, Controller, Get, HttpCode, Inject, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  addAtsCompany, adminJob, adminJobs, alertStats, approveJob, atsCompanies, auditLog, cancelStaffInvite, changeStaffRole, closeJob, dashboardStats, dismissReport,
  editJob, importRuns, setMonthlyReport, setAutoVet, inviteStaff, listStaff, moderationQueue, openReports, overview, rejectJob, removeStaff, reopenJob, runCompanyNow, runSourceNow, setCompanyFeed,
  setSourceEnabled, sourcesOverview, StaffRuleError, verifyCompany, type Config, type Mailer,
} from '@kjobs/core';
import { CATEGORIES, STAFF_ROLES, STAFF_ROLE_INFO, countryCode, grantableRoles, permissionsOf } from '@kjobs/shared';
import type { Database } from '@kjobs/db';
import { z } from 'zod';
import { CONFIG, DB, MAILER } from '../tokens.js';
import { ProblemException } from '../http/problem.js';
import { parse } from '../http/validate.js';
import { Sessions } from './session.js';

const eligibility = z.enum(['COUNTRIES', 'AFRICA', 'EMEA', 'WORLDWIDE']);
const approveSchema = z.object({ eligibility: eligibility.optional(), countries: z.array(countryCode).max(54).optional() });
const rejectSchema = z.object({ reason: z.string().trim().min(3).max(300) });
const sourceSchema = z.object({ enabled: z.boolean() });
const companySchema = z.object({
  name: z.string().trim().min(2).max(120),
  website: z.union([z.literal(''), z.string().trim().url().max(300)]),
  atsType: z.enum(['greenhouse', 'lever', 'ashby', 'workable', 'teamtailor', 'recruitee']),
  atsToken: z.string().trim().regex(/^[A-Za-z0-9._-]{1,80}$/),
});
const jobsQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['all', 'pending', 'live', 'rejected', 'closed']).optional(),
  source: z.string().regex(/^[a-z0-9-]{1,60}$/).optional(),
  category: z.string().max(60).optional(),
  page: z.coerce.number().int().min(1).max(200).optional(),
});
const editSchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  category: z.enum(CATEGORIES.map((c) => c.slug) as [string, ...string[]]).optional(),
  eligibility: eligibility.optional(),
  countries: z.array(countryCode).max(54).optional(),
});
const role = z.enum(STAFF_ROLES);
const inviteSchema = z.object({ email: z.string().trim().toLowerCase().email().max(254), role });
const roleSchema = z.object({ role });
const cancelSchema = z.object({ email: z.string().trim().toLowerCase().email().max(254) });

/** Staff only. Each endpoint names the permission it needs; every write lands in audit_log. */
@Controller('admin')
export class AdminController {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(Sessions) private readonly sessions: Sessions,
    @Inject(CONFIG) private readonly config: Config,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}

  /** Who is signed in and what they may do. The admin screen hides what the role can't use. */
  @Get('me')
  async me(@Req() req: Request) {
    const u = await this.sessions.requireStaff(req);
    return { id: u.id, email: u.email, role: u.role, permissions: permissionsOf(u.role), grantable: grantableRoles(u.role), roles: STAFF_ROLE_INFO, categories: CATEGORIES.map((c) => ({ slug: c.slug, name: c.name })) };
  }

  @Get('stats')
  async stats(@Req() req: Request) {
    await this.sessions.requireStaff(req);
    return dashboardStats(this.db);
  }

  @Get('overview')
  async overview(@Req() req: Request) {
    await this.sessions.requireStaff(req);
    return overview(this.db);
  }

  // ---- Moderation ----

  @Get('queue')
  async queue(@Req() req: Request) {
    await this.sessions.requireStaff(req);
    return { items: await moderationQueue(this.db) };
  }

  @Post('jobs/:id/approve')
  async approve(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'moderate');
    const b = parse(approveSchema, body);
    if (!(await approveJob(this.db, id, staff.id, b.eligibility, b.countries))) throw new ProblemException('not-found');
    return { status: 'live' };
  }

  @Post('jobs/:id/reject')
  async reject(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'moderate');
    if (!(await rejectJob(this.db, id, staff.id, parse(rejectSchema, body).reason))) throw new ProblemException('not-found');
    return { status: 'rejected' };
  }

  @Post('jobs/:id/close')
  async close(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'moderate');
    if (!(await closeJob(this.db, id, staff.id))) throw new ProblemException('not-found', 'Only live or waiting jobs can be closed.');
    return { status: 'closed' };
  }

  @Post('jobs/:id/reopen')
  async reopen(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'moderate');
    const r = await reopenJob(this.db, id, staff.id);
    if (!r.ok) throw new ProblemException('validation-error', r.reason);
    return { status: 'live' };
  }

  @Get('reports')
  async reports(@Req() req: Request) {
    await this.sessions.requireStaff(req);
    return { items: await openReports(this.db) };
  }

  @Post('reports/:id/dismiss')
  @HttpCode(204)
  async dismiss(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'moderate');
    await dismissReport(this.db, id, staff.id);
  }

  // ---- All jobs ----

  @Get('jobs')
  async jobs(@Query() query: unknown, @Req() req: Request) {
    await this.sessions.requireStaff(req);
    return adminJobs(this.db, parse(jobsQuery, query));
  }

  @Get('jobs/:id')
  async job(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    await this.sessions.requireStaff(req);
    const j = await adminJob(this.db, id);
    if (!j) throw new ProblemException('not-found');
    return j;
  }

  @Post('jobs/:id')
  async edit(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'editJobs');
    try {
      if (!(await editJob(this.db, id, staff.id, parse(editSchema, body)))) throw new ProblemException('not-found');
    } catch (e) {
      if (e instanceof ProblemException) throw e;
      throw new ProblemException('validation-error', e instanceof Error ? e.message : String(e));
    }
    return adminJob(this.db, id);
  }

  // ---- Sources and imports ----

  @Get('sources')
  async sources(@Req() req: Request) {
    await this.sessions.requireStaff(req);
    return { items: await sourcesOverview(this.db) };
  }

  @Post('sources/:id')
  @HttpCode(204)
  async setSource(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'sources');
    await setSourceEnabled(this.db, id, parse(sourceSchema, body).enabled, staff.id);
  }

  @Post('sources/:id/run')
  @HttpCode(202)
  async runSource(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'sources');
    await runSourceNow(this.db, id, staff.id);
    return { status: 'queued' };
  }

  @Get('runs')
  async runs(@Req() req: Request) {
    await this.sessions.requireStaff(req);
    return { items: await importRuns(this.db) };
  }

  // ---- Companies ----

  @Get('companies')
  async companies(@Req() req: Request) {
    await this.sessions.requireStaff(req);
    return { items: await atsCompanies(this.db) };
  }

  @Post('companies')
  async addCompany(@Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'companies');
    return { id: await addAtsCompany(this.db, staff.id, parse(companySchema, body)) };
  }

  @Post('companies/:id/verify')
  @HttpCode(204)
  async verify(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'companies');
    await verifyCompany(this.db, id, staff.id);
  }

  @Post('companies/:id/feed')
  @HttpCode(204)
  async companyFeed(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'companies');
    await setCompanyFeed(this.db, id, parse(sourceSchema, body).enabled, staff.id);
  }

  @Post('companies/:id/run')
  @HttpCode(202)
  async companyRun(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'companies');
    if (!(await runCompanyNow(this.db, id, staff.id))) throw new ProblemException('not-found');
    return { status: 'queued' };
  }

  // ---- Alerts and audit ----

  @Get('alerts')
  async alerts(@Req() req: Request) {
    await this.sessions.requireStaff(req);
    return alertStats(this.db);
  }

  @Post('settings/auto-vet')
  @HttpCode(204)
  async autoVet(@Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'moderate');
    await setAutoVet(this.db, parse(sourceSchema, body).enabled, staff.id);
  }

  @Post('settings/monthly-report')
  @HttpCode(204)
  async monthly(@Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'sources');
    await setMonthlyReport(this.db, parse(sourceSchema, body).enabled, staff.id);
  }

  @Get('audit')
  async audit(@Query('before') before: string | undefined, @Query('action') action: string | undefined, @Req() req: Request) {
    await this.sessions.requireStaff(req, 'audit');
    const b = Number(before);
    return { items: await auditLog(this.db, { before: Number.isInteger(b) && b > 0 ? b : undefined, action: action?.slice(0, 40) }) };
  }

  // ---- Team ----

  @Get('team')
  async team(@Req() req: Request) {
    await this.sessions.requireStaff(req);
    return listStaff(this.db);
  }

  /**
   * Invites someone with a role. Production emails the link. Staging sends no email, so the
   * link comes back to the person who sent the invite, to pass on themselves.
   */
  @Post('team/invite')
  async invite(@Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'team');
    const b = parse(inviteSchema, body);
    try {
      const link = await inviteStaff(this.db, this.mailer, this.config.PUBLIC_URL, this.config.ADMIN_PATH, b.email, b.role, staff);
      const emailed = this.config.isProduction && Boolean(this.config.SMTP_URL);
      return emailed ? { status: 'emailed' } : { status: 'link', link };
    } catch (e) {
      throw this.rule(e);
    }
  }

  @Post('team/invites/cancel')
  @HttpCode(204)
  async cancelInvite(@Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'team');
    await cancelStaffInvite(this.db, staff, parse(cancelSchema, body).email);
  }

  @Post('team/:id/role')
  @HttpCode(204)
  async setRole(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'team');
    try {
      await changeStaffRole(this.db, staff, id, parse(roleSchema, body).role);
    } catch (e) {
      throw this.rule(e);
    }
  }

  @Post('team/:id/remove')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req, 'team');
    try {
      await removeStaff(this.db, staff, id);
    } catch (e) {
      throw this.rule(e);
    }
  }

  private rule(e: unknown): Error {
    if (e instanceof StaffRuleError) return new ProblemException('forbidden', e.message);
    return e instanceof Error ? e : new Error(String(e));
  }
}
