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
    cache: 'no-store',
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
// Each tab names the permission it needs to appear; buttons inside check their own permission.
const TABS = [
  ['overview', 'Dashboard', 'view'],
  ['queue', 'Moderation queue', 'view'],
  ['reports', 'Reports', 'view'],
  ['jobs', 'All jobs', 'view'],
  ['sources', 'Sources', 'view'],
  ['runs', 'Import log', 'view'],
  ['companies', 'Company feeds', 'view'],
  ['alerts', 'Job alerts', 'view'],
  ['team', 'Team and roles', 'view'],
  ['audit', 'Audit log', 'audit'],
];
let tab = sessionStorage.getItem('kj_admin_tab') || 'overview';
let me = null;
const can = (perm) => Boolean(me?.permissions?.includes(perm));

async function renderAdmin() {
  let stats;
  try {
    me = await api('/admin/me');
    stats = await api('/admin/stats');
  } catch (err) {
    if (err.status === 401 || err.status === 403) return renderLogin(me?.email);
    throw err;
  }
  const tabs = TABS.filter(([, , perm]) => can(perm));
  if (!tabs.some(([id]) => id === tab)) tab = 'overview';
  app.innerHTML = `
    <div class="layout">
      <nav class="side" aria-label="Admin">
        <div class="brand"><img src="/logo-white.png" alt="Korrect Jobs" height="16"><span>admin</span></div>
        ${tabs
          .map(([id, label]) => {
            const n = id === 'queue' ? stats.pending : id === 'reports' ? stats.reports : 0;
            return `<button type="button" data-tab="${id}" aria-current="${tab === id ? 'page' : 'false'}">${label}${n ? `<span class="count">${n}</span>` : ''}</button>`;
          })
          .join('')}
        <div class="who">${esc(me.email)}<span class="role-tag">${esc(me.roles[me.role]?.label ?? me.role)}</span><button type="button" id="logout" class="linkish">Sign out</button></div>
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
      sessionStorage.setItem('kj_admin_tab', tab);
      renderAdmin();
    }),
  );
  $('#logout').addEventListener('click', async () => {
    await api('/auth/logout', { body: {} }).catch(() => {});
    me = null;
    renderLogin();
  });
  const views = { overview: renderOverview, queue: renderQueue, reports: renderReports, jobs: renderJobs, sources: renderSources, runs: renderRuns, companies: renderCompanies, alerts: renderAlerts, team: renderTeam, audit: renderAudit };
  try {
    await views[tab]();
  } catch (err) {
    $('#panel').innerHTML = `<div class="card flash bad">${esc(err.message)}</div>`;
  }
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
          <div class="score ${tone}"><b>${q.scam_score}</b><span>risk</span>${q.ml_scam_prob != null ? `<small class="ml" title="Fraud model, shadow mode: advice only">model ${Math.round(Number(q.ml_scam_prob) * 100)}%</small>` : ''}</div>
          <div class="grow">
            <div class="title">${esc(q.title)} · <span class="muted">${esc(q.company)}${q.verified_at ? ' (verified)' : ''}</span></div>
            <div class="muted small">Source: ${esc(q.source)} · ${ago(q.created_at)}${q.location_text ? ` · ${esc(q.location_text)}` : ''}${q.openReports ? ` · <b>${q.openReports} report${q.openReports === 1 ? '' : 's'}</b>` : ''}</div>
            <div class="chips">${q.reasons.map((r) => `<span class="chip">${esc(r)}</span>`).join('')}</div>
            ${q.vet_note ? `<p class="small muted">Auto-check ${ago(q.vetted_at)}: ${esc(q.vet_note)}</p>` : ''}
            ${q.source_url || q.apply_url ? `<a class="small" href="${esc(q.source_url || q.apply_url)}" target="_blank" rel="noopener noreferrer">Open the original posting</a>` : ''}
            ${
              unclear
                ? `<div class="elig"><label>Who can apply<select name="elig">
                    <option value="">Choose before approving</option><option value="AFRICA">Africa-wide</option><option value="EMEA">Africa/EMEA</option><option value="WORLDWIDE">Worldwide</option><option value="COUNTRIES">Named countries</option></select></label>
                    <label>Countries (for named countries)<input name="countries" placeholder="NG, KE, GH"></label></div>`
                : ''
            }
          </div>
          ${
            can('moderate')
              ? `<div class="actions">
            <button class="btn primary" data-act="approve" type="button">Approve</button>
            <select name="reason" aria-label="Reason to reject">${REJECT_REASONS.map((r) => `<option>${r}</option>`).join('')}</select>
            <button class="btn danger" data-act="reject" type="button">Reject</button>
          </div>`
              : ''
          }
        </article>`;
      })
      .join('')}`;
  if (!can('moderate')) return;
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
        card.remove();
        flash('Approved. The job is live.');
        renderAdmin();
      } catch (err) {
        flash(err.message, true);
      }
    });
    card.querySelector('[data-act="reject"]').addEventListener('click', async () => {
      try {
        card.remove();
        await api(`/admin/jobs/${id}/reject`, { body: { reason: card.querySelector('[name="reason"]').value } });
        flash('Rejected and removed from the site.');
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
        ${
          can('moderate')
            ? `<div class="actions">
          <button class="btn danger" data-act="reject" type="button">Take the job down</button>
          <button class="btn" data-act="dismiss" type="button">Dismiss</button>
        </div>`
            : ''
        }
      </article>`,
      )
      .join('')}`;
  if (!can('moderate')) return;
  panel.querySelectorAll('article[data-id]').forEach((card) => {
    card.querySelector('[data-act="reject"]').addEventListener('click', async () => {
      try {
        card.remove();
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
            <td><input type="checkbox" data-act="toggle" aria-label="${esc(s.name)} on" ${s.enabled ? 'checked' : ''} ${can('sources') ? '' : 'disabled'}></td>
            <td>${can('sources') ? `<button class="btn small-btn" data-act="run" type="button" ${s.type === 'ats' ? 'title="Runs every company feed on this platform"' : ''}>Run now</button>` : ''}</td>
          </tr>`;
        })
        .join('')}</tbody></table></div>`;
  if (!can('sources')) return;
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
          <td><input type="checkbox" data-act="toggle" aria-label="${esc(c.name)} feed on" ${c.ats_enabled ? 'checked' : ''} ${can('companies') ? '' : 'disabled'}></td>
          <td class="nowrap">${can('companies') ? `<button class="btn small-btn" data-act="run" type="button">Run now</button>${c.verified ? '' : ' <button class="btn small-btn" data-act="verify" type="button">Verify</button>'}` : ''}</td>
        </tr>`,
        )
        .join('')}</tbody></table></div>
    ${can('companies') ? `<h2>Add a company feed</h2>
    <form id="add" class="card grid">
      <label>Company name<input name="name" required minlength="2" maxlength="120"></label>
      <label>Website<input name="website" type="url" placeholder="https://example.com"></label>
      <label>Platform<select name="atsType"><option value="greenhouse">Greenhouse</option><option value="lever">Lever</option><option value="ashby">Ashby</option><option value="workable">Workable</option><option value="teamtailor">Teamtailor</option><option value="recruitee">Recruitee</option></select></label>
      <label>Board name<input name="atsToken" required pattern="[A-Za-z0-9._\\-]+" placeholder="as in the careers page address"></label>
      <button class="btn primary" type="submit">Add feed</button>
    </form>` : ''}`;
  if (!can('companies')) return;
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

// ---------- Overview ----------
function vetCard(v) {
  if (!v) return '';
  return `<section class="card">
    <h2 class="h3">Automatic queue check</h2>
    <p>Every 5 minutes the worker takes a second look at waiting jobs: it publishes those that pass every rule, closes dead or expired ones, and notes why the rest still need a person. Last 7 days: <b>${v.publishedWeek}</b> published, <b>${v.closedWeek}</b> closed.</p>
    <label class="inline"><input type="checkbox" id="autovet" ${v.on ? 'checked' : ''} ${can('moderate') ? '' : 'disabled'}> Publish jobs that pass every check</label>
  </section>`;
}

function aiCard(ai) {
  if (!ai) return '<section class="card"><h2 class="h3">Applied AI</h2><p class="muted">Waiting for the first worker run.</p></section>';
  const pct = ai.liveJobs ? Math.round((ai.embeddedLiveJobs / ai.liveJobs) * 100) : 0;
  const emb =
    ai.embeddings === 'ready'
      ? `${ai.embeddedLiveJobs.toLocaleString('en-US')} of ${ai.liveJobs.toLocaleString('en-US')} live jobs have a meaning vector (${pct}%)${ai.waiting ? `, ${ai.waiting} waiting` : ''}`
      : ai.embeddings === 'error'
        ? `Model failed to run: ${esc(ai.error || 'unknown error')}. Search and "Similar jobs" fall back to keywords.`
        : 'Switched off on this site.';
  const m = ai.scamModel || { status: 'off' };
  const model =
    m.status === 'trained'
      ? `Trained ${ago(m.trainedAt)} on ${m.examples.scams} scams and ${m.examples.safe} approved jobs. Cross-checked: catches ${Math.round(m.metrics.recall * 100)}% of scams; ${Math.round(m.metrics.precision * 100)}% of its flags are right.`
      : m.status === 'waiting'
        ? `Learning from your decisions: ${m.scams} of ${m.needed} scam rejections and ${m.safe} of ${m.needed} approvals so far (at most 3 of each per employer). Reject with "Asks applicants for money", "Fake or unverifiable company" or "Not a real job post" to teach it; other reasons don't count.`
        : 'Off.';
  return `<section class="card">
    <h2 class="h3">Applied AI</h2>
    <p><b>Semantic matching</b> (${esc(ai.embedModel || 'no model')}): ${emb}</p>
    <p><b>Fraud model, shadow mode</b>: ${model} It only advises; it never approves or rejects.</p>
  </section>`;
}

