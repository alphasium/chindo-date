import { test, expect, Page } from '@playwright/test'
import { login } from '../helpers/login'
import { seedTestUser, cleanupTestUser, testUser } from '../helpers/seedUser'

/*
 * The admin panel is a large bundle that `next dev` compiles on first request, and this
 * suite runs against a dev server that other specs are hitting at the same time. Playwright's
 * default 5s expect budget is not a meaningful deadline for it: these tests passed when the
 * spec ran alone and failed in the full suite, on different assertions each run.
 *
 * Raising the budget does not weaken anything — the artifact must still appear, and a real
 * regression (a blank dashboard, a bounce to login) still fails, just 20s later.
 */
const ADMIN_UI_TIMEOUT_MS = 20_000

test.describe('Admin Panel', () => {
  let page: Page

  test.beforeAll(async ({ browser }) => {
    await seedTestUser()

    const context = await browser.newContext()
    page = await context.newPage()

    await login({ page, user: testUser })
  })

  test.afterAll(async () => {
    await cleanupTestUser()
  })

  test('can navigate to dashboard', async () => {
    await page.goto('http://localhost:3000/admin')
    await expect(page).toHaveURL('http://localhost:3000/admin', { timeout: ADMIN_UI_TIMEOUT_MS })
    const dashboardArtifact = page.locator('span[title="Dashboard"]').first()
    await expect(dashboardArtifact).toBeVisible({ timeout: ADMIN_UI_TIMEOUT_MS })
  })

  test('can navigate to list view', async () => {
    await page.goto('http://localhost:3000/admin/collections/users')
    // Query string allowed on purpose. Payload's list view pushes its default
    // `?depth=1&limit=10` onto the URL when it hydrates, so an exact-match assertion here
    // only passed when it happened to run before hydration finished — it passed with the
    // admin spec run alone and failed in the full suite, where the dev server is busier.
    // What this test is actually guarding is that an authenticated staff user reaches the
    // list view instead of being bounced to the login screen, and the path proves that.
    await expect(page).toHaveURL(/\/admin\/collections\/users(\?|$)/, {
      timeout: ADMIN_UI_TIMEOUT_MS,
    })
    // Labelled "Staf" since member accounts moved to their own collection — the admin
    // panel now lists staff here, not every user of the service.
    const listViewArtifact = page.locator('h1', { hasText: 'Staf' }).first()
    await expect(listViewArtifact).toBeVisible({ timeout: ADMIN_UI_TIMEOUT_MS })
  })

  test('can navigate to edit view', async () => {
    await page.goto('http://localhost:3000/admin/collections/users/create')
    await expect(page).toHaveURL(/\/admin\/collections\/users\/[a-zA-Z0-9-_]+/, {
      timeout: ADMIN_UI_TIMEOUT_MS,
    })
    const editViewArtifact = page.locator('input[name="email"]')
    await expect(editViewArtifact).toBeVisible({ timeout: ADMIN_UI_TIMEOUT_MS })
  })
})
