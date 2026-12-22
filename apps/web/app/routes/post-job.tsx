import { useEffect, useRef, useState } from 'react';
import { Form, data, useNavigation } from 'react-router';
import type { Route } from './+types/post-job';
import { submitEmployerJob } from '@kjobs/core';
import { AFRICAN_COUNTRIES, CATEGORIES, jobPostSchema } from '@kjobs/shared';
import { option } from '../lib/queries.server';
import { seoMeta } from '../lib/seo';
import { alternates, requestLocale, useLocale } from '../lib/i18n';

type Values = Record<string, string | string[]>;
type Errors = Record<string, string>;

const WHO = [
  { v: 'countries', label: 'Selected African countries', hint: 'Remote, in the African countries you tick below', badge: ['Open to the countries you pick', '#DCFCE7', '#166534'] },
  { v: 'africa', label: 'Africa-wide', hint: 'Remote, open to anyone living in Africa', badge: ['Africa-wide', '#CCFBF1', '#115E59'] },
  { v: 'emea', label: 'Africa/EMEA', hint: 'Remote within Africa, Europe and the Middle East', badge: ['Africa/EMEA', '#EDE9FE', '#5B21B6'] },
  { v: 'worldwide', label: 'Worldwide', hint: 'Remote from anywhere', badge: ['Worldwide', '#EEF2F7', '#334155'] },
  { v: 'local', label: 'On-site or hybrid', hint: 'In person or hybrid at one of your offices', badge: ['On-site', '#EEF2F7', '#334155'] },
] as const;

const STEP_OF: Record<string, number> = {
  title: 1, companyName: 1, companyWebsite: 1, employmentType: 1, category: 1, description: 1,
  who: 2, countries: 2, city: 2, salaryMin: 2, salaryMax: 2, salaryCurrency: 2, salaryPeriod: 2,
  apply: 3, applyUrl: 3, contactEmail: 3, confirm: 3,
};

export function loader({ request, context }: Route.LoaderArgs) {
  const origin = context.config.PUBLIC_URL;
  // The employer form is in English in both languages for now; the French address points Google to it.
  const locale = requestLocale(request);
  const visitor = option(context.country);
  const first = [visitor.iso2, 'NG', 'KE', 'GH', 'ZA', 'EG', 'RW', 'UG', 'MA'].filter((v, i, a) => a.indexOf(v) === i);
  const countries = [...first.map((iso) => AFRICAN_COUNTRIES.find((c) => c.iso2 === iso)!), ...AFRICAN_COUNTRIES.filter((c) => !first.includes(c.iso2)).sort((a, b) => a.name.localeCompare(b.name))].map((c) => ({
    iso2: c.iso2,
    name: c.name,
  }));
  return {
    visitor,
    countries,
    categories: CATEGORIES.map((c) => ({ slug: c.slug, name: c.name })),
    seo: {
      title: 'Post a job for free | Korrect Jobs',
      description: 'Reach job seekers across Africa. Posting is free and takes about 5 minutes. Verified employers go live straight away.',
      canonical: alternates(origin, '/post-a-job').en,
      locale,
    },
  };
}

export async function action({ request, context }: Route.ActionArgs) {
  const fd = await request.formData();
  const values: Values = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v !== 'string') continue;
    if (k === 'countries') values.countries = [...((values.countries as string[]) ?? []), v];
    else values[k] = v;
  }
  const s = (k: string) => (typeof values[k] === 'string' ? (values[k] as string).trim() : '');
  const errors: Errors = {};
  if (s('confirm') !== 'yes') errors.confirm = 'Please confirm applicants will never be asked to pay.';
  const who = s('who');
  const apply = s('apply');
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(apply);
  const input = {
    title: s('title'),
    companyName: s('companyName'),
    companyWebsite: s('companyWebsite') && !/^https?:\/\//i.test(s('companyWebsite')) ? `https://${s('companyWebsite')}` : s('companyWebsite'),
    contactEmail: s('contactEmail'),
    workplace: who === 'local' ? (s('onsite') === 'HYBRID' ? 'HYBRID' : 'ONSITE') : 'REMOTE',
    who: who === 'africa' ? 'AFRICA' : who === 'emea' ? 'EMEA' : who === 'worldwide' ? 'WORLDWIDE' : 'COUNTRIES',
    countries: who === 'local' ? [s('localCountry')].filter(Boolean) : who === 'countries' ? ((values.countries as string[]) ?? []) : [],
    city: s('city'),
    employmentType: s('employmentType'),
    category: s('category'),
    salaryMin: s('salaryMin').replace(/[,\s]/g, '') || undefined,
    salaryMax: s('salaryMax').replace(/[,\s]/g, '') || undefined,
    salaryCurrency: s('salaryMin') || s('salaryMax') ? s('salaryCurrency') : undefined,
    salaryPeriod: s('salaryMin') || s('salaryMax') ? s('salaryPeriod') : undefined,
    description: s('description'),
    applyUrl: isEmail ? '' : apply && !/^https?:\/\//i.test(apply) ? `https://${apply}` : apply,
    applyEmail: isEmail ? apply : '',
  };
  const parsed = jobPostSchema.safeParse(input);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const k = String(issue.path[0] ?? 'form');
      const key = k === 'applyUrl' || k === 'applyEmail' ? 'apply' : k === 'workplace' ? 'who' : k;
      if (errors[key]) continue;
      errors[key] = friendly(key, issue.message);
    }
  }
  if (!who) errors.who = 'Choose who can apply.';
  if (Object.keys(errors).length || !parsed.success) {
    const step = Math.min(...Object.keys(errors).map((k) => STEP_OF[k] ?? 1));
    return data({ ok: false as const, errors, values, step }, { status: 400 });
  }
  const r = await submitEmployerJob(context.db, context.mailer, context.config.PUBLIC_URL, parsed.data);
  if (r.status === 'rejected') {
    return data({ ok: false as const, errors: { form: 'We can’t publish this job because it looks like it asks applicants for money. If that’s a mistake, contact us.' }, values, step: 1 }, { status: 422 });
  }
  return { ok: true as const, email: parsed.data.contactEmail };
}

