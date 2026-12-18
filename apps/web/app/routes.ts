import { CITIES } from '@kjobs/shared';
import { type RouteConfig, index, route } from '@react-router/dev/routes';

export default [
  index('routes/home.tsx'),
  route('jobs', 'routes/search.tsx'),
  route('jobs/:slug', 'routes/legacy-job.tsx'),
  route('job/:slug', 'routes/job.tsx'),
  route('company/:slug', 'routes/company.tsx'),
  route('companies', 'routes/companies.tsx'),
  route('post-a-job', 'routes/post-job.tsx'),
  route('employers/verify', 'routes/employer-verify.tsx'),
  route('alerts', 'routes/alerts.tsx'),
  route('country', 'routes/country.tsx'),
  route('remote-jobs-africa-report', 'routes/report.tsx'),
  // One route per city: /jobs-in-lagos, /jobs-in-nairobi ... (listed in @kjobs/shared CITIES).
  ...CITIES.map((c) => route(`jobs-in-${c.slug}`, 'routes/city.tsx', { id: `city-${c.slug}` })),
  route('guides', 'routes/guides.tsx'),
  route('guides/:slug', 'routes/guide.tsx'),
  route('about', 'routes/page.tsx', { id: 'about' }),
  route('how-we-source-jobs', 'routes/page.tsx', { id: 'sourcing' }),
  route('report-a-scam', 'routes/page.tsx', { id: 'scam' }),
  route('privacy', 'routes/page.tsx', { id: 'privacy' }),
  route('terms', 'routes/page.tsx', { id: 'terms' }),
  route('contact', 'routes/page.tsx', { id: 'contact' }),
  route('recommend', 'routes/recommend.ts'),
  route('robots.txt', 'routes/robots.ts'),
  route('ads.txt', 'routes/ads-txt.ts'),
  route('indexnow.txt', 'routes/indexnow.ts'),
  route('llms.txt', 'routes/llms.ts'),
  route('llms-full.txt', 'routes/llms-full.ts'),
  route('sitemap.xml', 'routes/sitemap-index.ts'),
  route('sitemaps/:name', 'routes/sitemap.ts'),
  // Hubs: /remote-jobs-africa, /remote-jobs-kenya, /remote-jobs-kenya/design (brief, section 10)
  route(':hub/:category?', 'routes/hub.tsx'),
] satisfies RouteConfig;
