import { redirect } from 'react-router';
import type { Route } from './+types/language';
import { LANG_COOKIE, isLocale, withLocale } from '@kjobs/shared';

/**
 * The EN | FR switcher and the language bar: /language?lang=fr&to=/remote-jobs-senegal.
 * Saves the choice for a year and opens the same page in that language. The visitor's choice
 * beats the country-based suggestion (plan: "Country-based default and the switcher").
 */
export function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const lang = url.searchParams.get('lang');
  const to = url.searchParams.get('to') ?? '/';
  const back = to.startsWith('/') && !to.startsWith('//') && !to.startsWith('/\\') ? to : '/';
  if (!isLocale(lang)) return redirect(back);
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return redirect(withLocale(back, lang), {
    headers: {
      'Set-Cookie': `${LANG_COOKIE}=${lang}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
}
