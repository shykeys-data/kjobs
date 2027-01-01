import { OPERATOR } from '../lib/operator';
import { redirect } from 'react-router';
import type { Route } from './+types/home';
import { LANG_COOKIE, categoryName, formatNumber, type Locale } from '@kjobs/shared';
import { Link, alternates, requestLocale, useLocale } from '../lib/i18n';
import type { CountryOption } from '../lib/types';
import { cookie } from '../lib/cookies';
import { latestLocal, latestRemote } from '@kjobs/core';
import { Hero } from '../components/Hero';
import { JobCard } from '../components/JobCard';
import { AlertForm } from '../components/AlertForm';
import { NewSinceLine } from '../components/NewTag';
import { Recommended } from '../components/Recommended';
import { JsonLd } from '../components/JsonLd';
import { countryHubStats, listedHubs, newToday, option } from '../lib/queries.server';
import { toCard } from '../lib/view.server';
import { seoMeta } from '../lib/seo';

const COPY = {
  en: {
    title: 'Korrect Jobs: remote and local jobs across Africa',
    description: (live: string, c: CountryOption) => `Remote jobs that say which African countries can apply. ${live} jobs open to ${c.name} today. Apply on the original posting, never for a fee.`,
    whyAria: 'Why Korrect Jobs',
    why1t: 'Who can apply, on every job',
    why1d: 'Each job is tagged for your country: open to you, Africa-wide, Africa/EMEA, or worldwide.',
    why2t: 'Apply on the original posting',
    why2d: "You apply on the employer's own page, and every job shows where it came from.",
    why3t: 'Checked for scams first',
    why3d: 'We block jobs that ask applicants to pay. See one that looks wrong?',
    why3link: 'Report it in two taps.',
    remoteH: (c: CountryOption) => `Remote jobs open to ${c.name}`,
    seeAll: (n: string) => `See all ${n} remote jobs →`,
    first: (c: CountryOption) => `Jobs open to ${c.name} show first.`,
    change: 'Change country',
    emptyRemote: (c: CountryOption) => `No remote jobs open to ${c.name} right now. New jobs arrive every few hours, so check back soon or create an alert below.`,
    localH: (c: CountryOption) => `Latest jobs in ${c.name}`,
    seeLocal: (c: CountryOption) => `See all jobs in ${c.name} →`,
    emptyLocal: (c: CountryOption) => `We don't have on-site jobs in ${c.name} yet. Hiring there?`,
    emptyLocalLink: 'Post a job for free.',
    byCountry: 'Remote jobs by country',
    pill: (c: CountryOption) => `Remote jobs open to ${c.name}`,
    allAfrica: 'All of Africa',
    byCategory: 'Browse by category',
    alertH: (c: CountryOption) => `Get new jobs for ${c.name} by email`,
    alertP: 'Pick how often you want them. Every email has a one-click unsubscribe link.',
    postH: 'Hiring in Africa? Post a job for free.',
    postP: 'It takes about 5 minutes. Verified employers go live straight away.',
    postBtn: 'Post a free job',
  },
  fr: {
    title: 'Korrect Jobs : emplois à distance et locaux partout en Afrique',
    description: (live: string, c: CountryOption) => `Des emplois à distance qui indiquent quels pays africains peuvent postuler. ${live} offres ouvertes ${c.in} aujourd’hui. Postulez sur l’annonce d’origine, jamais contre paiement.`,
    whyAria: 'Pourquoi Korrect Jobs',
    why1t: 'Qui peut postuler, sur chaque offre',
    why1d: 'Chaque offre porte une étiquette pour votre pays : ouverte à vous, toute l’Afrique, Afrique/EMEA ou monde entier.',
    why2t: 'Postulez sur l’annonce d’origine',
    why2d: 'Vous postulez sur la page de l’employeur, et chaque offre indique sa provenance.',
    why3t: 'Vérifiées contre les arnaques',
    why3d: 'Nous bloquons les offres qui demandent de l’argent aux candidats. Une offre vous semble suspecte ?',
    why3link: 'Signalez-la en deux gestes.',
    remoteH: (c: CountryOption) => `Emplois à distance ouverts ${c.in}`,
    seeAll: (n: string) => `Voir les ${n} emplois à distance →`,
    first: (c: CountryOption) => `Les offres ouvertes ${c.in} s’affichent en premier.`,
    change: 'Changer de pays',
    emptyRemote: (c: CountryOption) => `Aucun emploi à distance ouvert ${c.in} pour le moment. De nouvelles offres arrivent toutes les quelques heures : revenez bientôt ou créez une alerte ci-dessous.`,
    localH: (c: CountryOption) => `Dernières offres ${c.in}`,
    seeLocal: (c: CountryOption) => `Voir toutes les offres ${c.in} →`,
    emptyLocal: (c: CountryOption) => `Nous n’avons pas encore d’offres sur site ${c.in}. Vous recrutez là-bas ?`,
    emptyLocalLink: 'Publiez une offre gratuitement.',
    byCountry: 'Emplois à distance par pays',
    pill: (c: CountryOption) => `Emplois à distance ouverts ${c.in}`,
    allAfrica: 'Toute l’Afrique',
    byCategory: 'Parcourir par domaine',
    alertH: (c: CountryOption) => `Recevez les nouvelles offres ${c.in} par e-mail`,
    alertP: 'Choisissez la fréquence. Chaque e-mail contient un lien de désinscription en un clic.',
    postH: 'Vous recrutez en Afrique ? Publiez une offre gratuitement.',
    postP: 'Cela prend environ 5 minutes. Les employeurs vérifiés sont publiés tout de suite.',
    postBtn: 'Publier une offre gratuite',
  },
} satisfies Record<Locale, unknown>;

