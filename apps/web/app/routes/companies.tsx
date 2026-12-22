import type { Route } from './+types/companies';
import { formatNumber, type Locale } from '@kjobs/shared';
import { Link, alternates, requestLocale, useLocale, useUi } from '../lib/i18n';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { VerifiedTag } from '../components/Badge';
import { companiesWithJobs } from '../lib/queries.server';
import { seoMeta } from '../lib/seo';

const COPY = {
  en: {
    title: 'Companies hiring people in Africa | Korrect Jobs',
    desc: (n: string) => `${n} companies with open jobs on Korrect Jobs, from employers' own careers pages and trusted job boards.`,
    crumb: 'Companies',
    h1: 'Companies hiring',
    lede: (n: string) => `${n} companies have open jobs on Korrect Jobs, most hiring first.`,
  },
  fr: {
    title: 'Entreprises qui recrutent en Afrique | Korrect Jobs',
    desc: (n: string) => `${n} entreprises ont des offres ouvertes sur Korrect Jobs, issues de leurs pages carrières et de sites d’emploi de confiance.`,
    crumb: 'Entreprises',
    h1: 'Entreprises qui recrutent',
    lede: (n: string) => `${n} entreprises ont des offres ouvertes sur Korrect Jobs, celles qui recrutent le plus en premier.`,
  },
} satisfies Record<Locale, unknown>;

export async function loader({ request, context }: Route.LoaderArgs) {
  const locale = requestLocale(request);
  const t = COPY[locale];
  const companies = await companiesWithJobs(context.db, 300);
  const urls = alternates(context.config.PUBLIC_URL, '/companies');
  return {
    companies,
    seo: { title: t.title, description: t.desc(formatNumber(companies.length, locale)), canonical: urls[locale], alternates: urls, locale },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

export default function Companies({ loaderData: d }: Route.ComponentProps) {
  const locale = useLocale();
  const t = COPY[locale];
  const ui = useUi();
  return (
    <main id="main" className="wrap hub">
      <Breadcrumbs items={[{ name: ui.home, to: '/' }, { name: t.crumb }]} />
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h1>{t.h1}</h1>
        <p style={{ margin: 0, color: '#334155', fontSize: 17 }}>{t.lede(formatNumber(d.companies.length, locale))}</p>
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