async function renderOverview() {
  const o = await api('/admin/overview');
  const max = Math.max(1, ...o.addedByDay.map((d) => d.n));
  const panel = $('#panel');
  panel.innerHTML = `
    ${o.failing.length ? `<div class="card alert-card"><b>Sources failing in the last 24 hours</b><ul>${o.failing.map((f) => `<li>${esc(f.name)}: ${f.failures} failed run${f.failures === 1 ? '' : 's'}${f.last_error ? ` <span class="muted small">(${esc(f.last_error).slice(0, 140)})</span>` : ''}</li>`).join('')}</ul><button class="btn small-btn" type="button" data-go="runs">Open the import log</button></div>` : ''}
    <div class="two">
      <section class="card">
        <h2 class="h3">Jobs added, last 14 days</h2>
        ${o.addedByDay.length ? `<div class="bars" role="img" aria-label="Jobs added per day">${o.addedByDay.map((d) => `<div class="bar" title="${esc(d.day)}: ${d.n}"><span style="height:${Math.round((d.n / max) * 100)}%"></span><small>${esc(d.day.slice(5))}</small></div>`).join('')}</div>` : '<p class="muted">No jobs added yet.</p>'}
      </section>
      <section class="card">
        <h2 class="h3">Live jobs by source</h2>
        <table><tbody>${o.liveBySource.map((s) => `<tr><td>${esc(s.source)}</td><td class="num">${s.n.toLocaleString('en-US')}</td></tr>`).join('')}</tbody></table>
      </section>
    </div>
    ${vetCard(o.autoVet)}
    ${aiCard(o.ai)}
    <section class="card">
      <h2 class="h3">Most clicked live jobs</h2>
      ${o.topClicked.length ? `<table><thead><tr><th>Job</th><th>Apply clicks</th></tr></thead><tbody>${o.topClicked.map((t) => `<tr><td><a href="${esc(t.path)}" target="_blank" rel="noopener">${esc(t.title)}</a> <span class="muted">· ${esc(t.company)}</span></td><td class="num">${t.apply_clicks}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No apply clicks yet.</p>'}
    </section>`;
  panel.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.go; renderAdmin(); }));
  $('#autovet')?.addEventListener('change', async (e) => {
    try {
      await api('/admin/settings/auto-vet', { body: { enabled: e.currentTarget.checked } });
      flash(e.currentTarget.checked ? 'Automatic check on.' : 'Automatic check off: every waiting job now needs a person.');
    } catch (err) {
      flash(err.message, true);
    }
  });
}

