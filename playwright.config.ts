import { defineConfig } from '@playwright/test';

/** Klicktest gegen den Produktionsbuild (`npm run build` vorher). Läuft im Deploy vor dem Hochladen. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173/liftlog/',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: 'de-CH',
    trace: 'off',
    actionTimeout: 10_000,
  },
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173/liftlog/',
    reuseExistingServer: !process.env.CI,
  },
});
