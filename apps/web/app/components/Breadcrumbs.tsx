import { Link } from 'react-router';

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

export function breadcrumbLd(origin: string, items: Crumb[], current: string) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: c.to ? origin + c.to : current,
    })),
  };
}
