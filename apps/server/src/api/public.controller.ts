import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { systemStatus, applyTarget, getCompany, getJob, hubStats, similarJobs, searchJobs, createReport, type Config } from '@kjobs/core';
import { idFromJobSlug, reportCreateSchema, searchQuerySchema } from '@kjobs/shared';
import { sql, type Database } from '@kjobs/db';
import { readFileSync } from 'node:fs';
import { CONFIG, DB } from '../tokens.js';

/** The commit this build came from, written by the deploy script. */
const REVISION = (() => {
  try {
    return readFileSync(new URL('../../../../REVISION', import.meta.url), 'utf8').trim();
  } catch {
    return 'dev';
  }
})();
import { ProblemException } from '../http/problem.js';
import { parse } from '../http/validate.js';
import { RateLimiter } from '../http/rate-limit.js';
import { clientIp, visitorCountry } from '../http/request.js';

function jobId(slug: string): number {
  const id = idFromJobSlug(slug) ?? (/^[0-9a-z]{1,12}$/.test(slug) ? parseInt(slug, 36) : null);
  if (!id || !Number.isSafeInteger(id)) throw new ProblemException('not-found');
  return id;
}

@Controller()
export class PublicController {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CONFIG) private readonly config: Config,
    @Inject(RateLimiter) private readonly limiter: RateLimiter,
  ) {}

  @Get('health')
  async health(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    await sql`SELECT 1`.execute(this.db);
    return { status: 'ok', env: this.config.APP_ENV, revision: REVISION, time: new Date().toISOString() };
  }

  /** For the uptime check: 503 when the importer has stalled or a source has gone quiet. */
  @Get('health/deep')
  async deep(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    const status = await systemStatus(this.db);
    res.status(status.ok ? 200 : 503);
    return { status: status.ok ? 'ok' : 'degraded', env: this.config.APP_ENV, ...status };
  }

  @Get('jobs')
  async search(@Query() query: Record<string, unknown>, @Req() req: Request) {
    this.limiter.check(`search:${clientIp(req)}`, 120, 60_000);
    const q = parse(searchQuerySchema, query);
    const visitor = q.country ?? visitorCountry(req);
    return searchJobs(this.db, { ...q, country: visitor }, visitor);
  }

  @Get('jobs/:slug')
  async job(@Param('slug') slug: string, @Req() req: Request) {
    const job = await getJob(this.db, jobId(slug), visitorCountry(req));
    if (!job || job.status === 'pending' || job.status === 'rejected') throw new ProblemException('not-found');
    if (job.status === 'closed') throw new ProblemException('job-closed', 'The employer is no longer taking applications.');
    return job;
  }

  @Get('jobs/:slug/similar')
  async similar(@Param('slug') slug: string, @Req() req: Request) {
    const visitor = visitorCountry(req);
    const job = await getJob(this.db, jobId(slug), visitor);
    if (!job || job.status !== 'live') throw new ProblemException('not-found');
    return { items: await similarJobs(this.db, job, visitor) };
  }

  /** Counts the click, then sends the applicant to the employer's page. */
  @Get('jobs/:slug/apply')
  async apply(@Param('slug') slug: string, @Res() res: Response) {
    const target = await applyTarget(this.db, jobId(slug));
    if (!target) throw new ProblemException('job-closed');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer-when-downgrade');
    res.redirect(302, target.url);
  }

  @Post('jobs/:slug/reports')
  @HttpCode(202)
  async report(@Param('slug') slug: string, @Body() body: unknown, @Req() req: Request) {
    const input = parse(reportCreateSchema, body);
    const r = await createReport(this.db, jobId(slug), input, clientIp(req), this.config.APP_SECRET);
    if (r === 'not_found') throw new ProblemException('not-found');
    if (r === 'rate_limited') throw new ProblemException('rate-limited', 'You have sent several reports in the last hour.');
    return { status: 'received' };
  }

  @Get('countries/:iso2')
  async country(@Param('iso2') iso2: string) {
    const stats = await hubStats(this.db, iso2.toUpperCase());
    if (!stats) throw new ProblemException('not-found');
    return stats;
  }

  @Get('companies/:slug')
  async company(@Param('slug') slug: string, @Req() req: Request) {
    const c = await getCompany(this.db, slug, visitorCountry(req));
    if (!c) throw new ProblemException('not-found');
    return c;
  }
}
