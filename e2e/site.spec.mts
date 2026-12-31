import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { totp } from '@kjobs/core';

// The visitor's country comes from Cloudflare's header; tests act as a visitor in Nigeria.
test.use({ extraHTTPHeaders: { 'CF-IPCountry': 'NG' } });

test('home shows jobs open to the visitor and a search finds them @phone', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Remote jobs open to Nigeria' })).toBeVisible();
  await expect(page.getByText('Customer Support Specialist').first()).toBeVisible();
  await page.goto('/jobs?q=designer');
  await expect(page.getByText('Product Designer').first()).toBeVisible();
  await expect(page.getByText('Senior Backend Engineer')).toHaveCount(0);
});

test('home breaks no security rule, keeps the footer logo in shape and underlines links inside text', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).broken = [];
    document.addEventListener('securitypolicyviolation', (e) => (window as any).broken.push(`${e.effectiveDirective} ${e.blockedURI}`));
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  expect(await page.evaluate(() => (window as any).broken)).toEqual([]);
  const logo = page.locator('.site-footer img');
  await logo.scrollIntoViewIfNeeded();
  const off = await logo.evaluate((i: HTMLImageElement) => Math.abs(i.width / i.height - i.naturalWidth / i.naturalHeight));
  expect(off).toBeLessThan(0.1);
  await expect(page.locator('.why .d a').first()).toHaveCSS('text-decoration-line', 'underline');
});

test('job page: apply opens the employer page in a new tab and names the source', async ({ page, context }) => {
  await page.goto('/jobs?q=backend');
  await page.getByRole('link', { name: 'Senior Backend Engineer' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: /Senior Backend Engineer/ })).toBeVisible();
  const apply = page.getByRole('link', { name: /Apply to Canonical/ }).first();
  await expect(apply).toHaveAttribute('target', '_blank');
  await expect(page.getByText('via their careers page').first()).toBeVisible();
  // Clicking goes through our click counter to the employer, in a new tab; the job page stays open.
  const asked: string[] = [];
  context.on('request', (r) => asked.push(r.url()));
  const [tab] = await Promise.all([context.waitForEvent('page'), apply.click()]);
  await expect.poll(() => asked.some((u) => u.startsWith('https://jobs.example.com/canonical/'))).toBe(true);
  await expect(page).toHaveURL(/\/job\//);
});

test('job alert form asks the visitor to confirm by email', async ({ page }) => {
  await page.goto('/remote-jobs-nigeria');
  const box = page.locator('.hub-alert-top');
  await box.getByLabel('Email').fill('visitor@example.com');
  await box.getByRole('button', { name: /Create my alert/ }).click();
  await expect(box.getByRole('status')).toContainText('Check your inbox');
});

test('after two searches the alert prompt shows, and history drives recommendations', async ({ page }) => {
  // Searches are remembered once the page has started in the browser.
  await page.goto('/jobs?q=support', { waitUntil: 'networkidle' });
  await page.goto('/jobs?q=designer', { waitUntil: 'networkidle' });
  await expect(page.locator('.alert-strip.nudge')).toBeVisible();
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Recommended for you' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear my history' }).click();
  await expect(page.getByRole('heading', { name: 'Recommended for you' })).toHaveCount(0);
});

test('city page and live report load', async ({ page }) => {
  await page.goto('/jobs-in-lagos');
  await expect(page.getByRole('heading', { level: 1, name: 'Jobs in Lagos' })).toBeVisible();
  await expect(page.getByText('Operations Lead')).toBeVisible();
  await page.goto('/remote-jobs-africa-report');
  await expect(page.getByRole('heading', { name: 'Key findings' })).toBeVisible();
});

test('admin: owner signs in, rejects a waiting job and it leaves the queue at once', async ({ page }) => {
  const s = JSON.parse(readFileSync('e2e/.state.json', 'utf8')) as { email: string; password: string; totpSecret: string };
  await page.goto('/desk-e2e00001');
  await page.getByLabel('Email').fill(s.email);
  await page.getByLabel('Password').fill(s.password);
  await page.getByLabel(/Authenticator code/).fill(totp(s.totpSecret));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: /Dashboard/ })).toBeVisible();
  await page.getByRole('button', { name: /Moderation queue/ }).click();
  const card = page.locator('article[data-id]').filter({ hasText: 'Support Team Lead' });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Reject' }).click();
  await expect(page.locator('article[data-id]').filter({ hasText: 'Support Team Lead' })).toHaveCount(0);
  await page.getByRole('button', { name: /Team and roles/ }).click();
  await expect(page.getByRole('heading', { name: 'Team and roles' })).toBeVisible();
});

test('French pages: the switcher opens the same page in English and remembers the choice', async ({ page }) => {
  await page.goto('/fr/companies');
  await expect(page.getByRole('heading', { level: 1, name: 'Entreprises qui recrutent' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await page.getByRole('link', { name: 'EN', exact: true }).click();
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Companies hiring' })).toBeVisible();
  await page.getByRole('link', { name: 'FR', exact: true }).click();
  await expect(page).toHaveURL(/\/fr\/companies$/);
  // French is now saved, so the home page opens in French.
  await page.goto('/');
  await expect(page).toHaveURL(/\/fr\/$/);
  await expect(page.getByRole('heading', { name: 'Emplois à distance ouverts au Nigeria' })).toBeVisible();
});
