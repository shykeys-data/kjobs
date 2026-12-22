import { useEffect, useState } from 'react';
import { data } from 'react-router';
import type { Locale } from '@kjobs/shared';
import { Link, alternates, requestLocale, useLocale } from '../lib/i18n';
import { UI } from '../lib/ui';
import type { Route } from './+types/alerts';
import { createAlert } from '@kjobs/core';
import { alertCreateSchema } from '@kjobs/shared';
import { AlertForm } from '../components/AlertForm';
import { option } from '../lib/queries.server';
import { onSavedChange, readSaved, toggleSaved, type SavedJob } from '../lib/saved';
import { seoMeta } from '../lib/seo';

const hits = new Map<string, { n: number; until: number }>();

/** At most 5 sign-ups per address per hour; the API applies its own limits too. */
function limited(ip: string): boolean {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || h.until < now) {
    hits.set(ip, { n: 1, until: now + 3_600_000 });
    return false;
  }
  h.n += 1;
  return h.n > 5;
}

const COPY = {
  en: {
    title: 'Job alerts and saved jobs | Korrect Jobs',
    desc: 'Get new remote jobs open to your country by email, and keep a list of jobs you saved on this device.',
    loading: 'Loading saved jobs…',
    none: 'No saved jobs yet. Tap the bookmark on any job to keep it here. Saved jobs stay on this device only.',
    remove: 'Remove',
    removeAria: (title: string) => `Remove ${title}`,
    h1: 'Job alerts and saved jobs',
    alertH: (name: string) => `Get new jobs for ${name}`,
    alertP: 'We email you once you confirm. Every email has a one-click unsubscribe link.',
    savedH: 'Saved jobs',
  },
  fr: {
    title: 'Alertes emploi et offres enregistrées | Korrect Jobs',
    desc: 'Recevez par e-mail les nouveaux emplois à distance ouverts à votre pays, et gardez la liste des offres enregistrées sur cet appareil.',
    loading: 'Chargement des offres enregistrées…',
    none: 'Aucune offre enregistrée pour le moment. Touchez le signet d’une offre pour la garder ici. Les offres enregistrées restent sur cet appareil.',
    remove: 'Retirer',
    removeAria: (title: string) => `Retirer ${title}`,
    h1: 'Alertes emploi et offres enregistrées',
    alertH: (inCountry: string) => `Recevez les nouvelles offres ${inCountry}`,
    alertP: 'Nous vous écrivons une fois votre adresse confirmée. Chaque e-mail contient un lien de désinscription en un clic.',
    savedH: 'Offres enregistrées',
  },
} satisfies Record<Locale, unknown>;

export async function action({ request, context }: Route.ActionArgs) {
  const ui = UI[requestLocale(request)];
  const form = Object.fromEntries(await request.formData());
  const parsed = alertCreateSchema.safeParse({ ...form, q: form.q || undefined, category: form.category || undefined });
  if (!parsed.success) return data({ ok: false, message: ui.alertBadEmail }, { status: 400 });
  if (limited(context.ip)) return data({ ok: false, message: ui.alertTooMany }, { status: 429 });
  const r = await createAlert(context.db, context.mailer, context.config.PUBLIC_URL, { ...parsed.data, locale: requestLocale(request) });
  if (r.status === 'limit') return { ok: false, message: ui.alertLimit };
  return { ok: true, message: ui.alertOk };
}

export function loader({ request, context }: Route.LoaderArgs) {
  const locale = requestLocale(request);
  const t = COPY[locale];
  return {
    country: option(context.country, locale),
    seo: { title: t.title, description: t.desc, canonical: alternates(context.config.PUBLIC_URL, '/alerts')[locale], locale, noindex: true },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

function SavedList() {
  const t = COPY[useLocale()];
  const [items, setItems] = useState<SavedJob[] | null>(null);
  useEffect(() => {
    const sync = () => setItems(readSaved());
    sync();
    return onSavedChange(sync);
  }, []);
  if (items === null) return <p className="small">{t.loading}</p>;
  if (!items.length) return <p className="empty-note">{t.none}</p>;
  return (
    <div className="similar">
      {items.map((j) => (
        <div key={j.id} style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
          <Link to={j.path} style={{ flex: 1 }}>
            <span>
              <span style={{ fontWeight: 600 }}>{j.title}</span>
              <span style={{ color: '#475569' }}> · {j.company}</span>
            </span>
          </Link>
          <button type="button" className="btn press" onClick={() => toggleSaved(j)} aria-label={t.removeAria(j.title)}>
            {t.remove}
          </button>
        </div>
      ))}
    </div>
  );
}

export default function Alerts({ loaderData: d }: Route.ComponentProps) {
  const locale = useLocale();
  const t = COPY[locale];
  return (
    <main id="main" className="wrap page" style={{ maxWidth: 900 }}>
      <h1>{t.h1}</h1>
      <section className="panel-tint" style={{ marginTop: 16 }}>
        <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 style={{ margin: 0 }}>{t.alertH(locale === 'fr' ? d.country.in : d.country.name)}</h2>
          <p>{t.alertP}</p>
        </div>
        <AlertForm scope={{ country: d.country.iso2 }} />
      </section>
      <h2>{t.savedH}</h2>
      <SavedList />
    </main>
  );
}