function friendly(key: string, fallback: string): string {
  const m: Record<string, string> = {
    title: 'Add a job title of 4 to 120 characters.',
    companyName: 'Add your company name.',
    companyWebsite: 'Add your company website, for example yourcompany.com.',
    contactEmail: 'Add your work email so we can send the confirmation link.',
    employmentType: 'Choose the employment type.',
    category: 'Choose a category.',
    description: 'Write at least 200 characters: what the job is and who you need.',
    apply: 'Add a link or an email address where people apply.',
    countries: 'Pick at least one country.',
  };
  return m[key] ?? fallback;
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

export default function PostJob({ loaderData: d, actionData: a }: Route.ComponentProps) {
  const locale = useLocale();
  const nav = useNavigation();
  const busy = nav.state === 'submitting';
  const [js, setJs] = useState(false);
  const [step, setStep] = useState(1);
  const [dir, setDir] = useState<'f' | 'b'>('f');
  const failed = a && !a.ok ? a : null;
  const v = (failed?.values ?? {}) as Values;
  const e = (failed?.errors ?? {}) as Errors;
  const val = (k: string) => (typeof v[k] === 'string' ? (v[k] as string) : '');
  const [who, setWho] = useState(val('who') || 'countries');
  const [title, setTitle] = useState(val('title'));
  const [company, setCompany] = useState(val('companyName'));
  const [salary, setSalary] = useState(val('salaryMin'));
  const [currency, setCurrency] = useState(val('salaryCurrency') || 'USD');
  const [per, setPer] = useState(val('salaryPeriod') || 'MONTH');
  const formRef = useRef<HTMLFormElement>(null);
  const top = useRef<HTMLHeadingElement>(null);

  useEffect(() => setJs(true), []);
  useEffect(() => {
    if (failed?.step) setStep(failed.step);
  }, [failed]);

  if (a?.ok) {
    return (
      <main id="main" className="wrap post">
        <h1>Check your inbox</h1>
        <div role="status" className="notice status" style={{ border: '1px solid #BFE3FB', maxWidth: 720 }}>
          We sent a link to <strong>{a.email}</strong>. Confirm your email within 24 hours. Jobs from verified employers then go live straight away; we review a new employer's first job, usually the same day.
        </div>
      </main>
    );
  }

  const go = (n: number) => {
    if (n > step && formRef.current) {
      // Check the fields on this step before moving on.
      const fields = formRef.current.querySelectorAll<HTMLInputElement>(`[data-step="${step}"] :is(input,select,textarea)`);
      for (const f of fields) {
        if (!f.checkValidity()) {
          f.reportValidity();
          return;
        }
      }
    }
    setDir(n < step ? 'b' : 'f');
    setStep(n);
    top.current?.scrollIntoView({ block: 'nearest' });
  };
  const err = (k: string) =>
    e[k] ? (
      <span className="err" id={`${k}-err`}>
        {e[k]}
      </span>
    ) : null;
  const inv = (k: string) => (e[k] ? { 'aria-invalid': true as const, 'aria-describedby': `${k}-err` } : {});
  const panel = (n: number) => ({ 'data-step': n, hidden: js && step !== n, className: `step-panel ${js ? (dir === 'b' ? 'step back' : 'step') : ''}` });
  const w = WHO.find((x) => x.v === who) ?? WHO[0];
  const sym: Record<string, string> = { USD: '$', NGN: '₦', EUR: '€', GBP: '£', KES: 'KSh ', GHS: 'GH₵ ', ZAR: 'R ' };
  const perLabel = per === 'HOUR' ? 'hour' : per === 'YEAR' ? 'year' : 'month';

  return (
    <main id="main" className={`wrap post ${js ? 'js' : 'no-js'}`}>
      <div className="post-intro">
        {locale === 'fr' && (
          <p className="notice" lang="fr">
            Ce formulaire pour les employeurs est en anglais pour le moment. Vous pouvez rédiger votre offre en français.
          </p>
        )}
        <h1 ref={top}>Post a job</h1>
        <p>Posting is free and takes about 5 minutes. Verified employers go live straight away. We review a new employer's first job, usually the same day.</p>
      </div>

      <ol aria-label="Steps" className="steps">
        {['Job details', 'Who can apply', 'How to apply'].map((label, i) => (
          <li key={label}>
            <button type="button" aria-current={step === i + 1 ? 'step' : undefined} data-done={step > i + 1} onClick={() => go(i + 1)}>
              <span className="n">{i + 1}</span>
              {label}
            </button>
          </li>
        ))}
      </ol>

      <div className="post-cols">
        <Form
          method="post"
          className="post-form"
          ref={formRef}
          noValidate={js}
          onSubmit={(ev) => {
            // Earlier steps were checked on "Next"; check the last one before sending.
            const fields = ev.currentTarget.querySelectorAll<HTMLInputElement>('[data-step="3"] :is(input,select,textarea)');
            for (const f of fields) {
              if (!f.checkValidity()) {
                ev.preventDefault();
                f.reportValidity();
                return;
              }
            }
          }}
        >
          {e.form && (
            <p role="alert" className="notice-err" style={{ margin: 0 }}>
              {e.form}
            </p>
          )}
          {failed && !e.form && (
            <p role="alert" className="notice-err" style={{ margin: 0 }}>
              Some details need fixing. They're marked below.
            </p>
          )}

          <div {...panel(1)} style={{ display: js && step !== 1 ? 'none' : 'flex', flexDirection: 'column', gap: 16 }}>
            <h2>Job details</h2>
            <label className="field">
              Job title
              <input name="title" required minLength={4} maxLength={120} defaultValue={val('title')} onInput={(ev) => setTitle(ev.currentTarget.value)} {...inv('title')} />
              {err('title')}
            </label>
            <div className="row">
              <label className="field">
                Company name
                <input name="companyName" required minLength={2} maxLength={120} autoComplete="organization" defaultValue={val('companyName')} onInput={(ev) => setCompany(ev.currentTarget.value)} {...inv('companyName')} />
                {err('companyName')}
              </label>
              <label className="field">
                Company website
                <input name="companyWebsite" required inputMode="url" spellCheck={false} placeholder="yourcompany.com" defaultValue={val('companyWebsite')} {...inv('companyWebsite')} />
                {err('companyWebsite')}
              </label>
            </div>
            <div className="row">
              <label className="field">
                Employment type
                <select name="employmentType" defaultValue={val('employmentType') || 'full_time'}>
                  <option value="full_time">Full-time</option>
                  <option value="part_time">Part-time</option>
                  <option value="contract">Contract</option>
                  <option value="internship">Internship</option>
                </select>
              </label>
              <label className="field">
                Category
                <select name="category" required defaultValue={val('category')} {...inv('category')}>
                  <option value="" disabled>
                    Choose one
                  </option>
                  {d.categories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {err('category')}
              </label>
            </div>
            <label className="field">
              Description
              <textarea
                name="description"
                rows={9}
                required
                minLength={200}
                maxLength={20000}
                placeholder="What the job is, what a normal week looks like, and what you need from the person."
                defaultValue={val('description')}
                {...inv('description')}
              />
              <span className="hint">At least 200 characters. Line breaks are kept.</span>
              {err('description')}
            </label>
          </div>

          <div {...panel(2)} style={{ display: js && step !== 2 ? 'none' : 'flex', flexDirection: 'column', gap: 16 }}>
            <h2>Location and who can apply</h2>
            <fieldset>
              <legend>Who can apply</legend>
              {WHO.map((o) => (
                <label key={o.v} className="radio-card">
                  <input type="radio" name="who" value={o.v} checked={who === o.v} onChange={() => setWho(o.v)} />
                  <span>
                    <span style={{ fontWeight: 600 }}>{o.label}</span>
                    <span className="h">{o.hint}</span>
                  </span>
                </label>
              ))}
              {err('who')}
            </fieldset>
            {who === 'countries' && (
              <fieldset>
                <legend>Countries you hire from</legend>
                <div className="country-grid">
                  {d.countries.map((c, i) => (
                    <label key={c.iso2}>
                      <input
                        type="checkbox"
                        name="countries"
                        value={c.iso2}
                        defaultChecked={Array.isArray(v.countries) ? (v.countries as string[]).includes(c.iso2) : i === 0}
                      />
                      {c.name}
                    </label>
                  ))}
                </div>
                {err('countries')}
              </fieldset>
            )}
            {who === 'local' && (
              <div className="row">
                <label className="field">
                  Country
                  <select name="localCountry" defaultValue={val('localCountry') || d.visitor.iso2}>
                    {d.countries.map((c) => (
                      <option key={c.iso2} value={c.iso2}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  City
                  <input name="city" maxLength={80} placeholder="Lagos" defaultValue={val('city')} />
                </label>
                <label className="field">
                  Work pattern
                  <select name="onsite" defaultValue={val('onsite') || 'ONSITE'}>
                    <option value="ONSITE">On-site</option>
                    <option value="HYBRID">Hybrid</option>
                  </select>
                </label>
              </div>
            )}
            <div className="row">
              <label className="field">
                Salary from
                <input name="salaryMin" inputMode="numeric" placeholder="1,500" defaultValue={val('salaryMin')} onInput={(ev) => setSalary(ev.currentTarget.value)} {...inv('salaryMin')} />
                {err('salaryMin')}
              </label>
              <label className="field">
                Salary to
                <input name="salaryMax" inputMode="numeric" placeholder="2,000" defaultValue={val('salaryMax')} {...inv('salaryMax')} />
                {err('salaryMax')}
              </label>
              <label className="field">
                Currency
                <select name="salaryCurrency" value={currency} onChange={(ev) => setCurrency(ev.currentTarget.value)}>
                  {['USD', 'NGN', 'KES', 'GHS', 'ZAR', 'EUR', 'GBP'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                {err('salaryCurrency')}
              </label>
              <label className="field">
                Per
                <select name="salaryPeriod" value={per} onChange={(ev) => setPer(ev.currentTarget.value)}>
                  <option value="MONTH">month</option>
                  <option value="HOUR">hour</option>
                  <option value="YEAR">year</option>
                </select>
              </label>
            </div>
            <p className="small" style={{ margin: 0 }}>
              Salary is optional. Applicants filter by it, so jobs without pay show up in fewer searches.
            </p>
          </div>

          <div {...panel(3)} style={{ display: js && step !== 3 ? 'none' : 'flex', flexDirection: 'column', gap: 16 }}>
            <h2>How to apply</h2>
            <label className="field">
              Application link or email
              <input name="apply" required spellCheck={false} placeholder="https://yourcompany.com/careers/support" defaultValue={val('apply')} {...inv('apply')} />
              {err('apply')}
            </label>
            <label className="field">
              Your work email
              <input
                type="email"
                name="contactEmail"
                required
                autoComplete="email"
                inputMode="email"
                spellCheck={false}
                enterKeyHint="done"
                placeholder="you@yourcompany.com"
                defaultValue={val('contactEmail')}
                {...inv('contactEmail')}
              />
              <span className="hint">We email you a link to confirm. A company email address helps you earn the Verified employer badge.</span>
              {err('contactEmail')}
            </label>
            <label className="confirm">
              <input type="checkbox" name="confirm" value="yes" required defaultChecked={val('confirm') === 'yes'} />
              <span>I confirm applicants will never be asked to pay to apply, train or start.</span>
            </label>
            {err('confirm')}
          </div>

          <div className="post-nav">
            {js && step > 1 ? (
              <button type="button" className="btn press" onClick={() => go(step - 1)}>
                Back
              </button>
            ) : (
              <span />
            )}
            {js && step < 3 ? (
              <button type="button" className="btn btn-primary press cta" onClick={() => go(step + 1)}>
                {step === 1 ? 'Next: who can apply' : 'Next: how to apply'}
              </button>
            ) : (
              <button type="submit" className="btn btn-primary press cta" disabled={busy}>
                {busy ? 'Posting…' : 'Post my job'}
              </button>
            )}
          </div>
        </Form>

        <aside className="post-preview" aria-label="Preview">
          <div className="lbl">Preview</div>
          <div className="job-card">
            <div>
              <div className="title">{title || 'Job title'}</div>
              <div className="co">{company || 'Your company'}</div>
            </div>
            <div className="tags">
              <span className="badge" style={{ background: w.badge[1], color: w.badge[2] }}>
                {w.badge[0]}
              </span>
            </div>
            <div className="pay num">{salary ? `${sym[currency] ?? `${currency} `}${salary} / ${perLabel}` : 'Salary not stated'}</div>
            <div className="foot">
              <span>Posted on Korrect Jobs</span>
              <span>just now</span>
            </div>
          </div>
          <p>Once it's live, your job shows which countries can apply and links straight to your application page.</p>
        </aside>
      </div>
    </main>
  );
}
