import { AFRICAN_COUNTRIES } from '@kjobs/shared';
import { escapeHtml } from '@kjobs/core';

/**
 * Launch page shown until the website build is deployed. Takes job-alert
 * signups through the real API, so early visitors get the first matches.
 */
export function holdingPage(visitorIso2: string): string {
  const options = [...AFRICAN_COUNTRIES]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => `<option value="${c.iso2}"${c.iso2 === visitorIso2 ? ' selected' : ''}>${escapeHtml(c.name)}</option>`)
    .join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Korrect Jobs: remote jobs open to applicants in Africa</title>
<meta name="description" content="Remote and local jobs that say who can apply. Every listing links to the employer or board it came from.">
<link rel="canonical" href="https://korrectjobs.com/">
<meta property="og:title" content="Korrect Jobs">
<meta property="og:description" content="Remote jobs open to applicants in Africa, with the source on every listing.">
<style>
:root{--navy:#042B52;--blue:#0899F2;--ink:#0F172A;--muted:#475569;--line:#E2E8F0}
*{box-sizing:border-box}
body{margin:0;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:#F8FAFC}
header{background:var(--navy);color:#fff;padding:20px 24px}
.wrap{max-width:640px;margin:0 auto}
.logo{display:block;height:32px;width:auto;max-width:100%}
main{padding:48px 24px 64px}
h1{font-size:clamp(28px,5vw,40px);line-height:1.15;letter-spacing:-.02em;margin:0 0 16px;color:var(--navy)}
p.lead{font-size:18px;color:var(--muted);margin:0 0 32px}
form{background:#fff;border:1px solid var(--line);border-radius:14px;padding:24px;display:grid;gap:16px}
label{display:grid;gap:6px;font-weight:600;font-size:14px}
input,select{font:inherit;padding:12px 14px;border:1px solid #CBD5E1;border-radius:10px;min-height:48px;background:#fff}
input:focus-visible,select:focus-visible,button:focus-visible{outline:3px solid var(--blue);outline-offset:2px}
button{font:inherit;font-weight:700;color:#fff;background:var(--blue);border:0;border-radius:10px;min-height:48px;cursor:pointer;transition:transform 160ms cubic-bezier(.23,1,.32,1)}
button:active{transform:scale(.97)}button[disabled]{opacity:.6;cursor:wait}
.msg{margin:0;font-size:15px}.msg.ok{color:#166534}.msg.err{color:#991B1B}
ul{padding-left:20px;color:var(--muted)}li{margin:6px 0}
footer{color:var(--muted);font-size:14px;padding:0 24px 40px}
</style>
</head>
<body>
<header><div class="wrap"><a href="/" aria-label="Korrect Jobs home"><img class="logo" src="/korrect-jobs-logo-white.png" alt="Korrect Jobs" width="302" height="32"></a></div></header>
<main><div class="wrap">
<h1>Remote jobs you can apply for from Africa</h1>
<p class="lead">Each listing says which countries can apply and links to the employer or board it came from. We're adding jobs now. Leave your email and we'll send you the first matches.</p>
<form id="alert" novalidate>
<label>Email<input type="email" name="email" autocomplete="email" required></label>
<label>Where you live<select name="country" required>${options}</select></label>
<label>Job title or skill (optional)<input type="text" name="q" maxlength="100" placeholder="e.g. customer support, React, accountant"></label>
<button type="submit">Email me matching jobs</button>
<p class="msg" id="msg" role="status" aria-live="polite"></p>
</form>
<ul>
<li>One email a day at most. Unsubscribe in one click.</li>
<li>We skip jobs that ask you to pay, or to move the conversation to WhatsApp or Telegram.</li>
</ul>
</div></main>
<footer><div class="wrap">Hiring? Email <a href="mailto:hello@korrectjobs.com">hello@korrectjobs.com</a> to list a job.</div></footer>
<script src="/holding.js" defer></script>
</body>
</html>`;
}

export const HOLDING_JS = `(() => {
  const form = document.getElementById('alert');
  const msg = document.getElementById('msg');
  const btn = form.querySelector('button');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    msg.className = 'msg'; msg.textContent = '';
    if (!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(d.email || '')) { msg.className = 'msg err'; msg.textContent = 'Enter a valid email address.'; return; }
    btn.disabled = true;
    try {
      const r = await fetch('/api/alerts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...d, workplace: 'remote', frequency: 'daily' }) });
      if (r.ok) { msg.className = 'msg ok'; msg.textContent = 'Check your inbox and click the link to confirm.'; form.reset(); }
      else { const p = await r.json().catch(() => ({})); msg.className = 'msg err'; msg.textContent = p.detail || 'That didn\\'t work. Try again in a minute.'; }
    } catch { msg.className = 'msg err'; msg.textContent = 'No connection. Try again.'; }
    btn.disabled = false;
  });
})();`;

/** A plain branded page for the alert links in emails, until the full website ships. */
export function messagePage(title: string, bodyHtml: string, status: 'ok' | 'error' = 'ok', lang: 'en' | 'fr' = 'en'): string {
  const color = status === 'ok' ? '#166534' : '#991B1B';
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)} | Korrect Jobs</title>
<style>
body{margin:0;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#0F172A;background:#F8FAFC}
header{background:#042B52;padding:20px 24px}.wrap{max-width:560px;margin:0 auto}
.logo{display:block;height:32px;width:auto}
main{padding:48px 24px}
.card{background:#fff;border:1px solid #E2E8F0;border-radius:14px;padding:28px}
h1{font-size:26px;line-height:1.2;margin:0 0 12px;color:${color}}
p{margin:0 0 16px;color:#475569}
a.btn,button{display:inline-block;font:inherit;font-weight:700;color:#fff;background:#0899F2;border:0;border-radius:10px;padding:12px 20px;min-height:48px;text-decoration:none;cursor:pointer}
button:focus-visible,a:focus-visible{outline:3px solid #0899F2;outline-offset:2px}
</style>
</head>
<body>
<header><div class="wrap"><a href="/" aria-label="Korrect Jobs home"><img class="logo" src="/korrect-jobs-logo-white.png" alt="Korrect Jobs" width="302" height="32"></a></div></header>
<main><div class="wrap"><div class="card"><h1>${escapeHtml(title)}</h1>${bodyHtml}</div></div></main>
</body>
</html>`;
}
