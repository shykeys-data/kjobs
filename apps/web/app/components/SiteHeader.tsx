import { Form, Link, useLocation } from 'react-router';
import type { CountryOption } from '../lib/types';

export function SiteHeader({ country, countries }: { country: CountryOption; countries: CountryOption[] }) {
  const { pathname, search } = useLocation();
  const here = (prefix: string) => (pathname === prefix || pathname.startsWith(`${prefix}/`) ? 'page' : undefined);
  return (
    <header className="site-header">
      <div className="wrap">
        <Link to="/" className="logo">
          <img src="/logo.png" alt="Korrect Jobs home" width={227} height={24} />
        </Link>
        <nav aria-label="Main" className="main-nav">
          <Link to="/remote-jobs-africa" aria-current={here('/remote-jobs-africa') ?? (pathname === '/jobs' ? 'page' : undefined)}>
            Remote jobs
          </Link>
          <Link to={`/remote-jobs-${country.slug}`} aria-current={pathname.startsWith('/remote-jobs-') && !pathname.startsWith('/remote-jobs-africa') ? 'page' : undefined}>
            Jobs by country
          </Link>
          <Link to="/companies" aria-current={here('/companies') ?? here('/company')}>
            Companies
          </Link>
          <Link to="/guides" aria-current={here('/guides')}>
            Career guides
          </Link>
        </nav>
        <Form method="post" action="/country" className="country-pick" reloadDocument>
          <input type="hidden" name="to" value={pathname + search} />
          <label className="country-pick">
            <span>Jobs for</span>
            <select
              id="country-pick"
              name="country"
              defaultValue={country.iso2}
              aria-label="Country you live in"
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
              Go
            </button>
          </noscript>
        </Form>
        <Link to="/post-a-job" className="header-post press">
          Post a free job
        </Link>
      </div>
    </header>
  );
}
