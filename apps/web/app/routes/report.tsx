import type { Route } from './+types/report';
import { categoryName, countryBySlug, countryName, formatLongDay, formatNumber, type Locale } from '@kjobs/shared';
import { Link, alternates, requestLocale, useLocale } from '../lib/i18n';
import { UI } from '../lib/ui';
import { Breadcrumbs, breadcrumbLd } from '../components/Breadcrumbs';
import { JsonLd } from '../components/JsonLd';
import { africaReport, option } from '../lib/queries.server';
import { clip, seoMeta } from '../lib/seo';

type P = (n: number) => number;
type F = (n: number) => string;

const COPY = {
  en: {
    crumb: 'Remote jobs open to Africa: live report',
    f1: (day: string, live: string) => `As of ${day}, Korrect Jobs lists ${live} live remote jobs that people living in Africa can apply to.`,
    f2: (p: { w: number; a: number; e: number; n: number }) =>
      `${p.w}% of those jobs are open worldwide, ${p.a}% are open to all of Africa, ${p.e}% to Africa, Europe and the Middle East, and ${p.n}% name specific African countries.`,
    f3: (list: string) => `The largest fields are ${list}.`,
    field: (name: string, n: string) => `${name.toLowerCase()} (${n} jobs)`,
    f4: (s: number, u: number) => `${s}% of the jobs state a salary, and ${u}% state pay in US dollars.`,
    f5: (w: string, m: string) => `${w} jobs were added in the last 7 days and ${m} in the last 30 days.`,
    f6: (p: number) => `${p}% come straight from employers' own careers pages or employer posts; the rest come from job boards whose terms allow reuse.`,
    f7: (c: string, n: string) => `Applicants in ${c} have the most options, with ${n} remote jobs open to them.`,
    desc: (n: string) => `Live figures on remote jobs open to people in Africa: ${n} jobs, by country, field and company. Updated hourly by Korrect Jobs.`,
    dsName: 'Remote jobs open to applicants in Africa',
    dsDesc: (f: string) => `Counts of live remote job listings open to people living in Africa, by who can apply, country, job field and hiring company. ${f}`,
    title: (n: string) => `Remote jobs open to Africa: live report (${n} jobs) | Korrect Jobs`,
    h1: 'Remote jobs open to Africa: live report',
    updated: 'Korrect Jobs data · Updated ',
    hourly: ', refreshed every hour',
    key: 'Key findings',
    who: 'Who can apply',
    openTo: 'Open to',
    jobs: 'Jobs',
    share: 'Share',
    pct: (n: number) => `${n}%`,
    rowWorld: 'Anyone, worldwide',
    rowAfrica: 'All of Africa',
    rowEmea: 'Africa, Europe and the Middle East',
    rowNamed: 'Named African countries only',
    countriesH: 'Remote jobs open to each country',
    countriesP: 'Every worldwide, Africa-wide and Africa/EMEA job counts for every country; "named" jobs list that country by name.',
    country: 'Country',
    openRemote: 'Open remote jobs',
    named: 'Name the country',
    fieldsH: 'Jobs by field',
    fieldCol: 'Field',
    companiesH: 'Companies with the most remote jobs open to Africa',
    company: 'Company',
    methodH: 'How we count',
    method:
      "The figures count remote jobs that are live on Korrect Jobs right now. We import jobs several times a day from employers' careers pages and from job boards whose terms allow reuse, drop duplicates, check each for scam signs, and tag who can apply from the posting's own location rules. Jobs close when the source removes them, jobs from job boards also close after 30 days, and jobs from careers pages after six months.",
    methodLink: 'Read how we source jobs',
    useH: 'Use these figures',
    use: 'You may quote and republish these figures under CC BY 4.0. Please credit "Korrect Jobs (korrectjobs.com)" and link to this page.',
  },
  fr: {
    crumb: 'Emplois à distance ouverts à l’Afrique : rapport en direct',
    f1: (day: string, live: string) => `Au ${day}, Korrect Jobs recense ${live} emplois à distance en ligne auxquels les personnes qui vivent en Afrique peuvent postuler.`,
    f2: (p: { w: number; a: number; e: number; n: number }) =>
      `${p.w} % de ces offres sont ouvertes au monde entier, ${p.a} % à toute l’Afrique, ${p.e} % à l’Afrique, l’Europe et le Moyen-Orient, et ${p.n} % citent des pays africains précis.`,
    f3: (list: string) => `Les domaines les plus fournis sont : ${list}.`,
    field: (name: string, n: string) => `${name.toLowerCase()} (${n} offres)`,
    f4: (s: number, u: number) => `${s} % des offres indiquent un salaire, et ${u} % un salaire en dollars américains.`,
    f5: (w: string, m: string) => `${w} offres ont été ajoutées ces 7 derniers jours et ${m} ces 30 derniers jours.`,
    f6: (p: number) => `${p} % viennent directement des pages carrières des employeurs ou d’offres publiées par eux ; les autres viennent de sites d’emploi dont les conditions autorisent la reprise.`,
    f7: (c: string, n: string) => `Les candidats ${c} ont le plus de choix, avec ${n} emplois à distance qui leur sont ouverts.`,
    desc: (n: string) => `Chiffres en direct sur les emplois à distance ouverts aux personnes en Afrique : ${n} offres, par pays, domaine et entreprise. Mis à jour toutes les heures par Korrect Jobs.`,
    dsName: 'Emplois à distance ouverts aux candidats en Afrique',
    dsDesc: (f: string) => `Nombre d’offres d’emploi à distance en ligne ouvertes aux personnes qui vivent en Afrique, par qui peut postuler, pays, domaine et entreprise. ${f}`,
    title: (n: string) => `Emplois à distance ouverts à l’Afrique : rapport en direct (${n} offres) | Korrect Jobs`,
    h1: 'Emplois à distance ouverts à l’Afrique : rapport en direct',
    updated: 'Données Korrect Jobs · Mis à jour le ',
    hourly: ', actualisé toutes les heures',
    key: 'Les chiffres clés',
    who: 'Qui peut postuler',
    openTo: 'Ouvert à',
    jobs: 'Offres',
    share: 'Part',
    pct: (n: number) => `${n} %`,
    rowWorld: 'Tout le monde',
    rowAfrica: 'Toute l’Afrique',
    rowEmea: 'Afrique, Europe et Moyen-Orient',
    rowNamed: 'Seulement des pays africains cités',
    countriesH: 'Emplois à distance ouverts dans chaque pays',
    countriesP: 'Chaque offre « monde entier », « toute l’Afrique » et « Afrique/EMEA » compte pour chaque pays ; les offres « citées » nomment ce pays.',
    country: 'Pays',
    openRemote: 'Emplois à distance ouverts',
    named: 'Citent le pays',
    fieldsH: 'Offres par domaine',
    fieldCol: 'Domaine',
    companiesH: 'Entreprises avec le plus d’emplois à distance ouverts à l’Afrique',
    company: 'Entreprise',
    methodH: 'Comment nous comptons',
    method:
      'Les chiffres comptent les emplois à distance en ligne sur Korrect Jobs en ce moment. Nous importons des offres plusieurs fois par jour depuis les pages carrières des employeurs et des sites d’emploi dont les conditions autorisent la reprise, retirons les doublons, vérifions chaque offre contre les arnaques et étiquetons qui peut postuler d’après les règles de lieu de l’annonce. Les offres ferment quand la source les retire ; celles des sites d’emploi ferment aussi après 30 jours, et celles des pages carrières après six mois.',
    methodLink: 'Lire d’où viennent nos offres',
    useH: 'Réutiliser ces chiffres',
    use: 'Vous pouvez citer et republier ces chiffres sous licence CC BY 4.0. Merci de créditer « Korrect Jobs (korrectjobs.com) » et de faire un lien vers cette page.',
  },
} satisfies Record<Locale, unknown>;

