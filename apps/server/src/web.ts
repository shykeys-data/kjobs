import type { INestApplication } from '@nestjs/common';
import type { Config, Mailer } from '@kjobs/core';
import type { Database } from '@kjobs/db';
import { HOLDING_JS, holdingPage, messagePage } from './holding.js';
import { applyTarget, confirmAlert, unsubscribeAlert } from '@kjobs/core';
import { idFromJobSlug } from '@kjobs/shared';
import { escapeHtml } from '@kjobs/core';
import { clientIp, visitorCountry } from './http/request.js';
import { mountAdmin } from './admin-page.js';
import { static as staticFiles } from 'express';
import { logoDir } from '@kjobs/core';

/**
 * Mounts the React Router server build for every non-API path.
 * The build lives in apps/web/build; until it exists the API runs alone.
 */
export async function mountWeb(app: INestApplication, deps: { db: Database; config: Config; mailer: Mailer }): Promise<void> {
  const express = app.getHttpAdapter().getInstance() as import('express').Express;
  await mountAdmin(express, deps.config);
  // Saved company logos: content-addressed names, so they can be cached for a year.
  express.use(
    '/logos',
    staticFiles(logoDir(deps.config), {
      maxAge: '365d',
      immutable: true,
      index: false,
      dotfiles: 'deny',
      setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
    }),
  );
  express.use('/logos', (_req: unknown, res: { status: (n: number) => { type: (t: string) => { send: (b: string) => void } } }) => {
    res.status(404).type('text/plain').send('Not found');
  });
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
    mountAlertPages(express, deps.db);
    mountHoldingJobRedirect(express, deps.db);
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
  mountAlertPages(express, deps.db);
  express.all(
    /^(?!\/api\/).*/,
    createRequestHandler({
      build: build as never,
      getLoadContext: (req, res) => ({
        db: deps.db,
        config: deps.config,
        mailer: deps.mailer,
        country: visitorCountry(req),
        ip: clientIp(req),
        nonce: String(res.locals.cspNonce ?? ''),
      }),
    }),
  );
}

const TOKEN = /^[0-9a-f]{32}$/;

/**
 * Pages behind the links in alert emails. Unsubscribe needs a button press (GET only shows it),
 * because mail scanners open links; the RFC 8058 one-click POST from Gmail unsubscribes at once.
 */
export function mountAlertPages(express: import('express').Express, db: Database): void {
  const page = (res: import('express').Response, code: number, html: string) => {
    res.status(code).setHeader('Cache-Control', 'no-store');
    res.type('html').send(html);
  };

  // Links in French alert emails carry lang=fr, so these pages answer in the alert's language.
  const fr = (req: import('express').Request) => req.query.lang === 'fr';
  const home = (req: import('express').Request) => (fr(req) ? '/fr/' : '/');
  const lang = (req: import('express').Request) => (fr(req) ? '&lang=fr' : '');

  express.get('/alerts/confirm', async (req, res, next) => {
    try {
      const token = String(req.query.token ?? '');
      const alert = TOKEN.test(token) ? await confirmAlert(db, token) : null;
      if (!alert)
        return page(
          res,
          404,
          fr(req)
            ? messagePage('Ce lien a expiré', `<p>Il a peut-être déjà servi. Inscrivez-vous de nouveau et nous vous enverrons un nouveau lien.</p><p><a class="btn" href="${home(req)}">Créer une alerte emploi</a></p>`, 'error', 'fr')
            : messagePage('This link has expired', '<p>It may have been used already. Sign up again and we will send a fresh link.</p><p><a class="btn" href="/">Set up a job alert</a></p>', 'error'),
        );
      page(
        res,
        200,
        fr(req)
          ? messagePage('Votre alerte emploi est activée', `<p>Nous écrirons à <strong>${escapeHtml(alert.email)}</strong> quand de nouvelles offres correspondantes arriveront. Chaque e-mail contient un lien de désinscription en un clic.</p><p><a class="btn" href="/fr/">Retour à Korrect Jobs</a></p>`, undefined, 'fr')
          : messagePage('Your job alert is on', `<p>We'll email <strong>${escapeHtml(alert.email)}</strong> when new matching jobs come in. Every email has a one-click unsubscribe link.</p><p><a class="btn" href="/">Back to Korrect Jobs</a></p>`),
      );
    } catch (e) {
      next(e);
    }
  });

  express.get('/alerts/unsubscribe', (req, res) => {
    const token = String(req.query.token ?? '');
    if (!TOKEN.test(token))
      return page(
        res,
        404,
        fr(req)
          ? messagePage('Ce lien n’est pas valide', '<p>Utilisez le lien de désinscription de votre dernier e-mail d’alerte.</p>', 'error', 'fr')
          : messagePage('This link is not valid', '<p>Use the unsubscribe link from your most recent alert email.</p>', 'error'),
      );
    page(
      res,
      200,
      fr(req)
        ? messagePage('Arrêter cette alerte emploi ?', `<p>Vous ne recevrez plus d’e-mails pour cette alerte.</p><form method="post" action="/alerts/unsubscribe?token=${token}${lang(req)}"><button type="submit">Se désinscrire</button></form>`, undefined, 'fr')
        : messagePage('Stop this job alert?', `<p>You won't get any more emails for this alert.</p><form method="post" action="/alerts/unsubscribe?token=${token}"><button type="submit">Unsubscribe</button></form>`),
    );
  });

  express.post('/alerts/unsubscribe', async (req, res, next) => {
    try {
      const token = String(req.query.token ?? '');
      if (TOKEN.test(token)) await unsubscribeAlert(db, token);
      page(
        res,
        200,
        fr(req)
          ? messagePage('Vous êtes désinscrit', `<p>Vous ne recevrez plus d’e-mails pour cette alerte.</p><p><a class="btn" href="/fr/">Créer une autre alerte</a></p>`, undefined, 'fr')
          : messagePage('You are unsubscribed', '<p>You will not get any more emails for this alert.</p><p><a class="btn" href="/">Set up a different alert</a></p>'),
      );
    } catch (e) {
      next(e);
    }
  });

}

/** Holding mode only: job links in alert emails go straight to the employer's listing until job pages ship. */
function mountHoldingJobRedirect(express: import('express').Express, db: Database): void {
  const page = (res: import('express').Response, code: number, html: string) => {
    res.status(code).setHeader('Cache-Control', 'no-store');
    res.type('html').send(html);
  };
  express.get('/jobs/:slug', async (req, res, next) => {
    try {
      const id = idFromJobSlug(req.params.slug);
      const target = id ? await applyTarget(db, id) : null;
      if (!target) return page(res, 410, messagePage('This job has closed', '<p>The employer is no longer taking applications.</p><p><a class="btn" href="/">See other jobs</a></p>', 'error'));
      res.setHeader('Cache-Control', 'no-store');
      res.redirect(302, target.url);
    } catch (e) {
      next(e);
    }
  });
}