export async function loader({ request, context }: Route.LoaderArgs) {
  const locale = requestLocale(request);
  // A visitor who chose French gets the French home page. The address alone decides every other page.
  if (locale === 'en' && cookie(request, LANG_COOKIE) === 'fr') throw redirect('/fr/', { headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
  const t = COPY[locale];
  const { db, country: iso2, config } = context;
  const country = option(iso2, locale);
  const [remote, local, today, hubs, stats] = await Promise.all([
    latestRemote(db, iso2, 6),
    latestLocal(db, iso2, 5),
    newToday(db, iso2),
    listedHubs(db),
    countryHubStats(db, iso2),
  ]);
  const now = new Date();
  const origin = config.PUBLIC_URL;
  const cats = (stats?.categories ?? []).filter((c) => c.slug !== 'other');
  return {
    country,
    remote: remote.map((j) => toCard(j, now, locale, iso2)),
    local: local.map((j) => toCard(j, now, locale, iso2)),
    ticker: remote.slice(0, 4).map((j) => toCard(j, now, locale, iso2)),
    liveCount: today,
    live: stats?.live ?? 0,
    hubs: [country, ...hubs.filter((h) => h.iso2 !== country.iso2).map((h) => option(h.iso2, locale))].slice(0, 10),
    cats: cats.slice(0, 8).map((c) => ({ ...c, name: categoryName(c.slug, locale) })),
    popular: cats.slice(0, 5).map((c) => ({ name: categoryName(c.slug, locale), to: `/remote-jobs-${country.slug}/${c.slug}` })),
    origin,
    locale,
    adsOk: true,
    seo: {
      title: t.title,
      description: t.description(formatNumber(stats?.live ?? 0, locale), country),
      canonical: alternates(origin, '/')[locale],
      alternates: alternates(origin, '/'),
      locale,
    },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

export default function Home({ loaderData: d }: Route.ComponentProps) {
  const c = d.country;
  const locale = useLocale();
  const t = COPY[locale];
  const n = (v: number) => formatNumber(v, locale);
  const home = alternates(d.origin, '/')[locale];
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@graph': [
            { '@type': 'Organization', '@id': `${d.origin}/#org`, name: 'Korrect Jobs', url: `${d.origin}/`, logo: `${d.origin}/icon-512.png`, legalName: OPERATOR.name, address: OPERATOR.address },
            { '@type': 'WebSite', '@id': `${home}#site`, name: 'Korrect Jobs', url: home, publisher: { '@id': `${d.origin}/#org` }, inLanguage: locale },
          ],
        }}
      />
      <Hero country={c} liveCount={d.liveCount} ticker={d.ticker} popular={d.popular} />

      <section aria-label={t.whyAria} className="why">
        <div className="wrap">
          <div className="item">
            <div className="ico">
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#066BB8" strokeWidth="2">
                <circle cx="12" cy="12" r="9" />
                <path d="M8 12l3 3 5-6" />
              </svg>
            </div>
            <div>
              <div className="t">{t.why1t}</div>
              <div className="d">{t.why1d}</div>
            </div>
          </div>
          <div className="item">
            <div className="ico">
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#066BB8" strokeWidth="2">
                <path d="M14 4h6v6M20 4l-9 9M10 6H5v13h13v-5" />
              </svg>
            </div>
            <div>
              <div className="t">{t.why2t}</div>
              <div className="d">{t.why2d}</div>
            </div>
          </div>
          <div className="item">
            <div className="ico">
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#066BB8" strokeWidth="2">
                <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
              </svg>
            </div>
            <div>
              <div className="t">{t.why3t}</div>
              <div className="d">
                {t.why3d} <Link to="/report-a-scam">{t.why3link}</Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main id="main" className="wrap home-main">
        <Recommended />

        <section className="section">
          <div className="section-head">
            <h2>{t.remoteH(c)}</h2>
            <Link to={`/remote-jobs-${c.slug}`}>{t.seeAll(n(d.live))}</Link>
          </div>
          <p className="loc-note">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#066BB8" strokeWidth="2">
              <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
              <circle cx="12" cy="9.5" r="2.5" />
            </svg>
            <span>{t.first(c)}</span>
            <a href="#country-pick">{t.change}</a>
            <NewSinceLine addedIsos={d.remote.map((j) => j.addedIso)} />
          </p>
          {d.remote.length ? (
            <div className="card-grid">
              {d.remote.map((j, i) => (
                <JobCard key={j.id} job={j} delay={[0, 40, 70, 95, 115, 130][i] ?? 130} />
              ))}
            </div>
          ) : (
            <p className="empty-note">{t.emptyRemote(c)}</p>
          )}
        </section>

        <section className="section">
          <div className="section-head">
            <h2>{t.localH(c)}</h2>
            <Link to="/jobs?where=onsite">{t.seeLocal(c)}</Link>
          </div>
          {d.local.length ? (
            <div className="local-list">
              {d.local.map((j) => (
                <Link key={j.id} to={j.path} prefetch="intent">
                  <div className="t">
                    <div>{j.title}</div>
                    <div>{j.company}</div>
                  </div>
                  <div className="p">{j.place}</div>
                  <div className="s num">{j.salary}</div>
                  <time className="w" dateTime={j.postedIso}>
                    {j.posted}
                  </time>
                </Link>
              ))}
            </div>
          ) : (
            <p className="empty-note">
              {t.emptyLocal(c)} <Link to="/post-a-job">{t.emptyLocalLink}</Link>
            </p>
          )}
        </section>

        <section className="section">
          <h2>{t.byCountry}</h2>
          <div className="pills">
            {d.hubs.map((h) => (
              <Link key={h.iso2} to={`/remote-jobs-${h.slug}`} className="pill press lift">
                {t.pill(h)}
              </Link>
            ))}
            <Link to="/remote-jobs-africa" className="pill press lift">
              {t.allAfrica}
            </Link>
          </div>
          <h2 style={{ marginTop: 16 }}>{t.byCategory}</h2>
          <div className="cats">
            {d.cats.map((cat) => (
              <Link key={cat.slug} to={`/remote-jobs-${c.slug}/${cat.slug}`} className="lift">
                <span>
                  {cat.name} <span className="n num">{n(cat.count)}</span>
                </span>
                <span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </section>

        <section id="alerts" className="panel-tint">
          <div style={{ flex: '1 1 360px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2>{t.alertH(c)}</h2>
            <p>{t.alertP}</p>
          </div>
          <AlertForm scope={{ country: c.iso2 }} />
        </section>

        <section className="panel">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: '1 1 420px' }}>
            <h2>{t.postH}</h2>
            <p style={{ color: '#475569' }}>{t.postP}</p>
          </div>
          <Link to="/post-a-job" className="btn btn-primary press cta" style={{ minHeight: 48 }}>
            {t.postBtn}
          </Link>
        </section>
      </main>
    </>
  );
}