export async function loader({ request, context }: Route.LoaderArgs) {
  const locale = requestLocale(request);
  const t = COPY[locale];
  const fmt: F = (n) => formatNumber(n, locale);
  const report = await africaReport(context.db);
  // Country and field names in the page's language; the figures are the same for both.
  const r = {
    ...report,
    countries: report.countries.map((c) => ({ ...c, name: countryName(countryBySlug(c.slug)?.iso2 ?? c.slug, locale) })),
    categories: report.categories.map((c) => ({ ...c, name: categoryName(c.slug, locale) })),
  };
  const origin = context.config.PUBLIC_URL;
  const urls = alternates(origin, '/remote-jobs-africa-report');
  const url = urls[locale];
  const pct: P = (n) => (r.live ? Math.round((n / r.live) * 100) : 0);
  const day = formatLongDay(new Date(r.updatedAt), locale, 'UTC');
  const topCats = r.categories.filter((c) => c.slug !== 'other').slice(0, 3);
  const topCountry = r.countries[0];
  const topIso = topCountry ? countryBySlug(topCountry.slug)?.iso2 : undefined;
  const crumbs = [{ name: UI[locale].home, to: '/' }, { name: t.crumb }];

  // AI-SEO: each finding stands on its own, names its date and source, and can be quoted alone.
  const findings = [
    t.f1(day, fmt(r.live)),
    t.f2({ w: pct(r.worldwide), a: pct(r.africaWide), e: pct(r.emea), n: pct(r.namedCountries) }),
    topCats.length ? t.f3(topCats.map((c) => t.field(c.name, fmt(c.n))).join(', ')) : '',
    t.f4(pct(r.withSalary), pct(r.usd)),
    t.f5(fmt(r.newWeek), fmt(r.newMonth)),
    t.f6(pct(r.fromEmployers)),
    topCountry && topIso ? t.f7(locale === 'fr' ? option(topIso, 'fr').in : topCountry.name, fmt(topCountry.n)) : '',
  ].filter(Boolean);

  const description = clip(t.desc(fmt(r.live)));
  return {
    adsOk: true,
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
          name: t.dsName,
          description: t.dsDesc(findings[0] ?? ''),
          url,
          inLanguage: locale,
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
        breadcrumbLd(origin, crumbs, url, locale),
      ],
    },
    seo: { title: t.title(fmt(r.live)), description, canonical: url, alternates: urls, locale },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

