import { redirect } from 'react-router';
import type { Route } from './+types/country';
import { countryByIso, isAfrican } from '@kjobs/shared';

/** Header "Jobs for" picker. Saves the choice for a year; it beats the IP country (brief). */
export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const iso = String(form.get('country') ?? '').toUpperCase();
  const to = String(form.get('to') ?? '/');
  const back = to.startsWith('/') && !to.startsWith('//') ? to : '/';
  if (!countryByIso(iso) || !isAfrican(iso)) return redirect(back);
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return redirect(back, { headers: { 'Set-Cookie': `kj_c=${iso}; Path=/; Max-Age=31536000; SameSite=Lax${secure}` } });
}

export function loader() {
  return redirect('/');
}
