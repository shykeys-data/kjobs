import { Link, data } from 'react-router';
import type { Route } from './+types/hub';
import { searchJobs } from '@kjobs/core';
import { CATEGORIES, CITIES, countryBySlug, searchQuerySchema } from '@kjobs/shared';
import { Breadcrumbs, breadcrumbLd } from '../components/Breadcrumbs';
import { JobRow } from '../components/JobCard';
import { AlertForm } from '../components/AlertForm';
import { JsonLd } from '../components/JsonLd';
import { CITY_MIN_JOBS, HUB_MIN_JOBS, africaStats, cityLocalCounts, countryHubStats, indexedHubs } from '../lib/queries.server';
import { toCard } from '../lib/view.server';
import { clip, seoMeta } from '../lib/seo';
import { GUIDES } from '../lib/guides';

const PREFIX = 'remote-jobs-';

export async function loader({ params, context }: Route.LoaderArgs) {
  const hub = params.hub ?? '';
  if (!hub.startsWith(PREFIX)) throw data(null, { status: 404 });
  const slug = hub.slice(PREFIX.length);
  const isAfrica = slug === 'africa';
  const country = isAfrica ? null : countryBySlug(slug);
  if (!isAfrica && !country) throw data(null, { status: 404 });
  const cat = params.category ? CATEGORIES.find((c) => c.slug === params.category) : undefined;
  if (params.category && !cat) throw data(null, { status: 404 });

  const { db, config } = context;
  const stats = isAfrica ? await africaStats(db) : await countryHubStats(db, country!.iso2);
  if (!stats) throw data(null, { status: 404 });
  const query = searchQuerySchema.parse({ country: country?.iso2, workplace: 'remote', category: cat?.slug, limit: '20' });
  const result = await searchJobs(db, query, country?.iso2 ?? context.country);
  const now = new Date();
  const jobs = result.items.map((j) => toCard(j, now));
  const place = country?.name ?? 'Africa';
  const total = cat ? (stats.categories.find((c) => c.slug === cat.slug)?.count ?? result.total) : stats.live;
  const origin = config.PUBLIC_URL;
  const path = `/${hub}${cat ? `/${cat.slug}` : ''}`;
  const url = origin + path;
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' }).format(now);
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' }).format(now);
  const top = stats.categories.filter((c) => c.slug !== 'other').slice(0, 2);
  const pct = (n: number) => (stats.live ? Math.round((n / stats.live) * 100) : 0);
  const n = (v: number) => v.toLocaleString('en-US');

  const subject = cat ? `remote ${cat.name.toLowerCase()} jobs` : 'remote jobs';
  const h1 = isAfrica ? (cat ? `Remote ${cat.name.toLowerCase()} jobs open to Africans` : 'Remote jobs open to applicants in Africa') : `${cat ? `Remote ${cat.name.toLowerCase()} jobs` : 'Remote jobs'} open to applicants in ${place}`;
  // AI-SEO: hub pages open with their live count (brief, section 10).
  const intro = [
    `On ${date}, Korrect Jobs lists ${n(total)} ${subject} open to applicants in ${isAfrica ? 'African countries' : place}.`,
    !cat && stats.usdShare ? `${stats.usdShare}% state pay in US dollars.` : '',
    !cat && top.length === 2 ? `${top[0]!.name} (${pct(top[0]!.count)}%) and ${top[1]!.name.toLowerCase()} (${pct(top[1]!.count)}%) have the most openings.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const hubs = (await indexedHubs(db)).filter((h) => h.iso2 !== country?.iso2).slice(0, 8);
  const crumbs = [
    { name: 'Home', to: '/' },
    ...(isAfrica ? [] : [{ name: 'Remote jobs in Africa', to: '/remote-jobs-africa' }]),
    ...(cat ? [{ name: isAfrica ? 'Remote jobs in Africa' : place, to: `/${hub}` }] : []),
    { name: cat ? cat.name : isAfrica ? 'Remote jobs in Africa' : place },
  ];
  const alertCountry = country?.iso2 ?? context.country;
  const who = isAfrica ? 'people living in Africa' : `people living in ${place}`;
  const top3 = stats.categories.filter((c) => c.slug !== 'other').slice(0, 3);
  // AI-SEO: questions people ask, answered with today's figures, each answer complete on its own.
  const faq = cat
    ? []
    : [
        {
          q: `How many remote jobs can ${who} apply to?`,
          a: `On ${date}, Korrect Jobs lists ${n(stats.live)} remote jobs open to ${who}, and ${n(stats.newThisWeek)} were added in the last 7 days. The count updates as jobs are imported several times a day.`,
        },
        ...(top3.length
          ? [
              {
                q: `Which remote jobs are most common for ${who}?`,
                a: `The most common fields are ${top3.map((c) => `${c.name.toLowerCase()} (${n(c.count)} jobs)`).join(', ')}. Pick a field above to see only those jobs.`,
              },
            ]
          : []),
        {
          q: `Do these remote jobs pay in US dollars?`,
          a: `${stats.usdShare}% of the remote jobs open to ${who} state their pay in US dollars. Each job shows its salary when the employer gives one.`,
        },
        {
          q: 'Do I have to pay to apply?',
          a: 'No. Korrect Jobs is free for job seekers, and you apply on the employer\'s or job board\'s own page. A real employer never asks you to pay for training, equipment, a visa or "processing". Report any job that does.',
        },
        {
          q: 'How do I get new jobs by email?',
          a: `Create a job alert on this page. You choose instant, daily or weekly emails with new remote jobs open to ${isAfrica ? 'your country' : place}, and every email has a one-click unsubscribe link.`,
        },
      ];

  return {
    h1,
    intro,
    updated: `${time} WAT`,
    place,
    hub,
    isAfrica,
    category: cat ? { slug: cat.slug, name: cat.name } : null,
    alertCountry,
    stats: [
      { value: n(stats.live), label: isAfrica ? 'remote jobs open to Africans' : `remote jobs open to ${place}` },
      { value: n(stats.newThisWeek), label: 'new in the last 7 days' },
      { value: `${stats.usdShare}%`, label: 'state pay in US dollars' },
      { value: `${stats.africaWideShare}%`, label: 'open to all of Africa' },
    ],
    // Named categories first, "Other" always last.
    cats: stats.categories.filter((c) => c.count > 0).sort((a, b) => Number(a.slug === 'other') - Number(b.slug === 'other')),
    total,
    jobs,
    more: result.nextCursor ? `/jobs?${new URLSearchParams({ ...(cat ? { category: cat.slug } : {}), ...(isAfrica ? { where: 'africa' } : { country: country!.iso2 }) })}` : null,
    hubs: hubs.map((h) => ({ name: h.name, to: `/remote-jobs-${h.slug}${cat ? `/${cat.slug}` : ''}` })),
    guides: GUIDES.map((g) => ({ title: g.title, to: `/guides/${g.slug}` })),
    faq,
    cities: await (async () => {
      const counts = await cityLocalCounts(db);
      return CITIES.filter((c) => (isAfrica || c.iso2 === country?.iso2) && (counts.get(c.slug) ?? 0) >= CITY_MIN_JOBS).map((c) => ({ name: c.name, slug: c.slug, n: counts.get(c.slug) ?? 0 }));
    })(),
    crumbs,
    ld: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage',
          name: h1,
          url,
          description: intro,
          dateModified: now.toISOString(),
          mainEntity: { '@type': 'ItemList', numberOfItems: jobs.length, itemListElement: jobs.map((j, i) => ({ '@type': 'ListItem', position: i + 1, url: origin + j.path })) },
        },
        breadcrumbLd(origin, crumbs, url),
        ...(faq.length
          ? [{ '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }]
          : []),
      ],
    },
    seo: {
      title: `${h1} (${n(total)} live) | Korrect Jobs`,
      description: clip(`${intro} Each job says who can apply. Apply on the original posting, never for a fee.`),
      canonical: url,
      noindex: total < HUB_MIN_JOBS,
    },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

function AlertBox({ d }: { d: Route.ComponentProps['loaderData'] }) {
  return (
    <section className="tint">
      <h2>Get new {d.isAfrica ? '' : `${d.place} `}jobs by email</h2>
      <p>Daily, weekly or as they're posted. One-click unsubscribe.</p>
      <AlertForm scope={{ country: d.alertCountry, category: d.category?.slug }} />
    </section>
  );
}

export default function Hub({ loaderData: d }: Route.ComponentProps) {
  const base = `/${d.hub}`;
  return (
    <main id="main" className="wrap hub">
      <JsonLd data={d.ld} />
      <Breadcrumbs items={d.crumbs} />
      <div className="hub-top">
        <section style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
          <h1>{d.h1}</h1>
          <div className="hub-intro">
            <p className="num">{d.intro}</p>
            <p className="small">
              Counts come from live jobs and refresh every 10 minutes. Last update {d.updated}. <Link to="/how-we-source-jobs">How we source jobs</Link>
            </p>
          </div>
          {!d.category && (
            <div className="stats">
              {d.stats.map((s) => (
                <div key={s.label}>
                  <div className="v num">{s.value}</div>
                  <div className="l">{s.label}</div>
                </div>
              ))}
            </div>
          )}
        </section>
        <aside className="side hub-alert-top">
          <AlertBox d={d} />
        </aside>
      </div>

      <div className="hub-cols">
        <section aria-labelledby="latest" className="hub-list">
          <nav aria-label="Categories" className="cat-chips">
            <Link to={base} aria-current={d.category ? undefined : 'page'} className="press">
              All
            </Link>
            {d.cats.map((c) => (
              <Link key={c.slug} to={`${base}/${c.slug}`} aria-current={d.category?.slug === c.slug ? 'page' : undefined} className="press">
                {c.name} <span className="n num">{c.count.toLocaleString('en-US')}</span>
              </Link>
            ))}
          </nav>
          <h2 id="latest">{d.category ? `Latest ${d.category.name.toLowerCase()} jobs` : 'Latest remote jobs'}</h2>
          {d.jobs.map((j) => (
            <JobRow key={j.id} job={j} heading="h3" />
          ))}
          {!d.jobs.length && <p className="empty-note">No live jobs here right now. Create an alert and we'll email you when one arrives.</p>}
          {d.more && (
            <Link to={d.more} className="btn press" style={{ alignSelf: 'flex-start' }}>
              See all {d.total.toLocaleString('en-US')} jobs
            </Link>
          )}
        </section>

        <aside className="side">
          <div className="hub-alert-side">
            <AlertBox d={d} />
          </div>
          <section>
            <h2>Guides for remote workers</h2>
            <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
              {d.guides.map((g) => (
                <li key={g.to}>
                  <Link to={g.to} style={{ display: 'block', padding: '8px 0', fontWeight: 600, lineHeight: 1.4 }}>
                    {g.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2>Other country hubs</h2>
            <div className="near">
              {d.hubs.map((h) => (
                <Link key={h.to} to={h.to} className="press">
                  {h.name}
                </Link>
              ))}
            </div>
          </section>
        </aside>
      </div>

      <section className="explain">
        <h2>Who can apply to these jobs</h2>
        <p>
          {d.isAfrica
            ? 'Every job here accepts applicants from at least one African country. A job marked "Open to [your country]" names your country in its list. "Africa-wide" accepts anyone living in Africa. "Africa/EMEA" also covers Europe and the Middle East. "Worldwide" accepts anyone.'
            : `Every job here accepts applicants living in ${d.place}. A job marked "Open to ${d.place}" names ${d.place} in its country list. "Africa-wide" accepts any African country. "Worldwide" accepts anyone.`}{' '}
          Apply on the employer's or board's own page: Korrect Jobs never charges you to apply.
        </p>
        <p>
          <Link to="/remote-jobs-africa-report">See the live report on remote jobs open to Africa</Link>, with counts by country, field and company.
        </p>
      </section>

      {d.cities.length > 0 && (
        <nav className="explain" aria-label="Jobs by city">
          <h2>On-site and hybrid jobs by city</h2>
          <p className="chips">
            {d.cities.map((c) => (
              <Link key={c.slug} to={`/jobs-in-${c.slug}`} className="chip">
                {c.name} <span className="muted">({c.n})</span>
              </Link>
            ))}
          </p>
        </nav>
      )}

      {d.faq.length > 0 && (
        <section className="explain faq" aria-labelledby="faq-h">
          <h2 id="faq-h">Questions people ask</h2>
          {d.faq.map((f) => (
            <div key={f.q}>
              <h3>{f.q}</h3>
              <p>{f.a}</p>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
