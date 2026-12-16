import { Link } from 'react-router';
import type { Route } from './+types/companies';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { VerifiedTag } from '../components/Badge';
import { companiesWithJobs } from '../lib/queries.server';
import { seoMeta } from '../lib/seo';

export async function loader({ context }: Route.LoaderArgs) {
  const companies = await companiesWithJobs(context.db, 300);
  const origin = context.config.PUBLIC_URL;
  return {
    companies,
    seo: {
      title: 'Companies hiring people in Africa | Korrect Jobs',
      description: `${companies.length} companies with open jobs on Korrect Jobs, from employers' own careers pages and trusted job boards.`,
      canonical: `${origin}/companies`,
    },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

export default function Companies({ loaderData: d }: Route.ComponentProps) {
  return (
    <main id="main" className="wrap hub">
      <Breadcrumbs items={[{ name: 'Home', to: '/' }, { name: 'Companies' }]} />
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h1>Companies hiring</h1>
        <p style={{ margin: 0, color: '#334155', fontSize: 17 }}>
          {d.companies.length.toLocaleString('en-US')} companies have open jobs on Korrect Jobs, most hiring first.
        </p>
      </section>
      <div className="cats">
        {d.companies.map((c) => (
          <Link key={c.slug} to={`/company/${c.slug}`} className="lift">
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              {c.name} {c.verified && <VerifiedTag />}
            </span>
            <span className="n num">{c.jobs}</span>
          </Link>
        ))}
      </div>
    </main>
  );
}
