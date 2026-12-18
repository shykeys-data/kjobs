import { Body, Controller, Get, HttpCode, Inject, Param, ParseIntPipe, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  addAtsCompany, approveJob, atsCompanies, dashboardStats, dismissReport, moderationQueue, openReports, rejectJob, runCompanyNow, runSourceNow, setCompanyFeed, setSourceEnabled, sourcesOverview, verifyCompany,
} from '@kjobs/core';
import { countryCode } from '@kjobs/shared';
import type { Database } from '@kjobs/db';
import { z } from 'zod';
import { DB } from '../tokens.js';
import { ProblemException } from '../http/problem.js';
import { parse } from '../http/validate.js';
import { Sessions } from './session.js';

const approveSchema = z.object({
  eligibility: z.enum(['COUNTRIES', 'AFRICA', 'EMEA', 'WORLDWIDE']).optional(),
  countries: z.array(countryCode).max(54).optional(),
});
const rejectSchema = z.object({ reason: z.string().trim().min(3).max(300) });
const sourceSchema = z.object({ enabled: z.boolean() });
const companySchema = z.object({
  name: z.string().trim().min(2).max(120),
  website: z.union([z.literal(''), z.string().trim().url().max(300)]),
  atsType: z.enum(['greenhouse', 'lever', 'ashby', 'workable']),
  atsToken: z.string().trim().regex(/^[A-Za-z0-9._-]{1,80}$/),
});

/** Staff only. Every write is recorded in audit_log by the core functions. */
@Controller('admin')
export class AdminController {
  constructor(@Inject(DB) private readonly db: Database, @Inject(Sessions) private readonly sessions: Sessions) {}

  @Get('stats')
  async stats(@Req() req: Request) {
    await this.sessions.requireStaff(req);
    return dashboardStats(this.db);
  }

  @Get('queue')
  async queue(@Req() req: Request) {
    await this.sessions.requireStaff(req);
    return { items: await moderationQueue(this.db) };
  }

  @Post('jobs/:id/approve')
  async approve(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req);
    const b = parse(approveSchema, body);
    if (!(await approveJob(this.db, id, staff.id, b.eligibility, b.countries))) throw new ProblemException('not-found');
    return { status: 'live' };
  }

  @Post('jobs/:id/reject')
  async reject(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req);
    if (!(await rejectJob(this.db, id, staff.id, parse(rejectSchema, body).reason))) throw new ProblemException('not-found');
    return { status: 'rejected' };
  }

  @Post('companies/:id/verify')
  @HttpCode(204)
  async verify(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req);
    await verifyCompany(this.db, id, staff.id);
  }

  @Get('sources')
  async sources(@Req() req: Request) {
    await this.sessions.requireStaff(req);
    return { items: await sourcesOverview(this.db) };
  }

  @Post('sources/:id')
  @HttpCode(204)
  async setSource(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req);
    await setSourceEnabled(this.db, id, parse(sourceSchema, body).enabled, staff.id);
  }

  @Post('sources/:id/run')
  @HttpCode(202)
  async runSource(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req);
    await runSourceNow(this.db, id, staff.id);
    return { status: 'queued' };
  }

  @Get('reports')
  async reports(@Req() req: Request) {
    await this.sessions.requireStaff(req);
    return { items: await openReports(this.db) };
  }

  @Get('companies')
  async companies(@Req() req: Request) {
    await this.sessions.requireStaff(req);
    return { items: await atsCompanies(this.db) };
  }

  @Post('companies')
  async addCompany(@Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req);
    return { id: await addAtsCompany(this.db, staff.id, parse(companySchema, body)) };
  }

  @Post('companies/:id/feed')
  @HttpCode(204)
  async companyFeed(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req);
    await setCompanyFeed(this.db, id, parse(sourceSchema, body).enabled, staff.id);
  }

  @Post('companies/:id/run')
  @HttpCode(202)
  async companyRun(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req);
    if (!(await runCompanyNow(this.db, id, staff.id))) throw new ProblemException('not-found');
    return { status: 'queued' };
  }

  @Post('reports/:id/dismiss')
  @HttpCode(204)
  async dismiss(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    const staff = await this.sessions.requireStaff(req);
    await dismissReport(this.db, id, staff.id);
  }
}
