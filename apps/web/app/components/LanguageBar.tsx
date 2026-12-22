import { useLocation } from 'react-router';
import { stripLocale } from '@kjobs/shared';
import { UI } from '../lib/ui';

/**
 * Shown on English pages to visitors from French-speaking countries who haven't picked a language.
 * Always in French, because it speaks to French readers. Either button saves the choice for a year.
 */
export function LanguageBar() {
  const { pathname, search } = useLocation();
  const to = encodeURIComponent(stripLocale(pathname) + search);
  const ui = UI.fr;
  return (
    <aside className="lang-bar" lang="fr" aria-label="Langue">
      <div className="wrap">
        <span>{ui.barText}</span>
        <a className="btn btn-primary press" href={`/language?lang=fr&to=${to}`} rel="nofollow" hrefLang="fr">
          {ui.barYes}
        </a>
        <a className="link-btn" href={`/language?lang=en&to=${to}`} rel="nofollow">
          {ui.barNo}
        </a>
      </div>
    </aside>
  );
}
