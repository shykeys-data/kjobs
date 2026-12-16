import { useEffect, useState } from 'react';
import { Link, data } from 'react-router';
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

export async function action({ request, context }: Route.ActionArgs) {
  const form = Object.fromEntries(await request.formData());
  const parsed = alertCreateSchema.safeParse({ ...form, q: form.q || undefined, category: form.category || undefined });
  if (!parsed.success) return data({ ok: false, message: 'Check the email address and try again.' }, { status: 400 });
  if (limited(context.ip)) return data({ ok: false, message: 'Too many sign-ups from this connection. Try again in an hour.' }, { status: 429 });
  const r = await createAlert(context.db, context.mailer, context.config.PUBLIC_URL, parsed.data);
  if (r.status === 'limit') return { ok: false, message: 'This email already has the most alerts we allow. Remove one from an alert email first.' };
  return { ok: true, message: 'Check your inbox and tap the link to switch on your alert. We don’t send anything until you do.' };
}

export function loader({ context }: Route.LoaderArgs) {
  const origin = context.config.PUBLIC_URL;
  return {
    country: option(context.country),
    seo: {
      title: 'Job alerts and saved jobs | Korrect Jobs',
      description: 'Get new remote jobs open to your country by email, and keep a list of jobs you saved on this device.',
      canonical: `${origin}/alerts`,
      noindex: true,
    },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

function SavedList() {
  const [items, setItems] = useState<SavedJob[] | null>(null);
  useEffect(() => {
    const sync = () => setItems(readSaved());
    sync();
    return onSavedChange(sync);
  }, []);
  if (items === null) return <p className="small">Loading saved jobs…</p>;
  if (!items.length) return <p className="empty-note">No saved jobs yet. Tap the bookmark on any job to keep it here. Saved jobs stay on this device only.</p>;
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
          <button type="button" className="btn press" onClick={() => toggleSaved(j)} aria-label={`Remove ${j.title}`}>
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}

export default function Alerts({ loaderData: d }: Route.ComponentProps) {
  return (
    <main id="main" className="wrap page" style={{ maxWidth: 900 }}>
      <h1>Job alerts and saved jobs</h1>
      <section className="panel-tint" style={{ marginTop: 16 }}>
        <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 style={{ margin: 0 }}>Get new jobs for {d.country.name}</h2>
          <p>We email you once you confirm. Every email has a one-click unsubscribe link.</p>
        </div>
        <AlertForm scope={{ country: d.country.iso2 }} />
      </section>
      <h2>Saved jobs</h2>
      <SavedList />
    </main>
  );
}