export default function Report({ loaderData: d }: Route.ComponentProps) {
  const locale = useLocale();
  const t = COPY[locale];
  const fmt: F = (n) => formatNumber(n, locale);
  const r = d.r;
  return (
    <main id="main" className="wrap page report">
      <JsonLd data={d.ld} />
      <Breadcrumbs items={d.crumbs} />
      <article>
        <h1>{t.h1}</h1>
        <p className="updated">
          {t.updated}
          <time dateTime={r.updatedAt}>{d.day}</time>
          {t.hourly}
        </p>

        <section aria-labelledby="key">
          <h2 id="key">{t.key}</h2>
          <ul className="findings">
            {d.findings.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="who">
          <h2 id="who">{t.who}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">{t.openTo}</th>
                  <th scope="col" className="num">{t.jobs}</th>
                  <th scope="col" className="num">{t.share}</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>{t.rowWorld}</td><td className="num">{fmt(r.worldwide)}</td><td className="num">{t.pct(d.pct.worldwide)}</td></tr>
                <tr><td>{t.rowAfrica}</td><td className="num">{fmt(r.africaWide)}</td><td className="num">{t.pct(d.pct.africa)}</td></tr>
                <tr><td>{t.rowEmea}</td><td className="num">{fmt(r.emea)}</td><td className="num">{t.pct(d.pct.emea)}</td></tr>
                <tr><td>{t.rowNamed}</td><td className="num">{fmt(r.namedCountries)}</td><td className="num">{t.pct(d.pct.named)}</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="countries">
          <h2 id="countries">{t.countriesH}</h2>
          <p>{t.countriesP}</p>
          <div className="table-scroll">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">{t.country}</th>
                  <th scope="col" className="num">{t.openRemote}</th>
                  <th scope="col" className="num">{t.named}</th>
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
          <h2 id="fields">{t.fieldsH}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead>
                <tr><th scope="col">{t.fieldCol}</th><th scope="col" className="num">{t.jobs}</th></tr>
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
          <h2 id="companies">{t.companiesH}</h2>
          <div className="table-scroll">
            <table className="data">
              <thead>
                <tr><th scope="col">{t.company}</th><th scope="col" className="num">{t.jobs}</th></tr>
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
          <h2 id="method">{t.methodH}</h2>
          <p>
            {t.method} <Link to="/how-we-source-jobs">{t.methodLink}</Link>.
          </p>
          <h3>{t.useH}</h3>
          <p>{t.use}</p>
        </section>
      </article>
    </main>
  );
}
