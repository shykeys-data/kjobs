import { Form as RRForm, useLocation } from 'react-router';
import { stripLocale } from '@kjobs/shared';
import type { CountryOption } from '../lib/types';
import { Link, useLocale, useUi } from '../lib/i18n';

export function SiteHeader({ country, countries }: { country: CountryOption; countries: CountryOption[] }) {
  const { pathname: full, search } = useLocation();
  const pathname = stripLocale(full);
  const locale = useLocale();
  const ui = useUi();
  const back = encodeURIComponent(pathname + search);
  const here = (prefix: string) => (pathname === prefix || pathname.startsWith(`${prefix}/`) ? 'page' : undefined);
  return (
    <header className="site-header">
      <div className="wrap">
        <Link to="/" className="logo">
          <img src="/logo.png" alt={ui.logoAlt} width={227} height={24} />
        </Link>
        <nav aria-label="Main" className="main-nav">
          <Link to="/remote-jobs-africa" aria-current={here('/remote-jobs-africa') ?? (pathname === '/jobs' ? 'page' : undefined)}>
            {ui.navRemote}
          </Link>
          <Link to={`/remote-jobs-${country.slug}`} aria-current={pathname.startsWith('/remote-jobs-') && !pathname.startsWith('/remote-jobs-africa') ? 'page' : undefined}>
            {ui.navCountry}
          </Link>
          <Link to="/companies" aria-current={here('/companies') ?? here('/company')}>
            {ui.navCompanies}
          </Link>
          <Link to="/guides" aria-current={here('/guides')}>
            {ui.navGuides}
          </Link>
        </nav>
        <RRForm method="post" action="/country" className="country-pick" reloadDocument>
          <input type="hidden" name="to" value={full + search} />
          <label className="country-pick">
            <span>{ui.jobsFor}</span>
            <select
              id="country-pick"
              name="country"
              defaultValue={country.iso2}
              aria-label={ui.countryAria}
              onChange={(e) => e.currentTarget.form?.requestSubmit()}
            >
              {countries.map((c) => (
                <option key={c.iso2} value={c.iso2}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <noscript>
            <button type="submit" className="btn" style={{ minHeight: 38 }}>
              {ui.go}
            </button>
          </noscript>
        </RRForm>
        <nav aria-label={ui.langSwitchAria} className="lang-switch">
          <a href={`/language?lang=en&to=${back}`} rel="nofollow" hrefLang="en" lang="en" aria-current={locale === 'en' ? 'true' : undefined}>
            EN
          </a>
          <span aria-hidden="true">|</span>
          <a href={`/language?lang=fr&to=${back}`} rel="nofollow" hrefLang="fr" lang="fr" aria-current={locale === 'fr' ? 'true' : undefined}>
            FR
          </a>
        </nav>
        <Link to="/post-a-job" className="header-post press">
          {ui.postFree}
        </Link>
      </div>
    </header>
  );
}
