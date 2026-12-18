import { Link } from 'react-router';
import type { CountryOption } from '../lib/types';

export function SiteFooter({ hubs }: { hubs: CountryOption[] }) {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <img src="/logo-white.png" alt="Korrect Jobs" width={208} height={22} />
          <div translate="no">korrectjobs.com · part of the Korrect family</div>
        </div>
        <nav aria-label="Footer">
          <Link to="/about">About</Link>
          <Link to="/how-we-source-jobs">How we source jobs</Link>
          <Link to="/remote-jobs-africa-report">Live jobs report</Link>
          <Link to="/report-a-scam">Report a scam</Link>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/contact">Contact</Link>
        </nav>
        <nav aria-label="Remote jobs by country" className="hubs">
          <Link to="/remote-jobs-africa">Remote jobs in Africa</Link>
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
