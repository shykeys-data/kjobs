import type { MetaDescriptor } from 'react-router';
import { LOCALE_TAGS, type Locale } from '@kjobs/shared';

export interface Seo {
  title: string;
  description: string;
  /** Absolute URL. */
  canonical: string;
  noindex?: boolean;
  image?: string;
  type?: 'website' | 'article';
  /** The page's language. English when left out. */
  locale?: Locale;
  /**
   * The page in each language, when both are real translations. Adds hreflang links (en, fr,
   * x-default = English). Leave out for pages whose French copy points Google to English, like job pages.
   */
  alternates?: { en: string; fr: string };
}

const SITE = 'Korrect Jobs';

/** Title, description, canonical, robots and social tags for one page. */
export function seoMeta(seo: Seo | undefined): MetaDescriptor[] {
  if (!seo) return [{ title: SITE }];
  const origin = new URL(seo.canonical).origin;
  const image = seo.image ?? `${origin}/og.png`;
  const tags: MetaDescriptor[] = [
    { title: seo.title },
    { name: 'description', content: seo.description },
    { tagName: 'link', rel: 'canonical', href: seo.canonical },
    { property: 'og:site_name', content: SITE },
    { property: 'og:type', content: seo.type ?? 'website' },
    { property: 'og:title', content: seo.title },
    { property: 'og:description', content: seo.description },
    { property: 'og:url', content: seo.canonical },
    { property: 'og:image', content: image },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { property: 'og:locale', content: LOCALE_TAGS[seo.locale ?? 'en'].og },
    { name: 'twitter:card', content: 'summary_large_image' },
  ];
  if (seo.alternates && !seo.noindex) {
    tags.push(
      { tagName: 'link', rel: 'alternate', hrefLang: 'en', href: seo.alternates.en },
      { tagName: 'link', rel: 'alternate', hrefLang: 'fr', href: seo.alternates.fr },
      { tagName: 'link', rel: 'alternate', hrefLang: 'x-default', href: seo.alternates.en },
    );
  }
  if (seo.noindex) tags.push({ name: 'robots', content: 'noindex, follow' });
  return tags;
}

/** Keeps meta descriptions inside what search results show. */
export function clip(text: string, max = 158): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 60))}…`;
}

/** "Nigeria, Kenya and Ghana" */
export function listAnd(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
