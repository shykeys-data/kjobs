/**
 * Language plumbing for the site. English lives at the main address, French under /fr/.
 * Import Link and Form from here instead of react-router: they put every site path in the
 * page's language, so a French visitor stays on French pages.
 */
import { Form as RRForm, Link as RRLink, useLocation, type FormProps, type LinkProps } from 'react-router';
import { LOCALE_TAGS, localeFromPath, stripLocale, withLocale, type Locale } from '@kjobs/shared';
import { UI } from './ui';

export { localeFromPath, stripLocale, withLocale, type Locale };

/** The language of the page being shown. */
export function useLocale(): Locale {
  return localeFromPath(useLocation().pathname);
}

/** Interface words for the page's language. */
export function useUi() {
  return UI[useLocale()];
}

/** The language of a request, for loaders and actions. */
export function requestLocale(request: Request): Locale {
  return localeFromPath(new URL(request.url).pathname);
}

/** The path without /fr, for loaders that read their own address. */
export function requestPath(request: Request): string {
  return stripLocale(new URL(request.url).pathname);
}

export function Link({ to, ...rest }: LinkProps & { ref?: React.Ref<HTMLAnchorElement> }) {
  const locale = useLocale();
  return <RRLink to={typeof to === 'string' ? withLocale(to, locale) : to} {...rest} />;
}

export function Form({ action, ...rest }: FormProps & { ref?: React.Ref<HTMLFormElement> }) {
  const locale = useLocale();
  return <RRForm action={typeof action === 'string' ? withLocale(action, locale) : action} {...rest} />;
}

/** One page's address in both languages, for canonical and hreflang tags. */
export function alternates(origin: string, path: string) {
  const bare = stripLocale(path);
  return { en: origin + bare, fr: origin + withLocale(bare, 'fr') };
}

export function langTag(locale: Locale): string {
  return LOCALE_TAGS[locale].lang;
}
