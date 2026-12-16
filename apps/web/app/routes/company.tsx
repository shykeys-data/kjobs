import { data } from 'react-router';
import type { Route } from './+types/company';
import { getCompany } from '@kjobs/core';
import { Breadcrumbs, breadcrumbLd } from '../components/Breadcrumbs';
import { VerifiedTag } from '../components/Badge';
import { JobRow } from '../components/JobCard';
import { JsonLd } from '../components/JsonLd';
import { Mark } from '../components/Mark';
import { initialOf, logoColour, toCard } from '../lib/view.server';
import { clip, seoMeta } from '../lib/seo';

export async function loader({ params, context }: Route.LoaderArgs) {
  const r = await getCompany(context.db, params.slug, context.country);
  if (!r) throw data(null, { status: 404 });
  const origin = context.config.PUBLIC_URL;
  const url = `${origin}/company/${r.company.slug}`;
  const now = new Date();
  const c = r.company;
  const jobs = r.jobs.map((j) => toCard(j, now));
  const crumbs = [{ name: 'Home', to: '/' }, { name: 'Companies', to: '/companies' }, { name: c.name }];
  const lede = jobs.length
    ? `${c.name} has ${jobs.length} open ${jobs.length === 1 ? 'job' : 'jobs'} on Korrect Jobs. Each one says which African countries can apply.`
    : `${c.name} has no open jobs on Korrect Jobs right now.`;
  return {
    company: { name: c.name, website: c.website, verified: c.verified, description: c.description, initial: initialOf(c.name), logoBg: logoColour(c.name), logoUrl: c.logoUrl },
    jobs,
    lede,
    crumbs,
    ld: {
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'Organization', name: c.name, url: c.website ?? url, ...(c.logoUrl ? { logo: c.logoUrl } : {}) },
        breadcrumbLd(origin, crumbs, url),
      ],
    },
    seo: {
      title: `${c.name} jobs${jobs.length ? ` (${jobs.length} open)` : ''} | Korrect Jobs`,
      description: clip(`${lede} ${c.description ?? ''}`),
      canonical: url,
      // Brief: company pages are indexed while they have at least one live job.
      noindex: jobs.length === 0,
    },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

export default function Company({ loaderData: d }: Route.ComponentProps) {
  const c = d.company;
  return (
    <main id="main" className="wrap hub">
      <JsonLd data={d.ld} />
      <Breadcrumbs items={d.crumbs} />
      <section className="box">
        <div className="job-title">
          <Mark job={{ ...c, company: c.name }} size={60} />
          <div>
            <h1>{c.name} jobs</h1>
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
        {c.description && <p style={{ margin: 0, color: '#334155' }}>{c.description}</p>}
      </section>
      <section className="hub-list">
        <h2>Open jobs</h2>
        {d.jobs.map((j) => (
          <JobRow key={j.id} job={j} heading="h3" />
        ))}
        {!d.jobs.length && <p className="empty-note">No open jobs right now.</p>}
      </section>
    </main>
  );
}
