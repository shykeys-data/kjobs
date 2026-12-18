import { data } from 'react-router';
import type { Route } from './+types/guide';
import { Breadcrumbs, breadcrumbLd } from '../components/Breadcrumbs';
import { JsonLd } from '../components/JsonLd';
import { GUIDES } from '../lib/guides';
import { clip, seoMeta } from '../lib/seo';

export function loader({ params, context }: Route.LoaderArgs) {
  const g = GUIDES.find((x) => x.slug === params.slug);
  if (!g) throw data(null, { status: 404 });
  const origin = context.config.PUBLIC_URL;
  const url = `${origin}/guides/${g.slug}`;
  const crumbs = [{ name: 'Home', to: '/' }, { name: 'Career guides', to: '/guides' }, { name: g.title }];
  const updated = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(g.updated));
  return {
    g,
    crumbs,
    updated,
    ld: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Article',
          headline: g.title,
          description: g.description,
          datePublished: g.published,
          dateModified: g.updated,
          author: { '@type': 'Person', name: g.author, affiliation: { '@type': 'Organization', name: 'Korrect Jobs' } },
          publisher: { '@type': 'Organization', name: 'Korrect Jobs', logo: `${origin}/icon-512.png` },
          mainEntityOfPage: url,
          image: `${origin}/og.png`,
        },
        breadcrumbLd(origin, crumbs, url),
      ],
    },
    seo: { title: `${g.title} | Korrect Jobs`, description: clip(g.description), canonical: url, type: 'article' as const },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

export default function GuidePage({ loaderData: d }: Route.ComponentProps) {
  const g = d.g;
  return (
    <main id="main" className="wrap page">
      <JsonLd data={d.ld} />
      <Breadcrumbs items={d.crumbs} />
      <article>
        <h1>{g.title}</h1>
        <p className="updated">
          By {g.author}, Korrect Jobs team · Updated <time dateTime={g.updated}>{d.updated}</time>
        </p>
        {g.sections.map((s) => (
          <section key={s.heading}>
            <h2>{s.heading}</h2>
            {s.paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            {s.list && (
              <ul>
                {s.list.map((li) => (
                  <li key={li}>{li}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </article>
    </main>
  );
}
