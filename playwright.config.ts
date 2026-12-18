import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Use the Chromium already on this machine when there is one (no browser download needed).
const localChromium = '/opt/pw-browsers/chromium';
const isCI = Boolean(process.env.CI);
// E2E_PORT lets several checkouts run their end-to-end tests at the same time.
const port = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    ...devices['iPhone 13'],
    browserName: 'chromium',
    baseURL: `http://localhost:${port}/`,
    trace: 'off',
    launchOptions: !isCI && existsSync(localChromium) ? { executablePath: localChromium } : {},
  },
  // Tests run against the production build (the service worker only exists there).
  webServer: {
    command: `npx vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}/`,
    reuseExistingServer: !isCI,
    timeout: 60_000,
  },
});
