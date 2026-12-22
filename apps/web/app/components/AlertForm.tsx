import { useFetcher } from 'react-router';
import { useLocale, useUi } from '../lib/i18n';
import { withLocale } from '@kjobs/shared';

export interface AlertScope {
  country: string;
  q?: string;
  category?: string;
  workplace?: 'remote' | 'onsite' | 'any';
}

interface Result {
  ok: boolean;
  message: string;
}

/** Email alert signup. Works without JavaScript; with it, the page doesn't reload. */
export function AlertForm({ scope, compact = false }: { scope: AlertScope; compact?: boolean }) {
  const fetcher = useFetcher<Result>();
  const ui = useUi();
  const locale = useLocale();
  const busy = fetcher.state !== 'idle';
  const result = fetcher.data;
  if (result?.ok) {
    return (
      <div role="status" aria-live="polite" className="notice status" style={{ flex: '1 1 440px' }}>
        {result.message}
      </div>
    );
  }
  return (
    <fetcher.Form method="post" action={withLocale('/alerts', locale)} className="alert-form" >
      <input type="hidden" name="country" value={scope.country} />
      {scope.q && <input type="hidden" name="q" value={scope.q} />}
      {scope.category && <input type="hidden" name="category" value={scope.category} />}
      <input type="hidden" name="workplace" value={scope.workplace ?? 'remote'} />
      <label className="field" style={{ flex: '2 1 220px' }}>
        <span className={compact ? 'sr-only' : undefined}>{ui.email}</span>
        <input type="email" name="email" required autoComplete="email" inputMode="email" spellCheck={false} enterKeyHint="done" placeholder="you@example.com" />
      </label>
      {compact ? (
        <input type="hidden" name="frequency" value="daily" />
      ) : (
        <label className="field" style={{ flex: '1 1 120px' }}>
          {ui.howOften}
          <select name="frequency" defaultValue="daily">
            <option value="daily">{ui.daily}</option>
            <option value="instant">{ui.instant}</option>
            <option value="weekly">{ui.weekly}</option>
          </select>
        </label>
      )}
      <button type="submit" className="btn btn-primary press cta" style={{ alignSelf: 'flex-end', minHeight: 48 }} disabled={busy}>
        {busy ? ui.sending : compact ? ui.createAlert : ui.createMyAlert}
      </button>
      {result && !result.ok && (
        <p role="alert" className="notice-err" style={{ flexBasis: '100%', margin: 0 }}>
          {result.message}
        </p>
      )}
    </fetcher.Form>
  );
}
