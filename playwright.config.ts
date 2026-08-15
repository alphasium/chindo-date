import { defineConfig, devices } from '@playwright/test'
import 'dotenv/config'

/** https://playwright.dev/docs/test-configuration */
const baseURL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'html' : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
  ],
  webServer: {
    // npm, not pnpm — this project uses npm (see package.json engines).
    command: 'npm run dev',
    reuseExistingServer: true,
    url: baseURL,
    timeout: 120_000,
  },
})
