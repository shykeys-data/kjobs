import type { INestApplication } from '@nestjs/common';
import type { Config } from '@kjobs/core';
import type { Database } from '@kjobs/db';
import { HOLDING_JS, holdingPage } from './holding.js';
import { visitorCountry } from './http/request.js';

/**
 * Mounts the React Router server build for every non-API path.
 * The build lives in apps/web/build; until it exists the API runs alone.
 */
export async function mountWeb(app: INestApplication, deps: { db: Database; config: Config }): Promise<void> {
  const express = app.getHttpAdapter().getInstance() as import('express').Express;
  const buildPath = new URL('../../web/build/server/index.js', import.meta.url);
  let build: unknown;
  try {
    build = await import(buildPath.href);
  } catch {
    const publicDir = new URL('../public/', import.meta.url).pathname;
    express.use((await import('express')).static(publicDir, { maxAge: '7d', index: false }));
    express.get('/', (req, res) => {
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.type('html').send(holdingPage(visitorCountry(req)));
    });
    express.get('/holding.js', (_req, res) => {
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.type('application/javascript').send(HOLDING_JS);
    });
    express.get('/robots.txt', (_req, res) => {
      const body = deps.config.APP_ENV === 'production' ? 'User-agent: *\nAllow: /\n' : 'User-agent: *\nDisallow: /\n';
      res.type('text/plain').send(body);
    });
    return;
  }
  const { createRequestHandler } = await import('@react-router/express');
  const staticDir = new URL('../../web/build/client/', import.meta.url).pathname;
  const serveStatic = (await import('express')).static;
  express.use('/assets', serveStatic(`${staticDir}assets`, { immutable: true, maxAge: '1y' }));
  express.use(serveStatic(staticDir, { maxAge: '1h', index: false }));
  express.all(
    /^(?!\/api\/).*/,
    createRequestHandler({
      build: build as never,
      getLoadContext: () => ({ db: deps.db, config: deps.config }),
    }),
  );
}
