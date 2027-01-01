import { data } from 'react-router';
import type { Route } from './+types/city';
import { cityJobs, searchJobs } from '@kjobs/core';
import { CITIES, cityBySlug, cityIn, cityName, countryByIso, formatDay, formatNumber, searchQuerySchema, type Locale } from '@kjobs/shared';
import { Breadcrumbs, breadcrumbLd } from '../components/Breadcrumbs';
import { JobRow } from '../components/JobCard';
import { AlertForm } from '../components/AlertForm';
import { JsonLd } from '../components/JsonLd';
import { CITY_MIN_JOBS, cityLocalCounts, option } from '../lib/queries.server';
import { toCard } from '../lib/view.server';
import { clip, seoMeta } from '../lib/seo';
import { Link, alternates, requestLocale, requestPath, useLocale, useUi } from '../lib/i18n';
import { UI } from '../lib/ui';
import type { CountryOption } from '../lib/types';

/** A city in the page's language: its name and its "in" form ("Dakar" / "à Dakar"). */
type CityText = { name: string; in: string };

const COPY = {
  en: {
    crumbCountry: (c: CountryOption) => `Jobs in ${c.name}`,
    crumbCity: (city: CityText) => `Jobs in ${city.name}`,
    lede: (day: string, local: number, localN: string, remoteN: string, city: CityText, c: CountryOption) =>
      `On ${day}, Korrect Jobs lists ${localN} on-site and hybrid ${local === 1 ? 'job' : 'jobs'} in ${city.name}, plus ${remoteN} remote jobs open to people in ${c.name}.`,
    qCount: (city: CityText) => `How many jobs are there in ${city.name} right now?`,
    aCount: (lede: string) => `${lede} Every job shows where it came from, and you apply on the original posting.`,
    qRemote: (city: CityText) => `Can I work remotely from ${city.name}?`,
    aRemote: (n: string, c: CountryOption) => `Yes. ${n} remote jobs on Korrect Jobs accept applicants living in ${c.name}, either by naming the country, accepting all of Africa, or hiring worldwide.`,
    qFee: 'Do I pay to apply?',
    aFee: 'No. Korrect Jobs never charges job seekers. A real employer never asks for a fee for training, equipment or "processing"; report any job that does.',
    title: (city: CityText, c: CountryOption, n: string) => `Jobs in ${city.name}, ${c.name} (${n} open) | Korrect Jobs`,
    desc: (lede: string) => `${lede} Updated daily, with the source on every job.`,
    h1: (city: CityText) => `Jobs in ${city.name}`,
    alertH: (c: CountryOption) => `Get new ${c.name} jobs by email`,
    localH: (city: CityText) => `On-site and hybrid jobs in ${city.name}`,
    emptyLocal: (city: CityText) => `No on-site or hybrid jobs in ${city.name} right now. Employers can`,
    emptyLink: 'post one for free',
    remoteH: (city: CityText) => `Remote jobs you can do from ${city.name}`,
    seeAll: (n: string, c: CountryOption) => `See all ${n} remote jobs open to ${c.name} →`,
    othersAria: 'Other cities',
    othersH: 'Jobs in other cities',
  },
  fr: {
    crumbCountry: (c: CountryOption) => `Offres ${c.in}`,
    crumbCity: (city: CityText) => `Offres ${city.in}`,
    lede: (day: string, local: number, localN: string, remoteN: string, city: CityText, c: CountryOption) =>
      `Le ${day}, Korrect Jobs recense ${localN} ${local === 1 ? 'offre' : 'offres'} sur site ou hybrides ${city.in}, et ${remoteN} emplois à distance ouverts aux personnes qui vivent ${c.in}.`,
    qCount: (city: CityText) => `Combien d’offres d’emploi y a-t-il ${city.in} en ce moment ?`,
    aCount: (lede: string) => `${lede} Chaque offre indique sa provenance, et vous postulez sur l’annonce d’origine.`,
    qRemote: (city: CityText) => `Puis-je travailler à distance depuis ${city.name} ?`,
    aRemote: (n: string, c: CountryOption) =>
      `Oui. ${n} emplois à distance sur Korrect Jobs acceptent les candidats qui vivent ${c.in} : l’employeur cite le pays, accepte toute l’Afrique ou recrute dans le monde entier.`,
    qFee: 'Dois-je payer pour postuler ?',
    aFee: 'Non. Korrect Jobs ne fait jamais payer les candidats. Un vrai employeur ne demande jamais de frais de formation, de matériel ou de « dossier » ; signalez toute offre qui le fait.',
    title: (city: CityText, c: CountryOption, n: string) => `Offres d’emploi ${city.in}, ${c.name} (${n} ouvertes) | Korrect Jobs`,
    desc: (lede: string) => `${lede} Mis à jour chaque jour, avec la source sur chaque offre.`,
    h1: (city: CityText) => `Offres d’emploi ${city.in}`,
    alertH: (c: CountryOption) => `Recevez les nouvelles offres ${c.in} par e-mail`,
    localH: (city: CityText) => `Offres sur site et hybrides ${city.in}`,
    emptyLocal: (city: CityText) => `Aucune offre sur site ou hybride ${city.in} pour le moment. Les employeurs peuvent`,
    emptyLink: 'en publier une gratuitement',
    remoteH: (city: CityText) => `Emplois à distance possibles depuis ${city.name}`,
    seeAll: (n: string, c: CountryOption) => `Voir les ${n} emplois à distance ouverts ${c.in} →`,
    othersAria: 'Autres villes',
    othersH: 'Offres dans d’autres villes',
  },
} satisfies Record<Locale, unknown>;

