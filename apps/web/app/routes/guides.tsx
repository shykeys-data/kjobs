import type { Route } from './+types/guides';
import type { Locale } from '@kjobs/shared';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { guidesFor } from '../lib/guides';
import { seoMeta } from '../lib/seo';
import { Link, alternates, requestLocale, useLocale, useUi } from '../lib/i18n';

const COPY = {
  en: {
    title: 'Career guides for remote workers in Africa | Korrect Jobs',
    description: 'Practical guides for people in Africa looking for remote work: spotting fake jobs, understanding who can apply, and more.',
    crumb: 'Career guides',
    h1: 'Career guides',
    lede: 'Short, practical guides for finding and landing remote work from Africa.',
  },
  fr: {
    title: 'Guides carrière pour le travail à distance en Afrique | Korrect Jobs',
    description: 'Des guides pratiques pour chercher un emploi à distance depuis l’Afrique : repérer les fausses offres, comprendre qui peut postuler, et plus.',
    crumb: 'Guides carrière',
    h1: 'Guides carrière',
    lede: 'Des guides courts et pratiques pour trouver et décrocher un emploi à distance depuis l’Afrique.',
  },
} satisfies Record<Locale, unknown>;

export function loader({ request, context }: Route.LoaderArgs) {
  const locale = requestLocale(request);
  const t = COPY[locale];
  const urls = alternates(context.config.PUBLIC_URL, '/guides');
  return {
    guides: guidesFor(locale).map((g) => ({ slug: g.slug, title: g.title, description: g.description })),
    seo: { title: t.title, description: t.description, canonical: urls[locale], alternates: urls, locale },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

export default function Guides({ loaderData: d }: Route.ComponentProps) {
  const t = COPY[useLocale()];
  const ui = useUi();
  return (
    <main id="main" className="wrap page">
      <Breadcrumbs items={[{ name: ui.home, to: '/' }, { name: t.crumb }]} />
      <h1>{t.h1}</h1>
      <p>{t.lede}</p>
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
