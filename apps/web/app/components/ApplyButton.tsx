import { useUi } from '../lib/i18n';

/** Apply goes to the employer's or board's page in a new tab, so Korrect Jobs stays open behind it. */
export function ApplyButton({ href, company, via, email }: { href: string; company: string; via: string | null; email: boolean }) {
  const ui = useUi();
  return (
    <a href={href} rel="nofollow noopener" target="_blank" className="apply-btn press cta">
      <span className="apply-main">
        {email ? ui.emailToApply(company) : ui.applyTo(company)}
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M14 4h6v6M20 4l-9 9M10 6H5v13h13v-5" />
        </svg>
      </span>
      {via && <span className="apply-via">{via}</span>}
      <span className="sr-only">{ui.newTab}</span>
    </a>
  );
}
