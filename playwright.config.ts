import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Use the Chromium already on this machine when there is one (no browser download needed).
const localChromium = '/opt/pw-browsers/chromium';
const isCI = Boolean(process.env.CI);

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
    baseURL: 'http://localhost:4173/',
    trace: 'off',
    launchOptions: !isCI && existsSync(localChromium) ? { executablePath: localChromium } : {},
  },
  // Tests run against the production build (the service worker only exists there).
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4173/',
    reuseExistingServer: !isCI,
    timeout: 60_000,
  },
});
