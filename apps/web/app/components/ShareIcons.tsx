import { useUi } from '../lib/i18n';

const enc = encodeURIComponent;

/** Share buttons as icons. Each keeps a text label for screen readers and a tooltip. */
export function ShareIcons({ url, text }: { url: string; text: string }) {
  const ui = useUi();
  const items = [
    {
      name: 'WhatsApp',
      href: `https://wa.me/?text=${enc(`${text} ${url}`)}`,
      bg: '#25D366',
      icon: (
        <path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3zm4.4 12.4c-.2.5-1.1 1-1.6 1-.4.1-.9.1-1.5-.1a12 12 0 0 1-5.4-4.7c-.4-.6-.8-1.5-.8-2.3 0-.8.4-1.3.6-1.5.2-.2.4-.3.5-.3h.4c.1 0 .3 0 .4.3l.6 1.4c.1.1.1.3 0 .4l-.3.4-.3.3c-.1.1-.2.3-.1.5.6 1.1 1.6 2 2.7 2.5.2.1.3.1.5-.1l.7-.8c.1-.2.3-.2.5-.1l1.3.6c.2.1.4.2.4.3 0 .2 0 .6-.1 1z" fill="#fff" />
      ),
    },
    {
      name: 'Telegram',
      href: `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}`,
      bg: '#229ED9',
      icon: <path d="M20 4.5 3.6 10.8c-.9.4-.9 1.2 0 1.5l4.1 1.3 1.6 4.9c.2.6.9.8 1.4.3l2.3-2.1 4.4 3.3c.6.4 1.2.2 1.4-.6L21.5 6c.3-1.1-.4-1.8-1.5-1.5zM9.4 13.9l8-6.1-6.6 7-.3 2.9z" fill="#fff" />,
    },
    {
      name: 'LinkedIn',
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}`,
      bg: '#0A66C2',
      icon: (
        <>
          <rect x="5" y="9.5" width="3" height="9" fill="#fff" />
          <circle cx="6.5" cy="6.5" r="1.7" fill="#fff" />
          <path d="M10.5 9.5h2.9v1.3c.5-.9 1.6-1.5 3-1.5 2.5 0 3.1 1.6 3.1 3.8v5.4h-3v-4.8c0-1.1-.3-1.9-1.4-1.9s-1.6.8-1.6 1.9v4.8h-3z" fill="#fff" />
        </>
      ),
    },
    {
      name: 'X',
      href: `https://x.com/intent/post?url=${enc(url)}&text=${enc(text)}`,
      bg: '#0F1419',
      icon: <path d="M5 5h3.6l3.6 5 4.2-5h1.8l-5.2 6.1L19 19h-3.6l-3.9-5.4L7 19H5.2l5.5-6.4z" fill="#fff" />,
    },
    {
      name: ui.shareEmail,
      href: `mailto:?subject=${enc(text)}&body=${enc(url)}`,
      bg: '#475569',
      icon: (
        <>
          <rect x="4" y="6" width="16" height="12" rx="2" fill="none" stroke="#fff" strokeWidth="2" />
          <path d="m4.5 7 7.5 6 7.5-6" fill="none" stroke="#fff" strokeWidth="2" />
        </>
      ),
    },
  ];
  return (
    <div className="share-icons">
      {items.map((i) => (
        <a key={i.name} href={i.href} rel="noopener" target={i.href.startsWith('mailto:') ? undefined : '_blank'} title={ui.shareOn(i.name)} className="press" style={{ background: i.bg }}>
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
            {i.icon}
          </svg>
          <span className="sr-only">{ui.shareOn(i.name)}</span>
        </a>
      ))}
    </div>
  );
}