/** /jobs-in-{city}: on-site and hybrid jobs in the city, then remote jobs open to its country. */
export async function loader({ request, context }: Route.LoaderArgs) {
  const locale = requestLocale(request);
  const t = COPY[locale];
  const slug = requestPath(request).replace(/^\/jobs-in-/, '').replace(/\/$/, '');
  const found = cityBySlug(slug);
  const c = found ? countryByIso(found.iso2) : undefined;
  if (!found || !c) throw data(null, { status: 404 });
  const country = option(c.iso2, locale);
  const city: CityText = { name: cityName(found.slug, found.name, locale), in: cityIn(found.slug, found.name, locale) };
  const { db, config } = context;
  const now = new Date();
  const n = (v: number) => formatNumber(v, locale);
  const [local, remote, counts] = await Promise.all([
    cityJobs(db, found, 40),
    searchJobs(db, searchQuerySchema.parse({ country: found.iso2, workplace: 'remote', limit: '10' }), found.iso2),
    cityLocalCounts(db),
  ]);
  const origin = config.PUBLIC_URL;
  const urls = alternates(origin, `/jobs-in-${found.slug}`);
  const url = urls[locale];
  const day = formatDay(now, locale, 'UTC');
  const crumbs = [{ name: UI[locale].home, to: '/' }, { name: t.crumbCountry(country), to: `/remote-jobs-${country.slug}` }, { name: t.crumbCity(city) }];
  const lede = t.lede(day, local.total, n(local.total), n(remote.total), city, country);
  const faq = [
    { q: t.qCount(city), a: t.aCount(lede) },
    { q: t.qRemote(city), a: t.aRemote(n(remote.total), country) },
    { q: t.qFee, a: t.aFee },
  ];
  const others = CITIES.filter((x) => x.slug !== found.slug && (counts.get(x.slug) ?? 0) >= CITY_MIN_JOBS).map((x) => ({ name: cityName(x.slug, x.name, locale), slug: x.slug }));
  const indexable = local.total >= CITY_MIN_JOBS;
  return {
    city: { ...city, slug: found.slug },
    country,
    local: { items: local.items.map((j) => toCard(j, now, locale, found.iso2)), total: local.total },
    remote: { items: remote.items.map((j) => toCard(j, now, locale, found.iso2)), total: remote.total },
    lede,
    faq,
    others,
    crumbs,
    ld: {
      '@context': 'https://schema.org',
      '@graph': [
        breadcrumbLd(origin, crumbs, url, locale),
        { '@type': 'FAQPage', inLanguage: locale, mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
      ],
    },
    seo: {
      title: t.title(city, country, n(local.total + remote.total)),
      description: clip(t.desc(lede)),
      canonical: url,
      alternates: urls,
      locale,
      noindex: !indexable,
    },
    adsOk: indexable,
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

export default function City({ loaderData: d }: Route.ComponentProps) {
  const locale = useLocale();
  const t = COPY[locale];
  const ui = useUi();
  return (
    <main id="main" className="wrap hub city">
      <JsonLd data={d.ld} />
      <Breadcrumbs items={d.crumbs} />
      <div className="hub-top">
        <div>
          <h1>{t.h1(d.city)}</h1>
          <p className="lede">{d.lede}</p>
        </div>
        <section className="tint hub-alert-top">
          <h2>{t.alertH(d.country)}</h2>
          <p>{ui.alertSub}</p>
          <AlertForm scope={{ country: d.country.iso2 }} />
        </section>
      </div>

      <section className="hub-list" aria-labelledby="local-h">
        <h2 id="local-h">{t.localH(d.city)}</h2>
        {d.local.items.length ? (
          <div className="results">
            {d.local.items.map((j) => (
              <JobRow key={j.id} job={j} />
            ))}
          </div>
        ) : (
          <p className="empty">
            {t.emptyLocal(d.city)} <Link to="/post-a-job">{t.emptyLink}</Link>.
          </p>
        )}
      </section>

      <section className="hub-list" aria-labelledby="remote-h">
        <h2 id="remote-h">{t.remoteH(d.city)}</h2>
        <div className="results">
          {d.remote.items.map((j) => (
            <JobRow key={j.id} job={j} />
          ))}
        </div>
        <p>
          <Link to={`/remote-jobs-${d.country.slug}`}>{t.seeAll(formatNumber(d.remote.total, locale), d.country)}</Link>
        </p>
      </section>

      <section className="explain faq" aria-labelledby="faq-h">
        <h2 id="faq-h">{ui.faqTitle}</h2>
        {d.faq.map((f) => (
          <div key={f.q}>
            <h3>{f.q}</h3>
            <p>{f.a}</p>
          </div>
        ))}
      </section>

      {d.others.length > 0 && (
        <nav className="explain" aria-label={t.othersAria}>
          <h2>{t.othersH}</h2>
          <p className="chips">
            {d.others.map((c) => (
              <Link key={c.slug} to={`/jobs-in-${c.slug}`} className="chip">
                {c.name}
              </Link>
            ))}
          </p>
        </nav>
      )}
    </main>
  );
}
