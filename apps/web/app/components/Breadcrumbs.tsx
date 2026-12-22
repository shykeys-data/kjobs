import { withLocale, type Locale } from '@kjobs/shared';
import { Link } from '../lib/i18n';

export interface Crumb {
  name: string;
  to?: string;
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="crumbs">
      <ol>
        {items.map((c, i) => (
          <li key={c.name + i} aria-current={c.to ? undefined : 'page'}>
            {i > 0 && <span aria-hidden="true">› </span>}
            {c.to ? <Link to={c.to}>{c.name}</Link> : c.name}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Breadcrumb markup. Pass the page's language so French crumbs point to French pages. */
export function breadcrumbLd(origin: string, items: Crumb[], current: string, locale: Locale = 'en') {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: c.to ? origin + withLocale(c.to, locale) : current,
    })),
  };
}
