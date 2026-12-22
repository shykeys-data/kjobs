import { CITIES } from '@kjobs/shared';
import { type RouteConfig, index, route } from '@react-router/dev/routes';

/**
 * Pages that exist in every language. English sits at the main address; French repeats each
 * page under /fr/ (plan: "Addresses and Google language tags"). Each French route reuses the
 * English file and reads the language from its address.
 */
const pages: [path: string, file: string, id?: string][] = [
  ['jobs', 'routes/search.tsx'],
  ['job/:slug', 'routes/job.tsx'],
  ['company/:slug', 'routes/company.tsx'],
  ['companies', 'routes/companies.tsx'],
  ['post-a-job', 'routes/post-job.tsx'],
  ['alerts', 'routes/alerts.tsx'],
  ['remote-jobs-africa-report', 'routes/report.tsx'],
  // One route per city: /jobs-in-lagos, /jobs-in-nairobi ... (listed in @kjobs/shared CITIES).
  ...CITIES.map((c): [string, string, string] => [`jobs-in-${c.slug}`, 'routes/city.tsx', `city-${c.slug}`]),
  ['guides', 'routes/guides.tsx'],
  ['guides/:slug', 'routes/guide.tsx'],
  ['about', 'routes/page.tsx', 'about'],
  ['how-we-source-jobs', 'routes/page.tsx', 'sourcing'],
  ['report-a-scam', 'routes/page.tsx', 'scam'],
  ['privacy', 'routes/page.tsx', 'privacy'],
  ['terms', 'routes/page.tsx', 'terms'],
  ['contact', 'routes/page.tsx', 'contact'],
  ['llms.txt', 'routes/llms.ts'],
];

const fileId = (file: string) => file.replace(/\.tsx?$/, '');

export default [
  index('routes/home.tsx'),
  route('fr', 'routes/home.tsx', { id: 'fr/home' }),
  ...pages.map(([path, file, id]) => (id ? route(path, file, { id }) : route(path, file))),
  ...pages.map(([path, file, id]) => route(`fr/${path}`, file, { id: `fr/${id ?? fileId(file)}` })),
  route('jobs/:slug', 'routes/legacy-job.tsx'),
  route('employers/verify', 'routes/employer-verify.tsx'),
  route('country', 'routes/country.tsx'),
  route('language', 'routes/language.ts'),
  route('recommend', 'routes/recommend.ts'),
  route('robots.txt', 'routes/robots.ts'),
  route('ads.txt', 'routes/ads-txt.ts'),
  route('indexnow.txt', 'routes/indexnow.ts'),
  route('llms-full.txt', 'routes/llms-full.ts'),
  route('sitemap.xml', 'routes/sitemap-index.ts'),
  route('sitemaps/:name', 'routes/sitemap.ts'),
  // Hubs: /remote-jobs-africa, /remote-jobs-kenya, /remote-jobs-kenya/design (brief, section 10)
  route('fr/:hub/:category?', 'routes/hub.tsx', { id: 'fr/routes/hub' }),
  route(':hub/:category?', 'routes/hub.tsx'),
] satisfies RouteConfig;
