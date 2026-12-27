import { defineConfig, devices } from '@playwright/test';

const chromium = process.env.CHROMIUM_PATH || '/usr/bin/chromium';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  workers: 1,
  reporter: 'list',
  globalSetup: './tests/e2e/global-setup.ts',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:3100',
    launchOptions: { executablePath: chromium },
    trace: 'off',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions: { executablePath: chromium } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions: { executablePath: chromium } } },
  ],
  webServer: process.env.E2E_BASE_URL ? undefined : { command: 'node scripts/start-local-test.mjs 3100', url: 'http://127.0.0.1:3100/offline.html', reuseExistingServer: true, timeout: 120_000 },
});
