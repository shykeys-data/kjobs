import { Links, Meta, Outlet, Scripts, ScrollRestoration, isRouteErrorResponse, redirect, useLocation, useRouteLoaderData } from 'react-router';
import type { Route } from './+types/root';
import '@fontsource-variable/inter/wght.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import './app.css';
import { SiteHeader } from './components/SiteHeader';
import { SiteFooter } from './components/SiteFooter';
import { LanguageBar } from './components/LanguageBar';
import { useAds } from './components/AdSlot';
import { listedHubs, localizeOptions, option, pickerOptions } from './lib/queries.server';
import { Link, langTag, localeFromPath, requestLocale, useUi } from './lib/i18n';
import { LANG_COOKIE, isLocale, suggestedLocale, withLocale } from '@kjobs/shared';
import { isbot } from 'isbot';
import { cookie } from './lib/cookies';

export async function loader({ request, context }: Route.LoaderArgs) {
  const locale = requestLocale(request);
  const hubs = await listedHubs(context.db).catch(() => []);
  const chosen = cookie(request, LANG_COOKIE);
  // Visitors from French-speaking countries who haven't picked a language get the French page.
  // Search engines and other bots always get the address they asked for, so both versions stay indexed.
  const bot = isbot(request.headers.get('user-agent') ?? '');
  const wantsFrench = locale === 'en' && !bot && !isLocale(chosen) && suggestedLocale(context.country, request.headers.get('accept-language')) === 'fr';
  if (wantsFrench && request.method === 'GET') {
    const url = new URL(request.url);
    const to = withLocale(url.pathname + url.search, 'fr');
    if (to !== url.pathname + url.search) throw redirect(to, { headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
  }
  const offerFrench = wantsFrench;
  return {
    locale,
    offerFrench,
    country: localizeOptions([option(context.country)], locale)[0]!,
    countries: pickerOptions(context.country, locale),
    footerHubs: localizeOptions(hubs.slice(0, 12), locale),
    nonce: context.nonce,
    env: context.config.APP_ENV,
    ads:
      context.config.ADSENSE_CLIENT && context.config.APP_ENV === 'production'
        ? { client: context.config.ADSENSE_CLIENT, list: context.config.ADSENSE_SLOT_LIST ?? null, job: context.config.ADSENSE_SLOT_JOB ?? null }
        : null,
    gaTag: context.config.GA_TAG_ID && context.config.APP_ENV === 'production' ? context.config.GA_TAG_ID : null,
  };
}

export const links: Route.LinksFunction = () => [
  { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
  { rel: 'icon', href: '/icon-512.png', type: 'image/png' },
  { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
  { rel: 'manifest', href: '/site.webmanifest' },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const data = useRouteLoaderData<typeof loader>('root');
  const nonce = data?.nonce;
  const { pathname } = useLocation();
  const locale = localeFromPath(pathname);
  const ui = useUi();
  const ads = useAds();
  return (
    <html lang={langTag(locale)}>
      <head>
        <meta charSet="utf-8" />
        {data?.gaTag && (
          <>
            <script async nonce={nonce} src={data.gaTag.startsWith('GTM-') ? `https://www.googletagmanager.com/gtm.js?id=${data.gaTag}` : `https://www.googletagmanager.com/gtag/js?id=${data.gaTag}`} />
            <script
              nonce={nonce}
              dangerouslySetInnerHTML={{
                __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());${data.gaTag.startsWith('GTM-') ? '' : `gtag('config','${data.gaTag}');`}`,
              }}
            />
          </>
        )}
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#042B52" />
        <Meta />
        <Links />
        {/* The account tag lets Google confirm the site on every page; the ad code loads only where useAds allows it. */}
        {data?.ads && <meta name="google-adsense-account" content={data.ads.client} />}
        {ads && <script async nonce={nonce} crossOrigin="anonymous" src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ads.client}`} />}
      </head>
      <body>
        <a href="#main" className="skip">
          {ui.skip}
        </a>
        {data?.offerFrench && <LanguageBar />}
        {data && <SiteHeader country={data.country} countries={data.countries} />}
        {children}
        {data && <SiteFooter hubs={data.footerHubs} />}
        <ScrollRestoration nonce={nonce} />
        <Scripts nonce={nonce} />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const ui = useUi();
  let title = ui.errTitle;
  let body = ui.errBody;
  let status = 500;
  if (isRouteErrorResponse(error)) {
    status = error.status;
    if (error.status === 404) {
      title = ui.err404Title;
      body = ui.err404Body;
    } else if (error.status === 410) {
      title = ui.err410Title;
      body = ui.err410Body;
    }
  } else if (import.meta.env.DEV && error instanceof Error) {
    body = error.message;
  }
  return (
    <main id="main" className="wrap oops">
      <title>{`${title} | Korrect Jobs`}</title>
      <meta name="robots" content="noindex" />
      <p className="small">{ui.error(status)}</p>
      <h1>{title}</h1>
      <p>{body}</p>
      <p style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <Link className="btn btn-primary press cta" to="/remote-jobs-africa">
          {ui.errSeeRemote}
        </Link>
        <Link className="btn press" to="/">
          {ui.errHome}
        </Link>
      </p>
    </main>
  );
}
