import { expect, test, type Page } from '@playwright/test'

import {
  cleanupTestMember,
  seedTestMember,
  seedTestMembership,
  testMember,
  testPackage,
} from '../helpers/seedMember'

/**
 * What these catch: the member area failing open.
 *
 * A login form that appears to work while the session never sticks, and — the one that
 * matters — a member reaching the CMS. The second is enforced by configuration rather than
 * by a role check (ADR-0010), and this is the test that proves the configuration is what we
 * think it is.
 */

/**
 * Open the login form and submit credentials.
 *
 * Waits for the submit button to become enabled first. It is disabled until the form
 * hydrates, which is a real safeguard rather than a test detail — a pre-hydration submit
 * would be handled by the browser instead of React. In dev the first hit also compiles the
 * route, so this wait absorbs that too, instead of every later assertion carrying a
 * generous timeout that would hide a genuine hang.
 */
async function submitLogin(page: Page, password: string) {
  await page.goto('/masuk')
  const submit = page.getByRole('button', { name: 'Masuk' })
  await expect(submit).toBeEnabled({ timeout: 60_000 })
  await page.fill('input[name="email"]', testMember.email)
  await page.fill('input[name="password"]', password)

  // Wait for the login request itself rather than giving every later assertion a long
  // timeout. In development the first call to this route compiles it, which takes longer
  // than any assertion should be allowed to wait for — and a blanket timeout would also
  // hide a genuine hang.
  const response = page.waitForResponse(
    (res) => res.url().includes('/api/members/login'),
    { timeout: 60_000 },
  )
  await submit.click()
  await response
}

let memberCode: string
let quota: { granted: number; remaining: number }

test.describe('Member area', () => {
  test.beforeAll(async () => {
    memberCode = await seedTestMember()
    quota = await seedTestMembership()
  })

  test.afterAll(async () => {
    await cleanupTestMember()
  })

  test('sends an anonymous visitor from the portal to the login page', async ({ page }) => {
    await page.goto('/portal')
    await expect(page).toHaveURL(/\/masuk$/)
  })

  test('refuses a wrong password without revealing whether the account exists', async ({ page }) => {
    await submitLogin(page, 'definitely-not-the-password')

    // Scoped to the form's own element: Next renders a permanently-present, empty
    // role="alert" route announcer, which getByRole would match first.
    const alert = page.locator('form p[role="alert"]')
    await expect(alert).toBeVisible()
    // The message must not distinguish "no such account" from "wrong password".
    await expect(alert).toContainText('tidak cocok')
    await expect(page).toHaveURL(/\/masuk$/)
  })

  test('signs a member in and shows their own record', async ({ page }) => {
    await submitLogin(page, testMember.password)

    await page.waitForURL(/\/portal$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(testMember.displayName)
    await expect(page.locator('body')).toContainText(memberCode)
  })

  test('shows the membership cards computed from the entitlement ledger', async ({ page }) => {
    /*
     * The end-to-end proof of ADR-0013: no total is stored anywhere, so this number exists
     * only if the page summed the ledger. The seed grants 3 and consumes 1, so a page that
     * echoed the package quota straight from `packages` would render "3 dari 3" and fail here.
     */
    await submitLogin(page, testMember.password)
    await page.waitForURL(/\/portal$/)

    const body = page.locator('body')
    await expect(body).toContainText(testPackage.namePinyin)
    await expect(body).toContainText(`${quota.remaining} dari ${quota.granted}`)
    await expect(body).toContainText(`Jaminan Match ${testPackage.guaranteeDays} Hari`)
    // The countdown is derived from the guarantee start, so it must be a real remaining
    // figure rather than the package's full 90.
    await expect(body).toContainText(/\d+ hari tersisa/)
  })

  test('does not let a signed-in member reach the admin panel', async ({ page }) => {
    await submitLogin(page, testMember.password)
    await page.waitForURL(/\/portal$/)

    await page.goto('/admin')

    // The member session is for a different collection than the one admin.user names, so
    // Payload treats them as signed out here: the panel's own login screen, never a
    // dashboard.
    await expect(page.locator('span[title="Dashboard"]')).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText(memberCode)
  })

  test('logs a member out', async ({ page }) => {
    await submitLogin(page, testMember.password)
    await page.waitForURL(/\/portal$/)

    await page.getByRole('button', { name: 'Keluar' }).click()
    await page.waitForURL(/\/masuk$/)

    // And the session is genuinely gone, not merely navigated away from.
    await page.goto('/portal')
    await expect(page).toHaveURL(/\/masuk$/)
  })
})
