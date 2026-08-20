import { expect, test, type Page } from '@playwright/test'

import {
  cleanupTestMember,
  listedMember,
  seedListedMember,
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
let listedCode: string
let quota: { granted: number; remaining: number }

test.describe('Member area', () => {
  test.beforeAll(async () => {
    memberCode = await seedTestMember()
    quota = await seedTestMembership()
    listedCode = await seedListedMember()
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

  test('sends an anonymous visitor from the catalogue to the login page', async ({ page }) => {
    await page.goto('/katalog')
    await expect(page).toHaveURL(/\/masuk$/)
  })

  test('shows a signed-in member the real catalogue cards', async ({ page }) => {
    await submitLogin(page, testMember.password)
    await page.waitForURL(/\/portal$/)

    await page.goto('/katalog')

    const body = page.locator('body')
    /*
     * A REAL card, not a demo one. The listed member consented, is verified and has a live
     * membership, so syncCatalogCard() built this card from their record — a build that only
     * ever renders the seeded demo cards passes nothing here.
     */
    await expect(body).toContainText(listedCode)
    await expect(body).toContainText(listedMember.city)
    await expect(body).toContainText(listedMember.occupation)

    // And never their own card: browsing yourself as a candidate is not a catalogue.
    await expect(body).not.toContainText(memberCode)
  })


  test('sends an anonymous visitor from the introductions page to the login page', async ({
    page,
  }) => {
    await page.goto('/perkenalan')
    await expect(page).toHaveURL(/\/masuk$/)
  })

  test('raises an interest, shows it, and never serves the contact details', async ({
    page,
    request,
  }) => {
    /*
     * The whole Stage 4 member path in one test: a real card, a Server Action, a row that
     * the collection accepted, and a page that reads it back through the member's own
     * session. A build where the action silently no-ops would show the confirmation and
     * fail at the second page.
     */
    await submitLogin(page, testMember.password)
    await page.waitForURL(/\/portal$/)

    await page.goto('/katalog')

    const card = page.locator('div').filter({ hasText: listedCode }).last()
    const button = card.getByRole('button', { name: 'Ajukan Minat' })
    await expect(button).toBeEnabled({ timeout: 60_000 })
    await button.click()

    await expect(card.getByRole('status')).toContainText('tercatat', { timeout: 60_000 })

    await page.goto('/perkenalan')
    const body = page.locator('body')
    await expect(body).toContainText('Perkenalan Saya')
    await expect(body).toContainText(listedCode)
    await expect(body).toContainText('Diajukan')

    // And the portal now counts it, which is the mockup's "1 sedang berjalan" line.
    await page.goto('/portal')
    await expect(page.locator('body')).toContainText('1 sedang berjalan')

    /*
     * The same row over the real API, as the same member.
     *
     * Asserted here rather than in a test of its own so it cannot pass against an empty
     * list: the row it is about is the one this test just created. The token goes in a
     * header because Playwright's request fixture does not carry Payload's `payload-token`
     * cookie between calls, and a cookie-based attempt would be answered as an anonymous
     * one — which would look like a pass.
     */
    const login = await request.post('/api/members/login', {
      data: { email: testMember.email, password: testMember.password },
    })
    expect(login.ok()).toBeTruthy()
    const { token } = await login.json()
    expect(token, 'no token in the login response').toBeTruthy()
    const auth = { Authorization: `JWT ${token}` }

    const res = await request.get('/api/introductions?limit=200', { headers: auth })
    expect(res.ok(), `${res.status()} ${await res.text()}`).toBeTruthy()

    const api = await res.json()
    expect(api.docs.length).toBeGreaterThan(0)
    for (const doc of api.docs) {
      // The introduction sits at `diajukan`, so nobody's details have been released.
      expect(doc.contactForMember).toBeUndefined()
      expect(doc.contactForCandidate).toBeUndefined()
    }

    // Hidden is not enough: the field must also be refused as a filter, or its value can be
    // guessed a character at a time.
    const filtered = await request.get(
      '/api/introductions?where[contactForCandidate.whatsapp][like]=6281',
      { headers: auth },
    )
    expect(filtered.status()).toBeGreaterThanOrEqual(400)
  })

  test('never serves an introduction to an anonymous REST or GraphQL client', async ({
    request,
  }) => {
    /*
     * The pages could hide these and still have served them. Asked directly, as nobody —
     * the surface an access rule has to cover.
     */
    const rest = await request.get('/api/introductions?limit=200')
    if (rest.ok()) {
      const body = await rest.json()
      expect(body.docs).toHaveLength(0)
    } else {
      // A refusal is equally correct; what must not happen is rows coming back.
      expect(rest.status()).toBeGreaterThanOrEqual(400)
    }

    const graphql = await request.post('/api/graphql', {
      data: { query: '{ Introductions(limit: 200) { docs { id state } } }' },
    })
    const gql = await graphql.json()
    const docs = gql.data?.Introductions?.docs ?? []
    expect(docs).toHaveLength(0)
  })

  test('never serves a real catalogue card to an anonymous REST client', async ({ request }) => {
    /*
     * The page could hide a card and still have served it. This asks the API directly, as
     * nobody, which is the surface an access rule has to cover (ADR-0014).
     */
    const res = await request.get('/api/catalog-profiles?limit=200')
    expect(res.ok()).toBeTruthy()

    const body = await res.json()
    const codes = body.docs.map((doc: { code: string }) => doc.code)
    expect(codes.length).toBeGreaterThan(0)
    expect(codes).not.toContain(listedCode)
    expect(body.docs.every((doc: { isDemo: boolean }) => doc.isDemo === true)).toBe(true)

    // The age is public; the birth date it is computed from is not, and neither is the link
    // saying whose card this is.
    for (const doc of body.docs) {
      expect(doc.birthDate).toBeUndefined()
      expect(doc.member).toBeUndefined()
    }
  })

  test('never serves a real catalogue card over GraphQL either', async ({ request }) => {
    // Same rule, second surface. A page-level filter would protect neither.
    const res = await request.post('/api/graphql', {
      data: { query: '{ CatalogProfiles(limit: 200) { docs { code isDemo age } } }' },
    })
    expect(res.ok()).toBeTruthy()

    const body = await res.json()
    expect(body.errors, JSON.stringify(body.errors)).toBeUndefined()

    const docs = body.data.CatalogProfiles.docs as { code: string; isDemo: boolean }[]
    expect(docs.length).toBeGreaterThan(0)
    expect(docs.map((doc) => doc.code)).not.toContain(listedCode)
    expect(docs.every((doc) => doc.isDemo === true)).toBe(true)
  })
})
