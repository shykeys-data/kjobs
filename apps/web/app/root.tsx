import { Links, Meta, Outlet, Scripts, ScrollRestoration, isRouteErrorResponse, useRouteLoaderData, Link } from 'react-router';
import type { Route } from './+types/root';
import '@fontsource-variable/inter/wght.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import './app.css';
import { SiteHeader } from './components/SiteHeader';
import { SiteFooter } from './components/SiteFooter';
import { indexedHubs, option, pickerOptions } from './lib/queries.server';

export async function loader({ context }: Route.LoaderArgs) {
  const hubs = await indexedHubs(context.db).catch(() => []);
  return {
    country: option(context.country),
    countries: pickerOptions(context.country),
    footerHubs: hubs.slice(0, 12),
    nonce: context.nonce,
    env: context.config.APP_ENV,
    ads:
      context.config.ADSENSE_CLIENT && context.config.APP_ENV === 'production'
        ? { client: context.config.ADSENSE_CLIENT, list: context.config.ADSENSE_SLOT_LIST ?? null, job: context.config.ADSENSE_SLOT_JOB ?? null }
        : null,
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
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#042B52" />
        <Meta />
        <Links />
        {data?.ads && (
          <script async nonce={nonce} crossOrigin="anonymous" src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${data.ads.client}`} />
        )}
      </head>
      <body>
        <a href="#main" className="skip">
          Skip to content
        </a>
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
  let title = 'Something went wrong';
  let body = 'Please try again in a minute. If it keeps happening, tell us through the contact page.';
  let status = 500;
  if (isRouteErrorResponse(error)) {
    status = error.status;
    if (error.status === 404) {
      title = 'We couldn’t find that page';
      body = 'The link may be old or mistyped. Search the latest jobs instead.';
    } else if (error.status === 410) {
      title = 'This job has closed';
      body = 'The employer is no longer taking applications. Search for similar open jobs.';
    }
  } else if (import.meta.env.DEV && error instanceof Error) {
    body = error.message;
  }
  return (
    <main id="main" className="wrap oops">
      <title>{`${title} | Korrect Jobs`}</title>
      <meta name="robots" content="noindex" />
      <p className="small">Error {status}</p>
      <h1>{title}</h1>
      <p>{body}</p>
      <p style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <Link className="btn btn-primary press cta" to="/remote-jobs-africa">
          See remote jobs
        </Link>
        <Link className="btn press" to="/">
          Go to the home page
        </Link>
      </p>
    </main>
  );
}
