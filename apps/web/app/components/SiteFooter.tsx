import type { CountryOption } from '../lib/types';
import { Link, useUi } from '../lib/i18n';

export function SiteFooter({ hubs }: { hubs: CountryOption[] }) {
  const ui = useUi();
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <img src="/logo-white.png" alt="Korrect Jobs" width={208} height={22} />
          <div>{ui.footerFamily}</div>
        </div>
        <nav aria-label={ui.footerAria}>
          <Link to="/about">{ui.footerAbout}</Link>
          <Link to="/how-we-source-jobs">{ui.footerSourcing}</Link>
          <Link to="/remote-jobs-africa-report">{ui.footerReport}</Link>
          <Link to="/report-a-scam">{ui.footerScam}</Link>
          <Link to="/privacy">{ui.footerPrivacy}</Link>
          <Link to="/terms">{ui.footerTerms}</Link>
          <Link to="/contact">{ui.footerContact}</Link>
        </nav>
        <nav aria-label={ui.footerHubsAria} className="hubs">
          <Link to="/remote-jobs-africa">{ui.footerAfrica}</Link>
          {hubs.map((h) => (
            <Link key={h.iso2} to={`/remote-jobs-${h.slug}`}>
              {h.name}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
