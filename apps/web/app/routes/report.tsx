import { Link } from 'react-router';
import type { Route } from './+types/report';
import { Breadcrumbs, breadcrumbLd } from '../components/Breadcrumbs';
import { JsonLd } from '../components/JsonLd';
import { africaReport } from '../lib/queries.server';
import { clip, seoMeta } from '../lib/seo';

const fmt = (n: number) => n.toLocaleString('en-US');

export async function loader({ context }: Route.LoaderArgs) {
  const r = await africaReport(context.db);
  const origin = context.config.PUBLIC_URL;
  const url = `${origin}/remote-jobs-africa-report`;
  const pct = (n: number) => (r.live ? Math.round((n / r.live) * 100) : 0);
  const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(r.updatedAt));
  const topCats = r.categories.filter((c) => c.slug !== 'other').slice(0, 3);
  const topCountry = r.countries[0];
  const crumbs = [{ name: 'Home', to: '/' }, { name: 'Remote jobs open to Africa: live report' }];

  // AI-SEO: each finding stands on its own, names its date and source, and can be quoted alone.
  const findings = [
    `As of ${day}, Korrect Jobs lists ${fmt(r.live)} live remote jobs that people living in Africa can apply to.`,
    `${pct(r.worldwide)}% of those jobs are open worldwide, ${pct(r.africaWide)}% are open to all of Africa, ${pct(r.emea)}% to Africa, Europe and the Middle East, and ${pct(r.namedCountries)}% name specific African countries.`,
    topCats.length ? `The largest fields are ${topCats.map((c) => `${c.name.toLowerCase()} (${fmt(c.n)} jobs)`).join(', ')}.` : '',
    `${pct(r.withSalary)}% of the jobs state a salary, and ${pct(r.usd)}% state pay in US dollars.`,
    `${fmt(r.newWeek)} jobs were added in the last 7 days and ${fmt(r.newMonth)} in the last 30 days.`,
    `${pct(r.fromEmployers)}% come straight from employers' own careers pages or employer posts; the rest come from job boards whose terms allow reuse.`,
    topCountry ? `Applicants in ${topCountry.name} have the most options, with ${fmt(topCountry.n)} remote jobs open to them.` : '',
  ].filter(Boolean);

  const description = clip(`Live figures on remote jobs open to people in Africa: ${fmt(r.live)} jobs, by country, field and company. Updated hourly by Korrect Jobs.`);
  return {
    r,
    day,
    findings,
    pct: { worldwide: pct(r.worldwide), africa: pct(r.africaWide), emea: pct(r.emea), named: pct(r.namedCountries) },
    crumbs,
    ld: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Dataset',
          name: 'Remote jobs open to applicants in Africa',
          description: `Counts of live remote job listings open to people living in Africa, by who can apply, country, job field and hiring company. ${findings[0]}`,
          url,
          creator: { '@type': 'Organization', name: 'Korrect Jobs', url: origin },
          publisher: { '@type': 'Organization', name: 'Korrect Jobs', url: origin },
          license: 'https://creativecommons.org/licenses/by/4.0/',
          isAccessibleForFree: true,
          dateModified: r.updatedAt,
          temporalCoverage: `${r.updatedAt.slice(0, 10)}/..`,
          spatialCoverage: { '@type': 'Place', name: 'Africa' },
          variableMeasured: ['Live remote jobs', 'Who can apply', 'Jobs by country', 'Jobs by field', 'Jobs by company', 'Share with salary'],
          measurementTechnique: 'Daily imports from employer careers pages and job boards, each job tagged by who can apply; see the sourcing page.',
        },
        breadcrumbLd(origin, crumbs, url),
      ],
    },
    seo: { title: `Remote jobs open to Africa: live report (${fmt(r.live)} jobs) | Korrect Jobs`, description, canonical: url },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

export default function Report({ loaderData: d }: Route.ComponentProps) {
  const r = d.r;
  return (
    <main id="main" className="wrap page report">
      <JsonLd data={d.ld} />
      <Breadcrumbs items={d.crumbs} />
      <article>
        <h1>Remote jobs open to Africa: live report</h1>
        <p className="updated">
          Korrect Jobs data · Updated <time dateTime={r.updatedAt}>{d.day}</time>, refreshed every hour
        </p>

        <section aria-labelledby="key">
          <h2 id="key">Key findings</h2>
          <ul className="findings">
            {d.findings.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="who">
          <h2 id="who">Who can apply</h2>
          <div className="table-scroll">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">Open to</th>
                  <th scope="col" className="num">Jobs</th>
                  <th scope="col" className="num">Share</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>Anyone, worldwide</td><td className="num">{fmt(r.worldwide)}</td><td className="num">{d.pct.worldwide}%</td></tr>
                <tr><td>All of Africa</td><td className="num">{fmt(r.africaWide)}</td><td className="num">{d.pct.africa}%</td></tr>
                <tr><td>Africa, Europe and the Middle East</td><td className="num">{fmt(r.emea)}</td><td className="num">{d.pct.emea}%</td></tr>
                <tr><td>Named African countries only</td><td className="num">{fmt(r.namedCountries)}</td><td className="num">{d.pct.named}%</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="countries">
          <h2 id="countries">Remote jobs open to each country</h2>
          <p>Every worldwide, Africa-wide and Africa/EMEA job counts for every country; "named" jobs list that country by name.</p>
          <div className="table-scroll">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">Country</th>
                  <th scope="col" className="num">Open remote jobs</th>
                  <th scope="col" className="num">Name the country</th>
                </tr>
              </thead>
              <tbody>
                {r.countries.map((c) => (
                  <tr key={c.slug}>
                    <td><Link to={`/remote-jobs-${c.slug}`}>{c.name}</Link></td>
                    <td className="num">{fmt(c.n)}</td>
                    <td className="num">{fmt(c.named)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="fields">
          <h2 id="fields">Jobs by field</h2>
          <div className="table-scroll">
            <table className="data">
              <thead>
                <tr><th scope="col">Field</th><th scope="col" className="num">Jobs</th></tr>
              </thead>
              <tbody>
                {r.categories.map((c) => (
                  <tr key={c.slug}>
                    <td>{c.slug === 'other' ? c.name : <Link to={`/remote-jobs-africa/${c.slug}`}>{c.name}</Link>}</td>
                    <td className="num">{fmt(c.n)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="companies">
          <h2 id="companies">Companies with the most remote jobs open to Africa</h2>
          <div className="table-scroll">
            <table className="data">
              <thead>
                <tr><th scope="col">Company</th><th scope="col" className="num">Jobs</th></tr>
              </thead>
              <tbody>
                {r.companies.map((c) => (
                  <tr key={c.slug}>
                    <td><Link to={`/company/${c.slug}`}>{c.name}</Link></td>
                    <td className="num">{fmt(c.n)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="method">
          <h2 id="method">How we count</h2>
          <p>
            The figures count remote jobs that are live on Korrect Jobs right now. We import jobs several times a day from employers' careers pages and from job boards
            whose terms allow reuse, drop duplicates, check each for scam signs, and tag who can apply from the posting's own location rules. Jobs close when the source
            removes them or after 30 days. <Link to="/how-we-source-jobs">Read how we source jobs</Link>.
          </p>
          <h3>Use these figures</h3>
          <p>
            You may quote and republish these figures under CC BY 4.0. Please credit "Korrect Jobs (korrectjobs.com)" and link to this page.
          </p>
        </section>
      </article>
    </main>
  );
}
