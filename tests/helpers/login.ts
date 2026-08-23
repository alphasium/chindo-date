import type { Page } from '@playwright/test'
import { expect } from '@playwright/test'

export interface LoginOptions {
  page: Page
  serverURL?: string
  user: {
    email: string
    password: string
  }
}

/**
 * Logs the user into the admin panel via the login page.
 */
export async function login({
  page,
  serverURL = 'http://localhost:3000',
  user,
}: LoginOptions): Promise<void> {
  await page.goto(`${serverURL}/admin/login`)

  await page.fill('#field-email', user.email)
  await page.fill('#field-password', user.password)
  await page.click('button[type="submit"]')

  // Same budget, and the same reason, as ADMIN_UI_TIMEOUT_MS in admin.e2e.spec.ts: the
  // admin bundle is compiled on demand by `next dev` while other specs are using the
  // server. A short deadline here fails the whole suite in beforeAll.
  const ADMIN_UI_TIMEOUT_MS = 20_000

  await page.waitForURL(`${serverURL}/admin`, { timeout: ADMIN_UI_TIMEOUT_MS })

  const dashboardArtifact = page.locator('span[title="Dashboard"]')
  await expect(dashboardArtifact).toBeVisible({ timeout: ADMIN_UI_TIMEOUT_MS })
}
