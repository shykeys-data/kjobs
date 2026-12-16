import { Link } from 'react-router';
import type { Route } from './+types/guides';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { GUIDES } from '../lib/guides';
import { seoMeta } from '../lib/seo';

export function loader({ context }: Route.LoaderArgs) {
  const origin = context.config.PUBLIC_URL;
  return {
    guides: GUIDES.map((g) => ({ slug: g.slug, title: g.title, description: g.description })),
    seo: {
      title: 'Career guides for remote workers in Africa | Korrect Jobs',
      description: 'Practical guides for people in Africa looking for remote work: spotting fake jobs, understanding who can apply, and more.',
      canonical: `${origin}/guides`,
    },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

export default function Guides({ loaderData: d }: Route.ComponentProps) {
  return (
    <main id="main" className="wrap page">
      <Breadcrumbs items={[{ name: 'Home', to: '/' }, { name: 'Career guides' }]} />
      <h1>Career guides</h1>
      <p>Short, practical guides for finding and landing remote work from Africa.</p>
      <div className="similar" style={{ marginTop: 20 }}>
        {d.guides.map((g) => (
          <Link key={g.slug} to={`/guides/${g.slug}`} style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
            <span style={{ fontWeight: 700, fontSize: 18 }}>{g.title}</span>
            <span style={{ color: '#475569' }}>{g.description}</span>
          </Link>
        ))}
      </div>
    </main>
  );
}
