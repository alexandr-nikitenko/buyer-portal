import { defineConfig } from '@playwright/test'
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:46251'
export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.js',
  workers: 1,
  timeout: 25000,
  outputDir: process.env.RESULTS_DIR || 'test-results',
  use: { baseURL, locale: 'ru-RU', trace: 'retain-on-failure' },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: 'npm run preview -- --port 46251 --strictPort',
        url: baseURL,
      },
  projects: [
    {
      name: 'desktop',
      use: {
        browserName: 'chromium',
        channel: process.env.CHROME_CHANNEL,
        viewport: { width: 1440, height: 940 },
      },
    },
    {
      name: 'mobile',
      use: {
        browserName: 'webkit',
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 2,
      },
    },
  ],
})
