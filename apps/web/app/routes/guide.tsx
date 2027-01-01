import { data } from 'react-router';
import type { Route } from './+types/guide';
import { formatLongDay, type Locale } from '@kjobs/shared';
import { Breadcrumbs, breadcrumbLd } from '../components/Breadcrumbs';
import { JsonLd } from '../components/JsonLd';
import { guidesFor } from '../lib/guides';
import { OPERATOR } from '../lib/operator';
import { clip, seoMeta } from '../lib/seo';
import { alternates, requestLocale, useLocale } from '../lib/i18n';
import { UI } from '../lib/ui';

const COPY = {
  en: { crumb: 'Career guides', by: 'By ', team: ', Korrect Jobs team · Updated ', notYet: '' },
  fr: {
    crumb: 'Guides carrière',
    by: 'Par ', team: ', équipe Korrect Jobs · Mis à jour le ',
    notYet: 'Ce guide n’est pas encore traduit en français.',
  },
} satisfies Record<Locale, unknown>;

export function loader({ request, params, context }: Route.LoaderArgs) {
  const locale = requestLocale(request);
  const t = COPY[locale];
  const g = guidesFor(locale).find((x) => x.slug === params.slug);
  if (!g) throw data(null, { status: 404 });
  const origin = context.config.PUBLIC_URL;
  const urls = alternates(origin, `/guides/${g.slug}`);
  // A guide not yet translated shows in English under /fr/ and points Google to the English page.
  const url = g.translated ? urls[locale] : urls.en;
  const crumbs = [{ name: UI[locale].home, to: '/' }, { name: t.crumb, to: '/guides' }, { name: g.title }];
  const updated = formatLongDay(new Date(g.updated), g.translated ? locale : 'en', 'UTC');
  return {
    g,
    crumbs,
    updated,
    notYet: g.translated ? '' : t.notYet,
    adsOk: true,
    ld: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Article',
          headline: g.title,
          description: g.description,
          inLanguage: g.translated ? locale : 'en',
          datePublished: g.published,
          dateModified: g.updated,
          author: { '@type': 'Person', name: g.author, url: OPERATOR.owners.person.url, affiliation: { '@type': 'Organization', name: 'Korrect Jobs' } },
          publisher: { '@type': 'Organization', name: 'Korrect Jobs', logo: `${origin}/icon-512.png` },
          mainEntityOfPage: url,
          image: `${origin}/og.png`,
          ...(g.sources ? { citation: g.sources.map((s) => s.url) } : {}),
          ...(g.translated && locale !== 'en' ? { translationOfWork: { '@type': 'Article', url: urls.en } } : {}),
        },
        breadcrumbLd(origin, crumbs, url, locale),
      ],
    },
    seo: {
      title: `${g.title} | Korrect Jobs`,
      description: clip(g.description),
      canonical: url,
      alternates: g.translated ? urls : undefined,
      locale: g.translated ? locale : 'en',
      type: 'article' as const,
    },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

export default function GuidePage({ loaderData: d }: Route.ComponentProps) {
  const g = d.g;
  const t = COPY[useLocale()];
  return (
    <main id="main" className="wrap page">
      <JsonLd data={d.ld} />
      <Breadcrumbs items={d.crumbs} />
      <article lang={g.translated ? undefined : 'en'}>
        {d.notYet && <p className="notice">{d.notYet}</p>}
        <h1>{g.title}</h1>
        <p className="updated">
          {t.by}
          <a href={OPERATOR.owners.person.url}>{g.author}</a>
          {t.team}
          <time dateTime={g.updated}>{d.updated}</time>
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
        {g.sources && (
          <section>
            <h2>Sources</h2>
            <ul>
              {g.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noopener">
                    {s.name}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </article>
    </main>
  );
}
