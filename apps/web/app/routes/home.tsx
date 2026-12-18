import { Link } from 'react-router';
import type { Route } from './+types/home';
import { latestLocal, latestRemote } from '@kjobs/core';
import { Hero } from '../components/Hero';
import { JobCard } from '../components/JobCard';
import { AlertForm } from '../components/AlertForm';
import { NewSinceLine } from '../components/NewTag';
import { Recommended } from '../components/Recommended';
import { JsonLd } from '../components/JsonLd';
import { countryHubStats, indexedHubs, newToday, option } from '../lib/queries.server';
import { toCard } from '../lib/view.server';
import { seoMeta } from '../lib/seo';

export async function loader({ context }: Route.LoaderArgs) {
  const { db, country: iso2, config } = context;
  const country = option(iso2);
  const [remote, local, today, hubs, stats] = await Promise.all([
    latestRemote(db, iso2, 6),
    latestLocal(db, iso2, 5),
    newToday(db, iso2),
    indexedHubs(db),
    countryHubStats(db, iso2),
  ]);
  const now = new Date();
  const origin = config.PUBLIC_URL;
  const cats = (stats?.categories ?? []).filter((c) => c.slug !== 'other');
  return {
    country,
    remote: remote.map((j) => toCard(j, now)),
    local: local.map((j) => toCard(j, now)),
    ticker: remote.slice(0, 4).map((j) => toCard(j, now)),
    liveCount: today,
    live: stats?.live ?? 0,
    hubs: [country, ...hubs.filter((h) => h.iso2 !== country.iso2)].slice(0, 10),
    cats: cats.slice(0, 8),
    popular: cats.slice(0, 5).map((c) => ({ name: c.name, to: `/remote-jobs-${country.slug}/${c.slug}` })),
    origin,
    seo: {
      title: 'Korrect Jobs: remote and local jobs across Africa',
      description: `Remote jobs that say which African countries can apply. ${(stats?.live ?? 0).toLocaleString('en-US')} jobs open to ${country.name} today. Apply on the original posting, never for a fee.`,
      canonical: `${origin}/`,
    },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

export default function Home({ loaderData: d }: Route.ComponentProps) {
  const c = d.country;
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@graph': [
            { '@type': 'Organization', '@id': `${d.origin}/#org`, name: 'Korrect Jobs', url: `${d.origin}/`, logo: `${d.origin}/icon-512.png` },
            { '@type': 'WebSite', '@id': `${d.origin}/#site`, name: 'Korrect Jobs', url: `${d.origin}/`, publisher: { '@id': `${d.origin}/#org` }, inLanguage: 'en' },
          ],
        }}
      />
      <Hero country={c} liveCount={d.liveCount} ticker={d.ticker} popular={d.popular} />

      <section aria-label="Why Korrect Jobs" className="why">
        <div className="wrap">
          <div className="item">
            <div className="ico">
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#066BB8" strokeWidth="2">
                <circle cx="12" cy="12" r="9" />
                <path d="M8 12l3 3 5-6" />
              </svg>
            </div>
            <div>
              <div className="t">Who can apply, on every job</div>
              <div className="d">Each job is tagged for your country: open to you, Africa-wide, Africa/EMEA, or worldwide.</div>
            </div>
          </div>
          <div className="item">
            <div className="ico">
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#066BB8" strokeWidth="2">
                <path d="M14 4h6v6M20 4l-9 9M10 6H5v13h13v-5" />
              </svg>
            </div>
            <div>
              <div className="t">Apply on the original posting</div>
              <div className="d">You apply on the employer's own page, and every job shows where it came from.</div>
            </div>
          </div>
          <div className="item">
            <div className="ico">
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#066BB8" strokeWidth="2">
                <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
              </svg>
            </div>
            <div>
              <div className="t">Checked for scams first</div>
              <div className="d">
                We block jobs that ask applicants to pay. See one that looks wrong? <Link to="/report-a-scam">Report it in two taps.</Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main id="main" className="wrap home-main">
        <Recommended />

        <section className="section">
          <div className="section-head">
            <h2>Remote jobs open to {c.name}</h2>
            <Link to={`/remote-jobs-${c.slug}`}>See all {d.live.toLocaleString('en-US')} remote jobs →</Link>
          </div>
          <p className="loc-note">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#066BB8" strokeWidth="2">
              <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
              <circle cx="12" cy="9.5" r="2.5" />
            </svg>
            <span>Jobs open to {c.name} show first.</span>
            <a href="#country-pick">Change country</a>
            <NewSinceLine addedIsos={d.remote.map((j) => j.addedIso)} />
          </p>
          {d.remote.length ? (
            <div className="card-grid">
              {d.remote.map((j, i) => (
                <JobCard key={j.id} job={j} delay={[0, 40, 70, 95, 115, 130][i] ?? 130} />
              ))}
            </div>
          ) : (
            <p className="empty-note">No remote jobs open to {c.name} right now. New jobs arrive every few hours, so check back soon or create an alert below.</p>
          )}
        </section>

        <section className="section">
          <div className="section-head">
            <h2>Latest jobs in {c.name}</h2>
            <Link to="/jobs?where=onsite">See all jobs in {c.name} →</Link>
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
              We don't have on-site jobs in {c.name} yet. Hiring there? <Link to="/post-a-job">Post a job for free.</Link>
            </p>
          )}
        </section>

        <section className="section">
          <h2>Remote jobs by country</h2>
          <div className="pills">
            {d.hubs.map((h) => (
              <Link key={h.iso2} to={`/remote-jobs-${h.slug}`} className="pill press lift">
                Remote jobs open to {h.name}
              </Link>
            ))}
            <Link to="/remote-jobs-africa" className="pill press lift">
              All of Africa
            </Link>
          </div>
          <h2 style={{ marginTop: 16 }}>Browse by category</h2>
          <div className="cats">
            {d.cats.map((cat) => (
              <Link key={cat.slug} to={`/remote-jobs-${c.slug}/${cat.slug}`} className="lift">
                <span>
                  {cat.name} <span className="n num">{cat.count.toLocaleString('en-US')}</span>
                </span>
                <span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </section>

        <section id="alerts" className="panel-tint">
          <div style={{ flex: '1 1 360px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2>Get new jobs for {c.name} by email</h2>
            <p>Pick how often you want them. Every email has a one-click unsubscribe link.</p>
          </div>
          <AlertForm scope={{ country: c.iso2 }} />
        </section>

        <section className="panel">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: '1 1 420px' }}>
            <h2>Hiring in Africa? Post a job for free.</h2>
            <p style={{ color: '#475569' }}>It takes about 5 minutes. Verified employers go live straight away.</p>
          </div>
          <Link to="/post-a-job" className="btn btn-primary press cta" style={{ minHeight: 48 }}>
            Post a free job
          </Link>
        </section>
      </main>
    </>
  );
}
