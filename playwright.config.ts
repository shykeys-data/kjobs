import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests against the real built app on port 3200 and a throwaway database (E2E_DATABASE_URL).
 * Locally: pnpm -r build, then pnpm e2e. CI runs the same after the unit tests.
 */
const PORT = 3200;
const env = {
  DATABASE_URL: process.env.E2E_DATABASE_URL ?? '',
  APP_SECRET: 'e2e-secret-e2e-secret-e2e-secret-e2e-secret',
  APP_ENV: 'local',
  PORT: String(PORT),
  PUBLIC_URL: `http://localhost:${PORT}`,
  ADMIN_PATH: 'desk-e2e00001',
  LOGO_DIR: 'e2e/.logos',
};
for (const [k, v] of Object.entries(env)) process.env[k] = v;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...(process.env.E2E_CHROME ? { launchOptions: { executablePath: process.env.E2E_CHROME } } : {}),
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] }, grep: /@phone/ },
  ],
  webServer: {
    command: 'node apps/server/dist/main.js',
    url: `http://localhost:${PORT}/api/health`,
    env,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
