import { randomBytes } from 'node:crypto';
import 'reflect-metadata';
import { Module, type DynamicModule, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import type { NextFunction, Request, Response } from 'express';
import type { Config, Mailer } from '@kjobs/core';
import type { Database } from '@kjobs/db';
import { CONFIG, DB, MAILER } from './tokens.js';
import { ProblemFilter, ProblemException } from './http/problem.js';
import { RateLimiter } from './http/rate-limit.js';
import { Sessions } from './api/session.js';
import { PublicController } from './api/public.controller.js';
import { AccountController } from './api/account.controller.js';
import { AdminController } from './api/admin.controller.js';

export interface AppDeps {
  db: Database;
  config: Config;
  mailer: Mailer;
  limiter?: RateLimiter;
  log?: (msg: string, meta?: Record<string, unknown>) => void;
}

@Module({})
class ApiModule {
  static with(deps: AppDeps): DynamicModule {
    return {
      module: ApiModule,
      controllers: [PublicController, AccountController, AdminController],
      providers: [
        { provide: DB, useValue: deps.db },
        { provide: CONFIG, useValue: deps.config },
        { provide: MAILER, useValue: deps.mailer },
        { provide: RateLimiter, useValue: deps.limiter ?? new RateLimiter() },
        Sessions,
      ],
    };
  }
}

/** Rejects cross-site writes: a POST must come from our own origin. */
function sameOriginWrites(publicUrl: string, enforce: boolean) {
  const origin = new URL(publicUrl).origin;
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!enforce || req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
    // One-click unsubscribe from mail clients carries no Origin and needs no session.
    if (req.path === '/api/alerts/unsubscribe' || req.path === '/alerts/unsubscribe') return next();
    const from = req.header('origin') ?? (req.header('referer') ? new URL(req.header('referer')!).origin : null);
    if (from !== origin) return next(new ProblemException('forbidden', 'Cross-site requests are not allowed.'));
    next();
  };
}

/** Builds the API on an Express app. The web app mounts on the same instance later. */
export async function createApp(deps: AppDeps): Promise<INestApplication> {
  const log = deps.log ?? (() => {});
  const app = await NestFactory.create<NestExpressApplication>(ApiModule.with(deps), { logger: false, bodyParser: false });
  const express = app.getHttpAdapter().getInstance() as import('express').Express;
  if (deps.config.trustProxy) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  // One address for Google: www.korrectjobs.com answered with the full site, so Google kept both
  // copies apart and listed the www pages as duplicates. Send every www visit to the main address.
  if (deps.config.APP_ENV === 'production') {
    const main = new URL(deps.config.PUBLIC_URL);
    const www = `www.${main.host}`;
    app.use((req: Request, res: Response, next: NextFunction) => {
      if ((req.headers.host ?? '').toLowerCase() !== www) return next();
      res.redirect(req.method === 'GET' || req.method === 'HEAD' ? 301 : 308, `${main.origin}${req.originalUrl}`);
    });
  }
  // A fresh nonce per response lets the server-rendered pages run their own inline boot script and nothing else.
  app.use((_req: Request, res: Response, next: NextFunction) => {
    // Hex, not base64: a "/" in the code made Google crawl pieces of it as if they were page addresses.
    res.locals.cspNonce = randomBytes(16).toString('hex');
    next();
  });
  // AdSense hosts join the policy only when ads are switched on.
  const ads = deps.config.ADSENSE_CLIENT && deps.config.APP_ENV === 'production'
    ? ['https://pagead2.googlesyndication.com', 'https://*.googlesyndication.com', 'https://*.doubleclick.net', 'https://*.google.com', 'https://*.googletagservices.com', 'https://*.adtrafficquality.google']
    : [];
  // Google Analytics hosts join the policy only when the tag is switched on.
  const ga = deps.config.GA_TAG_ID && deps.config.APP_ENV === 'production'
    ? ['https://www.googletagmanager.com', 'https://*.googletagmanager.com', 'https://*.google-analytics.com', 'https://*.analytics.google.com']
    : [];
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", (_req, res) => `'nonce-${(res as unknown as Response).locals.cspNonce}'`, ...ads, ...ga],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'", ...ads, ...ga],
          frameSrc: ads.length ? ads : ["'none'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
          objectSrc: ["'none'"],
          upgradeInsecureRequests: deps.config.APP_ENV === 'local' ? null : [],
        },
      },
      strictTransportSecurity: deps.config.APP_ENV === 'production' ? { maxAge: 31_536_000, includeSubDomains: true } : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );
  if (deps.config.APP_ENV !== 'production') {
    // Staging and local copies must never be indexed.
    app.use((_req: Request, res: Response, next: NextFunction) => {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      next();
    });
  }
  app.use(cookieParser());
  app.use('/api', (await import('express')).json({ limit: '64kb' }));
  app.use(sameOriginWrites(deps.config.PUBLIC_URL, deps.config.APP_ENV !== 'local'));
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - started) / 1e6;
      log('http', { method: req.method, path: req.path, status: res.statusCode, ms: Math.round(ms) });
    });
    // Signed-in answers (admin, staff, account) must never be cached, or a reloaded list shows old rows.
    const personal = /^\/(admin|staff|account|me)(\/|$)/.test(req.path) || Boolean(req.headers.cookie && /(^|;\s*)kj_s(ess)?=/.test(req.headers.cookie));
    if (personal) res.setHeader('Cache-Control', 'private, no-store');
    else if (req.method === 'GET') res.setHeader('Cache-Control', 'public, max-age=60');
    next();
  });
  app.setGlobalPrefix('api');
  app.useGlobalFilters(new ProblemFilter(log));
  void express;
  return app;
}
