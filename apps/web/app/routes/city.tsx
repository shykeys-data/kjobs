import { Link, data } from 'react-router';
import type { Route } from './+types/city';
import { cityJobs, searchJobs } from '@kjobs/core';
import { CITIES, cityBySlug, countryByIso, searchQuerySchema } from '@kjobs/shared';
import { Breadcrumbs, breadcrumbLd } from '../components/Breadcrumbs';
import { JobRow } from '../components/JobCard';
import { AlertForm } from '../components/AlertForm';
import { JsonLd } from '../components/JsonLd';
import { CITY_MIN_JOBS, cityLocalCounts } from '../lib/queries.server';
import { toCard } from '../lib/view.server';
import { clip, seoMeta } from '../lib/seo';

const n = (v: number) => v.toLocaleString('en-US');

/** /jobs-in-{city}: on-site and hybrid jobs in the city, then remote jobs open to its country. */
export async function loader({ request, context }: Route.LoaderArgs) {
  const slug = new URL(request.url).pathname.replace(/^\/jobs-in-/, '').replace(/\/$/, '');
  const city = cityBySlug(slug);
  const country = city ? countryByIso(city.iso2) : undefined;
  if (!city || !country) throw data(null, { status: 404 });
  const { db, config } = context;
  const now = new Date();
  const [local, remote, counts] = await Promise.all([
    cityJobs(db, city, 40),
    searchJobs(db, searchQuerySchema.parse({ country: city.iso2, workplace: 'remote', limit: '10' }), city.iso2),
    cityLocalCounts(db),
  ]);
  const origin = config.PUBLIC_URL;
  const url = `${origin}/jobs-in-${city.slug}`;
  const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(now);
  const crumbs = [
    { name: 'Home', to: '/' },
    { name: `Jobs in ${country.name}`, to: `/remote-jobs-${country.slug}` },
    { name: `Jobs in ${city.name}` },
  ];
  const lede = `On ${day}, Korrect Jobs lists ${n(local.total)} on-site and hybrid ${local.total === 1 ? 'job' : 'jobs'} in ${city.name}, plus ${n(remote.total)} remote jobs open to people in ${country.name}.`;
  const faq = [
    {
      q: `How many jobs are there in ${city.name} right now?`,
      a: `${lede} Every job shows where it came from, and you apply on the original posting.`,
    },
    {
      q: `Can I work remotely from ${city.name}?`,
      a: `Yes. ${n(remote.total)} remote jobs on Korrect Jobs accept applicants living in ${country.name}, either by naming the country, accepting all of Africa, or hiring worldwide.`,
    },
    {
      q: 'Do I pay to apply?',
      a: 'No. Korrect Jobs never charges job seekers. A real employer never asks for a fee for training, equipment or "processing"; report any job that does.',
    },
  ];
  const others = CITIES.filter((c) => c.slug !== city.slug && (counts.get(c.slug) ?? 0) >= CITY_MIN_JOBS).map((c) => ({ name: c.name, slug: c.slug }));
  const indexable = local.total >= CITY_MIN_JOBS;
  return {
    city: { name: city.name, slug: city.slug },
    country: { name: country.name, slug: country.slug, iso2: country.iso2 },
    local: { items: local.items.map((j) => toCard(j, now)), total: local.total },
    remote: { items: remote.items.map((j) => toCard(j, now)), total: remote.total },
    lede,
    faq,
    others,
    crumbs,
    ld: {
      '@context': 'https://schema.org',
      '@graph': [
        breadcrumbLd(origin, crumbs, url),
        { '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
      ],
    },
    seo: {
      title: `Jobs in ${city.name}, ${country.name} (${n(local.total + remote.total)} open) | Korrect Jobs`,
      description: clip(`${lede} Updated daily, with the source on every job.`),
      canonical: url,
      noindex: !indexable,
    },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

export default function City({ loaderData: d }: Route.ComponentProps) {
  return (
    <main id="main" className="wrap hub city">
      <JsonLd data={d.ld} />
      <Breadcrumbs items={d.crumbs} />
      <div className="hub-top">
        <div>
          <h1>Jobs in {d.city.name}</h1>
          <p className="lede">{d.lede}</p>
        </div>
        <section className="tint hub-alert-top">
          <h2>Get new {d.country.name} jobs by email</h2>
          <p>Daily, weekly or as they're posted. One-click unsubscribe.</p>
          <AlertForm scope={{ country: d.country.iso2 }} />
        </section>
      </div>

      <section className="hub-list" aria-labelledby="local-h">
        <h2 id="local-h">On-site and hybrid jobs in {d.city.name}</h2>
        {d.local.items.length ? (
          <div className="results">
            {d.local.items.map((j) => (
              <JobRow key={j.id} job={j} />
            ))}
          </div>
        ) : (
          <p className="empty">
            No on-site or hybrid jobs in {d.city.name} right now. Employers can <Link to="/post-a-job">post one for free</Link>.
          </p>
        )}
      </section>

      <section className="hub-list" aria-labelledby="remote-h">
        <h2 id="remote-h">Remote jobs you can do from {d.city.name}</h2>
        <div className="results">
          {d.remote.items.map((j) => (
            <JobRow key={j.id} job={j} />
          ))}
        </div>
        <p>
          <Link to={`/remote-jobs-${d.country.slug}`}>See all {d.remote.total.toLocaleString('en-US')} remote jobs open to {d.country.name} →</Link>
        </p>
      </section>

      <section className="explain faq" aria-labelledby="faq-h">
        <h2 id="faq-h">Questions people ask</h2>
        {d.faq.map((f) => (
          <div key={f.q}>
            <h3>{f.q}</h3>
            <p>{f.a}</p>
          </div>
        ))}
      </section>

      {d.others.length > 0 && (
        <nav className="explain" aria-label="Other cities">
          <h2>Jobs in other cities</h2>
          <p className="chips">
            {d.others.map((c) => (
              <Link key={c.slug} to={`/jobs-in-${c.slug}`} className="chip">
                {c.name}
              </Link>
            ))}
          </p>
        </nav>
      )}
    </main>
  );
}
