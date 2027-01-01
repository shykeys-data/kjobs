import { data } from 'react-router';
import type { Route } from './+types/company';
import { getCompany } from '@kjobs/core';
import { Breadcrumbs, breadcrumbLd } from '../components/Breadcrumbs';
import { VerifiedTag } from '../components/Badge';
import { JobRow } from '../components/JobCard';
import { JsonLd } from '../components/JsonLd';
import { Mark } from '../components/Mark';
import { initialOf, logoColour, toCard } from '../lib/view.server';
import { COMPANY_MIN_JOBS } from '../lib/queries.server';
import { clip, seoMeta } from '../lib/seo';
import type { Locale } from '@kjobs/shared';
import { alternates, requestLocale, useLocale } from '../lib/i18n';
import { UI } from '../lib/ui';

const COPY = {
  en: {
    crumb: 'Companies',
    lede: (name: string, n: number) => (n ? `${name} has ${n} open ${n === 1 ? 'job' : 'jobs'} on Korrect Jobs. Each one says which African countries can apply.` : `${name} has no open jobs on Korrect Jobs right now.`),
    title: (name: string, n: number) => `${name} jobs${n ? ` (${n} open)` : ''} | Korrect Jobs`,
    h1: (name: string) => `${name} jobs`,
    open: 'Open jobs',
    none: 'No open jobs right now.',
  },
  fr: {
    crumb: 'Entreprises',
    lede: (name: string, n: number) =>
      n ? `${name} a ${n} ${n === 1 ? 'offre ouverte' : 'offres ouvertes'} sur Korrect Jobs. Chacune indique quels pays africains peuvent postuler.` : `${name} n’a aucune offre ouverte sur Korrect Jobs pour le moment.`,
    title: (name: string, n: number) => `Offres d’emploi chez ${name}${n ? ` (${n} ouvertes)` : ''} | Korrect Jobs`,
    h1: (name: string) => `Offres d’emploi chez ${name}`,
    open: 'Offres ouvertes',
    none: 'Aucune offre ouverte pour le moment.',
  },
} satisfies Record<Locale, unknown>;

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const locale = requestLocale(request);
  const t = COPY[locale];
  const r = await getCompany(context.db, params.slug, context.country);
  if (!r) throw data(null, { status: 404 });
  const origin = context.config.PUBLIC_URL;
  const urls = alternates(origin, `/company/${r.company.slug}`);
  const url = urls[locale];
  const now = new Date();
  const c = r.company;
  const jobs = r.jobs.map((j) => toCard(j, now, locale, context.country));
  const crumbs = [{ name: UI[locale].home, to: '/' }, { name: t.crumb, to: '/companies' }, { name: c.name }];
  const lede = t.lede(c.name, jobs.length);
  return {
    company: { name: c.name, website: c.website, verified: c.verified, description: c.description, initial: initialOf(c.name), logoBg: logoColour(c.name), logoUrl: c.logoUrl },
    jobs,
    lede,
    crumbs,
    ld: {
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'Organization', name: c.name, url: c.website ?? url, ...(c.logoUrl ? { logo: c.logoUrl } : {}) },
        breadcrumbLd(origin, crumbs, url, locale),
      ],
    },
    seo: {
      title: t.title(c.name, jobs.length),
      description: clip(`${lede} ${c.description ?? ''}`),
      canonical: url,
      alternates: urls,
      locale,
      // Two or fewer jobs make a page of about 40 words, so Google is asked to skip it (AdSense audit, 1 Jan 2027).
      noindex: jobs.length < COMPANY_MIN_JOBS,
    },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

export default function Company({ loaderData: d }: Route.ComponentProps) {
  const t = COPY[useLocale()];
  const c = d.company;
  return (
    <main id="main" className="wrap hub">
      <JsonLd data={d.ld} />
      <Breadcrumbs items={d.crumbs} />
      <section className="box">
        <div className="job-title">
          <Mark job={{ ...c, company: c.name }} size={60} />
          <div>
            <h1>{t.h1(c.name)}</h1>
            <div className="co">
              {c.website && (
                <a href={c.website} rel="nofollow noopener">
                  {c.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                </a>
              )}{' '}
              {c.verified && <VerifiedTag />}
            </div>
          </div>
        </div>
        <p className="lede">{d.lede}</p>
        {c.description && (
          <p style={{ margin: 0, color: '#334155' }} dir="auto">
            {c.description}
          </p>
        )}
      </section>
      <section className="hub-list">
        <h2>{t.open}</h2>
        {d.jobs.map((j) => (
          <JobRow key={j.id} job={j} heading="h3" />
        ))}
        {!d.jobs.length && <p className="empty-note">{t.none}</p>}
      </section>
    </main>
  );
}
