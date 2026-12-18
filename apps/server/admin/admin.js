// Korrect Jobs admin (mockup: Admin board). Plain JavaScript on top of /api/admin.
// Served only at the private ADMIN_PATH; every action is checked and audit-logged by the API.
const $ = (sel, el = document) => el.querySelector(sel);
const app = $('#app');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ago = (iso) => {
  if (!iso) return 'never';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} hour${h === 1 ? '' : 's'} ago`;
  return `${Math.round(h / 24)} days ago`;
};
const every = (min) => (!min ? 'On demand' : min < 60 ? `Every ${min} min` : min % 1440 === 0 ? (min === 1440 ? 'Once a day' : `Every ${min / 1440} days`) : `Every ${min / 60} hours`);

async function api(path, opts = {}) {
  const r = await fetch(`/api${path}`, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers: opts.body ? { 'Content-Type': 'application/json' } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  });
  if (r.status === 204) return null;
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(data.detail || data.title || `Request failed (${r.status})`);
    err.status = r.status;
    throw err;
  }
  return data;
}

function flash(msg, bad = false) {
  const el = $('#flash');
  if (!el) return;
  el.textContent = msg;
  el.className = `flash ${bad ? 'bad' : ''}`;
  el.hidden = false;
}

// ---------- Setup from an emailed invite ----------
function renderSetup(token) {
  app.innerHTML = `
    <main class="narrow">
      <img src="/logo.png" alt="Korrect Jobs" height="24">
      <h1>Set up your admin account</h1>
      <p class="muted">Choose a password of at least 12 characters. Next you'll add Korrect Jobs to an authenticator app such as Google Authenticator, Microsoft Authenticator or 1Password.</p>
      <form id="setup" class="card stack">
        <label>New password<input type="password" name="password" autocomplete="new-password" minlength="12" required></label>
        <label>Type it again<input type="password" name="again" autocomplete="new-password" minlength="12" required></label>
        <p id="flash" class="flash" hidden role="alert"></p>
        <button class="btn primary" type="submit">Continue</button>
      </form>
    </main>`;
  $('#setup').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get('password') !== f.get('again')) return flash('The two passwords are different.', true);
    const btn = e.currentTarget.querySelector('button');
    btn.disabled = true;
    try {
      const r = await api('/staff/setup', { body: { token, password: f.get('password') } });
      history.replaceState(null, '', location.pathname);
      app.innerHTML = `
        <main class="narrow">
          <img src="/logo.png" alt="Korrect Jobs" height="24">
          <h1>Add Korrect Jobs to your authenticator</h1>
          <p class="muted">Scan this code with your authenticator app. It shows a new 6-digit code every 30 seconds; you'll type it each time you sign in.</p>
          <div class="card stack center">
            <div class="qr">${r.qrSvg}</div>
            <p class="muted">Can't scan? Enter this key by hand:</p>
            <code class="key">${esc(r.totpSecret.replace(/(.{4})/g, '$1 ').trim())}</code>
            <p class="muted">This is the only time the key is shown.</p>
            <button class="btn primary" id="done" type="button">I've added it. Sign in</button>
          </div>
        </main>`;
      $('#done').addEventListener('click', () => renderLogin(r.email));
    } catch (err) {
      btn.disabled = false;
      flash(err.message, true);
    }
  });
}

// ---------- Sign in ----------
function renderLogin(email = '') {
  app.innerHTML = `
    <main class="narrow">
      <img src="/logo.png" alt="Korrect Jobs" height="24">
      <h1>Admin sign-in</h1>
      <form id="login" class="card stack">
        <label>Email<input type="email" name="email" autocomplete="username" required value="${esc(email)}"></label>
        <label>Password<input type="password" name="password" autocomplete="current-password" minlength="12" required></label>
        <label>Authenticator code<input name="totp" inputmode="numeric" autocomplete="one-time-code" pattern="\\d{6}" maxlength="6" required placeholder="6 digits"></label>
        <p id="flash" class="flash" hidden role="alert"></p>
        <button class="btn primary" type="submit">Sign in</button>
      </form>
    </main>`;
  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const btn = e.currentTarget.querySelector('button');
    btn.disabled = true;
    try {
      const r = await api('/staff/login', { body: { email: f.get('email'), password: f.get('password'), totp: f.get('totp') } });
      if (r.status !== 'ok') throw new Error('Enter the 6-digit code from your authenticator app.');
      renderAdmin();
    } catch (err) {
      btn.disabled = false;
      flash(err.message, true);
    }
  });
}

// ---------- Dashboard ----------
const TABS = [
  ['queue', 'Moderation queue'],
  ['reports', 'Reports'],
  ['sources', 'Sources'],
  ['companies', 'Company feeds'],
];
let tab = 'queue';
let me = null;

async function renderAdmin() {
  me = me ?? (await api('/auth/me').catch(() => null))?.user ?? null;
  let stats;
  try {
    stats = await api('/admin/stats');
  } catch (err) {
    if (err.status === 401 || err.status === 403) return renderLogin(me?.email);
    throw err;
  }
  app.innerHTML = `
    <div class="layout">
      <nav class="side" aria-label="Admin">
        <div class="brand"><img src="/logo-white.png" alt="Korrect Jobs" height="16"><span>admin</span></div>
        ${TABS.map(([id, label]) => {
          const n = id === 'queue' ? stats.pending : id === 'reports' ? stats.reports : 0;
          return `<button type="button" data-tab="${id}" aria-current="${tab === id ? 'page' : 'false'}">${label}${n ? `<span class="count">${n}</span>` : ''}</button>`;
        }).join('')}
        <div class="who">${esc(me?.email ?? '')}<button type="button" id="logout" class="linkish">Sign out</button></div>
      </nav>
      <main class="main">
        <section class="tiles" aria-label="Today">
          ${[
            ['Live jobs', stats.live],
            ['Published in 24 hours', stats.new_today],
            ['Waiting for review', stats.pending],
            ['Open reports', stats.reports],
            ['Apply clicks', stats.clicks],
            ['Active alerts', stats.alerts],
          ]
            .map(([l, v]) => `<div class="tile"><div class="l">${l}</div><div class="v">${Number(v).toLocaleString('en-US')}</div></div>`)
            .join('')}
        </section>
        <p id="flash" class="flash" hidden role="status"></p>
        <div id="panel"><p class="muted">Loading…</p></div>
      </main>
    </div>`;
  app.querySelectorAll('[data-tab]').forEach((b) =>
    b.addEventListener('click', () => {
      tab = b.dataset.tab;
      renderAdmin();
    }),
  );
  $('#logout').addEventListener('click', async () => {
    await api('/auth/logout', { body: {} }).catch(() => {});
    me = null;
    renderLogin();
  });
  await ({ queue: renderQueue, reports: renderReports, sources: renderSources, companies: renderCompanies })[tab]();
}

const REJECT_REASONS = ['Asks applicants for money', 'Fake or unverifiable company', 'Not open to Africa', 'Duplicate', 'Job has closed', 'Not a real job post'];

async function renderQueue() {
  const { items } = await api('/admin/queue');
  const panel = $('#panel');
  if (!items.length) {
    panel.innerHTML = `<h2>Moderation queue</h2><div class="card muted">Queue is clear. New jobs land here after the next import run.</div>`;
    return;
  }
  panel.innerHTML = `<h2>${items.length} job${items.length === 1 ? '' : 's'} waiting <span class="muted small">highest scam score first</span></h2>
    ${items
      .map((q) => {
        const tone = q.scam_score >= 70 ? 'high' : q.scam_score >= 40 ? 'mid' : 'low';
        const unclear = q.eligibility === 'UNCLEAR';
        return `<article class="card row" data-id="${q.id}">
          <div class="score ${tone}"><b>${q.scam_score}</b><span>risk</span></div>
          <div class="grow">
            <div class="title">${esc(q.title)} · <span class="muted">${esc(q.company)}${q.verified_at ? ' (verified)' : ''}</span></div>
            <div class="muted small">Source: ${esc(q.source)} · ${ago(q.created_at)}${q.location_text ? ` · ${esc(q.location_text)}` : ''}${q.openReports ? ` · <b>${q.openReports} report${q.openReports === 1 ? '' : 's'}</b>` : ''}</div>
            <div class="chips">${q.reasons.map((r) => `<span class="chip">${esc(r)}</span>`).join('')}</div>
            ${q.source_url || q.apply_url ? `<a class="small" href="${esc(q.source_url || q.apply_url)}" target="_blank" rel="noopener noreferrer">Open the original posting</a>` : ''}
            ${
              unclear
                ? `<div class="elig"><label>Who can apply<select name="elig">
                    <option value="">Choose before approving</option><option value="AFRICA">Africa-wide</option><option value="EMEA">Africa/EMEA</option><option value="WORLDWIDE">Worldwide</option><option value="COUNTRIES">Named countries</option></select></label>
                    <label>Countries (for named countries)<input name="countries" placeholder="NG, KE, GH"></label></div>`
                : ''
            }
          </div>
          <div class="actions">
            <button class="btn primary" data-act="approve" type="button">Approve</button>
            <select name="reason" aria-label="Reason to reject">${REJECT_REASONS.map((r) => `<option>${r}</option>`).join('')}</select>
            <button class="btn danger" data-act="reject" type="button">Reject</button>
          </div>
        </article>`;
      })
      .join('')}`;
  panel.querySelectorAll('article[data-id]').forEach((card) => {
    const id = card.dataset.id;
    card.querySelector('[data-act="approve"]').addEventListener('click', async () => {
      const elig = card.querySelector('[name="elig"]');
      const body = {};
      if (elig) {
        if (!elig.value) return flash('Choose who can apply before approving this job.', true);
        body.eligibility = elig.value;
        if (elig.value === 'COUNTRIES') {
          body.countries = card
            .querySelector('[name="countries"]')
            .value.split(/[,\s]+/)
            .map((c) => c.trim().toUpperCase())
            .filter(Boolean);
          if (!body.countries.length) return flash('Add at least one country code, such as NG.', true);
        }
      }
      try {
        await api(`/admin/jobs/${id}/approve`, { body });
        flash('Approved. The job is live.');
        renderAdmin();
      } catch (err) {
        flash(err.message, true);
      }
    });
    card.querySelector('[data-act="reject"]').addEventListener('click', async () => {
      try {
        await api(`/admin/jobs/${id}/reject`, { body: { reason: card.querySelector('[name="reason"]').value } });
        flash('Rejected.');
        renderAdmin();
      } catch (err) {
        flash(err.message, true);
      }
    });
  });
}

const REPORT_LABEL = { fee_requested: 'Asked for money', scam: 'Fake company or job', closed: 'Job has closed', wrong_country: 'Wrong "who can apply"', duplicate: 'Posted twice', other: 'Something else' };

async function renderReports() {
  const { items } = await api('/admin/reports');
  const panel = $('#panel');
  if (!items.length) {
    panel.innerHTML = `<h2>Reports</h2><div class="card muted">No open reports.</div>`;
    return;
  }
  panel.innerHTML = `<h2>${items.length} open report${items.length === 1 ? '' : 's'}</h2>
    ${items
      .map(
        (r) => `<article class="card row" data-id="${r.id}" data-job="${r.job_id}">
        <div class="grow">
          <div class="title">${esc(REPORT_LABEL[r.reason] ?? r.reason)} · <span class="muted">${esc(r.title)}</span></div>
          <div class="muted small">${ago(r.created_at)} · job is ${esc(r.job_status)}</div>
          ${r.detail ? `<p class="detail">${esc(r.detail)}</p>` : ''}
        </div>
        <div class="actions">
          <button class="btn danger" data-act="reject" type="button">Take the job down</button>
          <button class="btn" data-act="dismiss" type="button">Dismiss</button>
        </div>
      </article>`,
      )
      .join('')}`;
  panel.querySelectorAll('article[data-id]').forEach((card) => {
    card.querySelector('[data-act="reject"]').addEventListener('click', async () => {
      try {
        await api(`/admin/jobs/${card.dataset.job}/reject`, { body: { reason: 'Taken down after a user report' } });
        flash('Job taken down.');
        renderAdmin();
      } catch (err) {
        flash(err.message, true);
      }
    });
    card.querySelector('[data-act="dismiss"]').addEventListener('click', async () => {
      await api(`/admin/reports/${card.dataset.id}/dismiss`, { body: {} }).catch((err) => flash(err.message, true));
      renderAdmin();
    });
  });
}

async function renderSources() {
  const { items } = await api('/admin/sources');
  const panel = $('#panel');
  panel.innerHTML = `<h2>Sources</h2>
    <div class="card table-wrap"><table>
      <thead><tr><th>Source</th><th>Schedule</th><th>Last run</th><th>Live jobs</th><th>On</th><th><span class="sr-only">Action</span></th></tr></thead>
      <tbody>${items
        .map((s) => {
          const run = s.lastRun;
          const ok = run && run.status === 'ok';
          return `<tr data-id="${s.id}">
            <td><b>${esc(s.name)}</b><div class="muted small">Tier ${esc(s.tier)} · ${esc(s.type)}</div></td>
            <td>${every(s.schedule_minutes)}</td>
            <td>${run ? `${ago(run.started_at)}, ${run.fetched} fetched, ${run.created} new <span class="pill ${ok ? 'ok' : 'warn'}">${esc(run.status)}</span>${run.error ? `<div class="muted small">${esc(run.error).slice(0, 160)}</div>` : ''}` : '<span class="muted">No runs yet</span>'}</td>
            <td>${s.liveJobs.toLocaleString('en-US')}</td>
            <td><input type="checkbox" data-act="toggle" aria-label="${esc(s.name)} on" ${s.enabled ? 'checked' : ''}></td>
            <td><button class="btn small-btn" data-act="run" type="button" ${s.type === 'ats' ? 'title="Runs every company feed on this platform"' : ''}>Run now</button></td>
          </tr>`;
        })
        .join('')}</tbody></table></div>`;
  panel.querySelectorAll('tr[data-id]').forEach((tr) => {
    tr.querySelector('[data-act="toggle"]').addEventListener('change', async (e) => {
      await api(`/admin/sources/${tr.dataset.id}`, { body: { enabled: e.currentTarget.checked } }).catch((err) => flash(err.message, true));
      flash(e.currentTarget.checked ? 'Source switched on.' : 'Source switched off.');
    });
    tr.querySelector('[data-act="run"]').addEventListener('click', async () => {
      await api(`/admin/sources/${tr.dataset.id}/run`, { body: {} }).catch((err) => flash(err.message, true));
      flash('Queued. The worker picks it up within 5 minutes.');
    });
  });
}

async function renderCompanies() {
  const { items } = await api('/admin/companies');
  const panel = $('#panel');
  panel.innerHTML = `<h2>Company careers feeds</h2>
    <p class="muted">Switch a feed on once its board lists jobs open to Africa (brief, starting company list). New feeds start switched off.</p>
    <div class="card table-wrap"><table>
      <thead><tr><th>Company</th><th>Feed</th><th>Live jobs</th><th>On</th><th><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${items
        .map(
          (c) => `<tr data-id="${c.id}">
          <td><b>${esc(c.name)}</b>${c.verified ? ' <span class="pill ok">verified</span>' : ''}<div class="muted small">${esc(c.website ?? '')}</div></td>
          <td>${esc(c.ats_type)} · <code>${esc(c.ats_token)}</code></td>
          <td>${c.live.toLocaleString('en-US')}</td>
          <td><input type="checkbox" data-act="toggle" aria-label="${esc(c.name)} feed on" ${c.ats_enabled ? 'checked' : ''}></td>
          <td class="nowrap"><button class="btn small-btn" data-act="run" type="button">Run now</button>${c.verified ? '' : ' <button class="btn small-btn" data-act="verify" type="button">Verify</button>'}</td>
        </tr>`,
        )
        .join('')}</tbody></table></div>
    <h2>Add a company feed</h2>
    <form id="add" class="card grid">
      <label>Company name<input name="name" required minlength="2" maxlength="120"></label>
      <label>Website<input name="website" type="url" placeholder="https://example.com"></label>
      <label>Platform<select name="atsType"><option value="greenhouse">Greenhouse</option><option value="lever">Lever</option><option value="ashby">Ashby</option><option value="workable">Workable</option></select></label>
      <label>Board name<input name="atsToken" required pattern="[A-Za-z0-9._\\-]+" placeholder="as in the careers page address"></label>
      <button class="btn primary" type="submit">Add feed</button>
    </form>`;
  panel.querySelectorAll('tr[data-id]').forEach((tr) => {
    const id = tr.dataset.id;
    tr.querySelector('[data-act="toggle"]').addEventListener('change', async (e) => {
      await api(`/admin/companies/${id}/feed`, { body: { enabled: e.currentTarget.checked } }).catch((err) => flash(err.message, true));
      flash(e.currentTarget.checked ? 'Feed switched on. Its jobs arrive on the next run.' : 'Feed switched off.');
    });
    tr.querySelector('[data-act="run"]').addEventListener('click', async () => {
      await api(`/admin/companies/${id}/run`, { body: {} }).then(() => flash('Queued. The worker picks it up within 5 minutes.')).catch((err) => flash(err.message, true));
    });
    tr.querySelector('[data-act="verify"]')?.addEventListener('click', async () => {
      await api(`/admin/companies/${id}/verify`, { body: {} }).catch((err) => flash(err.message, true));
      renderAdmin();
    });
  });
  $('#add').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await api('/admin/companies', { body: f });
      flash(`${f.name} added. Switch it on after checking its board.`);
      renderAdmin();
    } catch (err) {
      flash(err.message, true);
    }
  });
}

// ---------- Start ----------
const setup = /(?:^|[#&])setup=([A-Za-z0-9_-]{43})/.exec(location.hash);
if (setup) renderSetup(setup[1]);
else renderAdmin().catch(() => renderLogin());