// ---------- All jobs ----------
const STATUS_LABEL = { pending: 'Waiting', live: 'Live', closed: 'Closed', rejected: 'Rejected' };
const ELIG_LABEL = { COUNTRIES: 'Named countries', AFRICA: 'Africa-wide', EMEA: 'Africa/EMEA', WORLDWIDE: 'Worldwide', UNCLEAR: 'Unclear', NOT_AFRICA: 'Not Africa' };
let jobFilter = { q: '', status: 'live', source: '', page: 1 };

async function renderJobs() {
  const params = new URLSearchParams(Object.entries(jobFilter).filter(([, v]) => v !== '' && v !== undefined).map(([k, v]) => [k, String(v)]));
  const [{ items, total, page, pages }, { items: sources }] = await Promise.all([api(`/admin/jobs?${params}`), api('/admin/sources')]);
  const panel = $('#panel');
  panel.innerHTML = `
    <h2>All jobs <span class="muted small">${total.toLocaleString('en-US')} found</span></h2>
    <form id="jf" class="card grid filters">
      <label>Title, company or job number<input name="q" value="${esc(jobFilter.q)}" placeholder="e.g. designer, Moniepoint, 1234"></label>
      <label>Status<select name="status">${['all', 'live', 'pending', 'closed', 'rejected'].map((v) => `<option value="${v}" ${jobFilter.status === v ? 'selected' : ''}>${v === 'all' ? 'Any status' : STATUS_LABEL[v]}</option>`).join('')}</select></label>
      <label>Source<select name="source"><option value="">Any source</option>${sources.map((s) => `<option value="${esc(s.slug)}" ${jobFilter.source === s.slug ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
      <button class="btn primary" type="submit">Search</button>
    </form>
    <div class="card table-wrap"><table>
      <thead><tr><th>Job</th><th>Status</th><th>Who can apply</th><th>Source</th><th>Clicks</th><th><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${
        items.length
          ? items
              .map(
                (j) => `<tr data-id="${j.id}">
        <td><b>${esc(j.title)}</b><div class="muted small">${esc(j.company)} · #${j.id} · added ${ago(j.first_seen_at)}</div></td>
        <td><span class="pill ${j.status === 'live' ? 'ok' : j.status === 'pending' ? 'warn' : 'off'}">${STATUS_LABEL[j.status]}</span></td>
        <td>${ELIG_LABEL[j.eligibility] ?? esc(j.eligibility)}</td>
        <td>${esc(j.source)}</td>
        <td class="num">${j.apply_clicks}</td>
        <td class="nowrap">
          ${j.status === 'live' ? `<a class="btn small-btn" href="${esc(j.path)}" target="_blank" rel="noopener">View</a>` : ''}
          ${can('editJobs') ? '<button class="btn small-btn" data-act="edit" type="button">Edit</button>' : ''}
          ${can('moderate') && (j.status === 'live' || j.status === 'pending') ? '<button class="btn small-btn" data-act="close" type="button">Close</button>' : ''}
          ${can('moderate') && j.status !== 'rejected' ? '<button class="btn small-btn danger" data-act="remove" type="button">Remove</button>' : ''}
          ${can('moderate') && (j.status === 'closed' || j.status === 'rejected') ? '<button class="btn small-btn" data-act="reopen" type="button">Reopen</button>' : ''}
        </td></tr>`,
              )
              .join('')
          : '<tr><td colspan="6" class="muted">No jobs match.</td></tr>'
      }</tbody></table></div>
    ${pages > 1 ? `<div class="pager"><button class="btn small-btn" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Previous</button><span class="muted">Page ${page} of ${pages}</span><button class="btn small-btn" data-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>Next</button></div>` : ''}
    <div id="editor"></div>`;
  $('#jf').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    jobFilter = { q: f.q.trim(), status: f.status, source: f.source, page: 1 };
    renderJobs();
  });
  panel.querySelectorAll('[data-page]').forEach((b) => b.addEventListener('click', () => { jobFilter.page = Number(b.dataset.page); renderJobs(); }));
  panel.querySelectorAll('tr[data-id]').forEach((tr) => {
    const id = tr.dataset.id;
    const act = async (path, body, msg, removeRow) => {
      try {
        await api(path, { body: body ?? {} });
        flash(msg);
        if (removeRow && jobFilter.status !== 'all') tr.remove();
        else renderJobs();
      } catch (err) {
        flash(err.message, true);
      }
    };
    tr.querySelector('[data-act="close"]')?.addEventListener('click', () => act(`/admin/jobs/${id}/close`, null, 'Closed. It is off the site.', true));
    tr.querySelector('[data-act="remove"]')?.addEventListener('click', () => {
      if (!confirmInline(tr, 'Remove this job from the site for good?')) return;
    });
    tr.querySelector('[data-act="reopen"]')?.addEventListener('click', () => act(`/admin/jobs/${id}/reopen`, null, 'Back on the site.', true));
    tr.querySelector('[data-act="edit"]')?.addEventListener('click', () => openEditor(id));
    tr.addEventListener('kj-confirm', () => act(`/admin/jobs/${id}/reject`, { reason: 'Removed from the jobs list' }, 'Removed from the site.', true));
  });
}

/** Two-step remove without a browser dialog: the button turns into "Yes, remove" for 5 seconds. */
function confirmInline(tr, label) {
  const btn = tr.querySelector('[data-act="remove"]');
  if (btn.dataset.armed) {
    tr.dispatchEvent(new Event('kj-confirm'));
    return true;
  }
  btn.dataset.armed = '1';
  btn.textContent = 'Yes, remove';
  btn.title = label;
  setTimeout(() => {
    delete btn.dataset.armed;
    btn.textContent = 'Remove';
  }, 5000);
  return false;
}

const categoryOptions = () => me.categories.map((c) => [c.slug, c.name]);

async function openEditor(id) {
  const j = await api(`/admin/jobs/${id}`);
  const box = $('#editor');
  box.innerHTML = `<section class="card editor" aria-label="Edit job">
    <h2 class="h3">Edit job #${j.id}</h2>
    <p class="muted small">${esc(j.company)} · ${esc(j.source)} · ${STATUS_LABEL[j.status]}${j.source_url ? ` · <a href="${esc(j.source_url)}" target="_blank" rel="noopener noreferrer">original posting</a>` : ''}</p>
    <form id="ef" class="grid">
      <label class="wide">Title<input name="title" value="${esc(j.title)}" minlength="3" maxlength="200" required></label>
      <label>Category<select name="category">${categoryOptions().map(([v, l]) => `<option value="${v}" ${j.category_slug === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Who can apply<select name="eligibility">${['WORLDWIDE', 'AFRICA', 'EMEA', 'COUNTRIES'].map((v) => `<option value="${v}" ${j.eligibility === v ? 'selected' : ''}>${ELIG_LABEL[v]}</option>`).join('')}</select></label>
      <label>Countries (for named countries)<input name="countries" value="${esc(j.countries.join(', '))}" placeholder="NG, KE, GH"></label>
      <div class="row-btns"><button class="btn primary" type="submit">Save changes</button><button class="btn" type="button" id="ecancel">Cancel</button></div>
    </form></section>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('#ecancel').addEventListener('click', () => { box.innerHTML = ''; });
  $('#ef').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const body = { title: f.title, category: f.category, eligibility: f.eligibility };
    if (f.eligibility === 'COUNTRIES') body.countries = f.countries.split(/[,\s]+/).map((c) => c.trim().toUpperCase()).filter(Boolean);
    try {
      await api(`/admin/jobs/${id}`, { body });
      flash('Saved. The job page shows the change now.');
      renderJobs();
    } catch (err) {
      flash(err.message, true);
    }
  });
}

// ---------- Import log ----------
async function renderRuns() {
  const { items } = await api('/admin/runs');
  $('#panel').innerHTML = `<h2>Import log <span class="muted small">last ${items.length} runs</span></h2>
    <div class="card table-wrap"><table>
      <thead><tr><th>When</th><th>Source</th><th>Result</th><th>Fetched</th><th>New</th><th>Waiting</th><th>Dropped</th><th>Closed</th></tr></thead>
      <tbody>${items
        .map(
          (r) => `<tr><td class="nowrap">${ago(r.started_at)}</td><td>${esc(r.source)}${r.company ? `<div class="muted small">${esc(r.company)}</div>` : ''}</td>
          <td><span class="pill ${r.status === 'ok' ? 'ok' : r.status === 'running' ? 'off' : 'warn'}">${esc(r.status)}</span>${r.error ? `<div class="muted small">${esc(r.error).slice(0, 200)}</div>` : ''}</td>
          <td class="num">${r.fetched}</td><td class="num">${r.created}</td><td class="num">${r.queued}</td><td class="num">${r.rejected}</td><td class="num">${r.closed}</td></tr>`,
        )
        .join('')}</tbody></table></div>`;
}

// ---------- Alerts ----------
async function renderAlerts() {
  const a = await api('/admin/alerts');
  $('#panel').innerHTML = `<h2>Job alerts</h2>
    <section class="tiles">${[['Confirmed', a.confirmed], ['Waiting for confirmation', a.pending], ['Unsubscribed', a.unsubscribed]].map(([l, v]) => `<div class="tile"><div class="l">${l}</div><div class="v">${v.toLocaleString('en-US')}</div></div>`).join('')}</section>
    <div class="two">
      <section class="card"><h2 class="h3">By how often</h2><table><tbody>${a.byFrequency.map((r) => `<tr><td>${esc(r.frequency)}</td><td class="num">${r.n}</td></tr>`).join('') || '<tr><td class="muted">None yet</td></tr>'}</tbody></table></section>
      <section class="card"><h2 class="h3">By country</h2><table><tbody>${a.byCountry.map((r) => `<tr><td>${esc(r.country)}</td><td class="num">${r.n}</td></tr>`).join('') || '<tr><td class="muted">None yet</td></tr>'}</tbody></table></section>
    </div>
    <section class="card">
      <h2 class="h3">Monthly jobs report email</h2>
      <p>On the 1st of each month, every confirmed subscriber gets one email with their country's figures and the newest jobs open to them.${a.monthlyReport.lastMonth ? ` Last sent for ${esc(a.monthlyReport.lastMonth)}.` : ''}</p>
      <label class="inline"><input type="checkbox" id="monthly" ${a.monthlyReport.on ? 'checked' : ''} ${can('sources') ? '' : 'disabled'}> Send the monthly report</label>
    </section>
    <p class="muted small">Counts only. Subscriber email addresses are not shown here.</p>`;
  $('#monthly')?.addEventListener('change', async (e) => {
    try {
      await api('/admin/settings/monthly-report', { body: { enabled: e.currentTarget.checked } });
      flash(e.currentTarget.checked ? 'Monthly report on.' : 'Monthly report off.');
    } catch (err) {
      flash(err.message, true);
    }
  });
}

// ---------- Audit log ----------
const ACTION_LABEL = {
  'job.approve': 'Approved a job', 'job.reject': 'Rejected or removed a job', 'job.close': 'Closed a job', 'job.reopen': 'Reopened a job', 'job.edit': 'Edited a job',
  'source.enable': 'Switched a source on', 'source.disable': 'Switched a source off', 'source.run_now': 'Ran a source', 'company.verify': 'Verified a company',
  'company.feed_on': 'Switched a company feed on', 'company.feed_off': 'Switched a company feed off', 'company.feed_add': 'Added a company feed', 'company.run_now': 'Ran a company feed',
  'report.dismiss': 'Dismissed a report', 'staff.invite': 'Invited someone', 'staff.setup': 'Finished account setup', 'staff.login': 'Signed in', 'staff.role': 'Changed a role',
  'staff.remove': 'Removed someone', 'staff.invite_cancel': 'Cancelled an invite', 'settings.monthly_on': 'Turned the monthly report on', 'settings.monthly_off': 'Turned the monthly report off',
};
async function renderAudit(before) {
  const { items } = await api(`/admin/audit${before ? `?before=${before}` : ''}`);
  const rows = items
    .map((r) => {
      const d = r.detail && typeof r.detail === 'object' ? Object.entries(r.detail).filter(([k]) => k !== 'ip').map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join(' · ') : '';
      return `<tr><td class="nowrap">${ago(r.created_at)}</td><td>${esc(r.by ?? 'System')}</td><td>${esc(ACTION_LABEL[r.action] ?? r.action)}${r.target_type ? ` <span class="muted small">${esc(r.target_type)} #${esc(r.target_id)}</span>` : ''}${d ? `<div class="muted small">${esc(d)}</div>` : ''}</td></tr>`;
    })
    .join('');
  if (before) {
    $('#audit-body').insertAdjacentHTML('beforeend', rows);
  } else {
    $('#panel').innerHTML = `<h2>Audit log</h2><p class="muted">Every change made in the back office, newest first.</p>
      <div class="card table-wrap"><table><thead><tr><th>When</th><th>Who</th><th>What</th></tr></thead><tbody id="audit-body">${rows}</tbody></table></div>
      <div class="pager"><button class="btn small-btn" id="more" type="button">Show older</button></div>`;
  }
  const more = $('#more');
  if (items.length < 100) more?.remove();
  else more.onclick = () => renderAudit(items[items.length - 1].id);
}

// ---------- Team ----------
async function renderTeam() {
  const { members, pending } = await api('/admin/team');
  const roles = me.roles;
  const rank = (r) => ['viewer', 'editor', 'moderator', 'admin', 'owner'].indexOf(r);
  const manageable = (m) => can('team') && m.id !== me.id && (rank(me.role) > rank(m.role) || (me.role === 'owner' && m.role === 'owner'));
  $('#panel').innerHTML = `<h2>Team and roles</h2>
    <div class="card table-wrap"><table>
      <thead><tr><th>Person</th><th>Role</th><th>Last sign-in</th><th><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${members
        .map(
          (m) => `<tr data-id="${m.id}"><td><b>${esc(m.email)}</b>${m.id === me.id ? ' <span class="muted small">(you)</span>' : ''}<div class="muted small">${m.invited_by ? `Invited by ${esc(m.invited_by)}` : 'Set up from the server'}${m.twoFactor ? '' : ' · <b>authenticator not set</b>'}</div></td>
          <td>${manageable(m) ? `<select data-act="role" aria-label="Role for ${esc(m.email)}">${me.grantable.map((r) => `<option value="${r}" ${m.role === r ? 'selected' : ''}>${esc(roles[r].label)}</option>`).join('')}</select>` : esc(roles[m.role]?.label ?? m.role)}</td>
          <td class="nowrap">${ago(m.last_login_at)}</td>
          <td>${manageable(m) ? '<button class="btn small-btn danger" data-act="remove" type="button">Remove access</button>' : ''}</td></tr>`,
        )
        .join('')}</tbody></table></div>
    ${
      pending.length
        ? `<h2 class="h3">Invites not used yet</h2><div class="card table-wrap"><table><tbody>${pending
            .map((p) => `<tr data-email="${esc(p.email)}"><td>${esc(p.email)}</td><td>${esc(roles[p.role]?.label ?? p.role)}</td><td class="muted small">expires ${new Date(p.expires_at).toLocaleString()}</td><td>${can('team') ? '<button class="btn small-btn" data-act="cancel" type="button">Cancel invite</button>' : ''}</td></tr>`)
            .join('')}</tbody></table></div>`
        : ''
    }
    ${
      can('team')
        ? `<h2 class="h3">Invite someone</h2>
    <form id="inv" class="card grid">
      <label>Email<input type="email" name="email" required maxlength="254" placeholder="name@example.com"></label>
      <label>Role<select name="role">${me.grantable.slice().reverse().map((r) => `<option value="${r}" ${r === 'moderator' ? 'selected' : ''}>${esc(roles[r].label)}</option>`).join('')}</select></label>
      <button class="btn primary" type="submit">Send invite</button>
    </form>
    <div id="invite-result"></div>`
        : ''
    }
    <h2 class="h3">What each role can do</h2>
    <div class="card table-wrap"><table><tbody>${Object.entries(roles).map(([k, r]) => `<tr><td class="nowrap"><b>${esc(r.label)}</b></td><td>${esc(r.summary)}</td></tr>`).join('')}</tbody></table></div>`;
  if (!can('team')) return;
  $('#panel').querySelectorAll('tr[data-id]').forEach((tr) => {
    tr.querySelector('[data-act="role"]')?.addEventListener('change', async (e) => {
      try {
        await api(`/admin/team/${tr.dataset.id}/role`, { body: { role: e.currentTarget.value } });
        flash('Role changed. It applies from their next click.');
      } catch (err) {
        flash(err.message, true);
        renderTeam();
      }
    });
    tr.querySelector('[data-act="remove"]')?.addEventListener('click', async (e) => {
      const b = e.currentTarget;
      if (!b.dataset.armed) {
        b.dataset.armed = '1';
        b.textContent = 'Yes, remove';
        setTimeout(() => { delete b.dataset.armed; b.textContent = 'Remove access'; }, 5000);
        return;
      }
      try {
        await api(`/admin/team/${tr.dataset.id}/remove`, { body: {} });
        tr.remove();
        flash('Access removed. They were signed out everywhere.');
      } catch (err) {
        flash(err.message, true);
      }
    });
  });
  $('#panel').querySelectorAll('tr[data-email] [data-act="cancel"]').forEach((b) =>
    b.addEventListener('click', async () => {
      const tr = b.closest('tr');
      await api('/admin/team/invites/cancel', { body: { email: tr.dataset.email } }).catch((err) => flash(err.message, true));
      tr.remove();
      flash('Invite cancelled. The link no longer works.');
    }),
  );
  $('#inv').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const btn = e.currentTarget.querySelector('button');
    btn.disabled = true;
    try {
      const r = await api('/admin/team/invite', { body: f });
      if (r.status === 'emailed') {
        flash(`Invite emailed to ${f.email}. The link works for 24 hours.`);
        renderTeam();
      } else {
        $('#invite-result').innerHTML = `<div class="card"><b>This copy of the site sends no email.</b> Send this link to ${esc(f.email)} yourself. It works once, for 24 hours:<code class="key block">${esc(r.link)}</code><button class="btn small-btn" type="button" id="copy">Copy link</button></div>`;
        $('#copy').addEventListener('click', () => navigator.clipboard.writeText(r.link).then(() => flash('Link copied.')));
        btn.disabled = false;
      }
    } catch (err) {
      btn.disabled = false;
      flash(err.message, true);
    }
  });
}

// ---------- Start ----------
const setup = /(?:^|[#&])setup=([A-Za-z0-9_-]{43})/.exec(location.hash);
if (setup) renderSetup(setup[1]);
else renderAdmin().catch(() => renderLogin());
