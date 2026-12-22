import type { Route } from './+types/recommend';
import { searchJobs } from '@kjobs/core';
import { CATEGORIES, categoryName, searchQuerySchema, type Locale } from '@kjobs/shared';
import { UI } from '../lib/ui';
import { toCard } from '../lib/view.server';
import type { CardVM } from '../lib/types';

export interface Recommendation {
  job: CardVM;
  reason: string;
}

const CATEGORY_NAME = new Map(CATEGORIES.map((c) => [c.slug, c.name]));

/**
 * GET /recommend?t=designer&c=customer-support&x=12,40
 * Jobs open to the visitor's country that match their recent searches (t) and the categories
 * they look at (c), leaving out jobs they already opened (x). The browser sends these from its
 * own history; we store none of it.
 */
export async function loader({ request, context }: Route.LoaderArgs) {
  const url = new URL(request.url);
  // Shared address for both languages: the page says which one it wants.
  const locale: Locale = url.searchParams.get('lang') === 'fr' ? 'fr' : 'en';
  const ui = UI[locale];
  const terms = url.searchParams.getAll('t').map((t) => t.trim().slice(0, 100)).filter(Boolean).slice(0, 2);
  const cats = url.searchParams.getAll('c').filter((c) => CATEGORY_NAME.has(c)).slice(0, 2);
  const exclude = new Set(
    (url.searchParams.get('x') ?? '')
      .split(',')
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0)
      .slice(0, 30),
  );

  const asks: { reason: string; raw: Record<string, string> }[] = [
    ...terms.map((t) => ({ reason: ui.becauseSearched(t), raw: { q: t, sort: 'relevance' } })),
    ...cats.map((c) => ({ reason: ui.becauseLooked(locale === 'fr' ? categoryName(c, 'fr') : CATEGORY_NAME.get(c)!), raw: { category: c } })),
  ];
  if (!asks.length) return json([]);

  const now = new Date();
  const lists = await Promise.all(
    asks.map(async (a) => {
      const q = searchQuerySchema.parse({ ...a.raw, country: context.country, workplace: 'remote', limit: '8' });
      const r = await searchJobs(context.db, q, context.country);
      return r.items.map((j) => ({ job: toCard(j, now, locale, context.country), reason: a.reason }));
    }),
  );

  // Take one from each list in turn so a single search can't fill the block.
  const out: Recommendation[] = [];
  const seen = new Set<number>(exclude);
  for (let i = 0; out.length < 6 && lists.some((l) => l[i]); i++) {
    for (const l of lists) {
      const r = l[i];
      if (r && !seen.has(r.job.id) && out.length < 6) {
        seen.add(r.job.id);
        out.push(r);
      }
    }
  }
  return json(out);
}

function json(items: Recommendation[]) {
  return Response.json(
    { items },
    { headers: { 'Cache-Control': 'private, max-age=300', 'X-Robots-Tag': 'noindex' } },
  );
}
