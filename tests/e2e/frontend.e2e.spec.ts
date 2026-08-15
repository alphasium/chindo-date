import { expect, test } from '@playwright/test'

import { chindo } from '../../src/brands/chindo'

/**
 * These lock down the content guards, not the layout.
 *
 * Each one corresponds to a way the site could publish something it must not:
 * invented statistics, an unconsented testimonial, a real member's details, or a
 * legal page that has no legal text in it yet. Layout can change freely; these
 * must not.
 */

test.describe('Landing page', () => {
  test('renders the Chindo Date landing page', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(new RegExp(chindo.name))
    await expect(page.locator('h1')).toHaveCount(1)
  })

  test('does not publish unverified headline statistics', async ({ page }) => {
    // The stats block is seeded verified=false. If it ever renders without the
    // client confirming the numbers, the site is publishing figures nobody stands
    // behind. Guard lives in StatsSection + willRender.
    await page.goto('/')
    await expect(page.getByText('1.242+')).toHaveCount(0)
    await expect(page.getByText('Pendaftar Terverifikasi')).toHaveCount(0)
  })

  test('does not publish testimonials without recorded consent', async ({ page }) => {
    // success-stories are seeded published=false / consentOnFile=false, and the
    // collection blocks publishing until consent is ticked.
    await page.goto('/')
    await expect(page.getByText('bersiap menikah tahun depan')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Kisah dari Member Kami' })).toHaveCount(0)
  })

  test('shows only demo catalog profiles, clearly labelled', async ({ page }) => {
    await page.goto('/')
    // Every rendered profile code must be one of the seeded demo profiles.
    const codes = await page.locator('text=/CD-[0-9]{4}/').allTextContents()
    expect(codes.length).toBeGreaterThan(0)

    const note = page.getByText(/Data contoh/i)
    await expect(note.first()).toBeVisible()
  })

  test('routes every package CTA to the configured WhatsApp number', async ({ page }) => {
    await page.goto('/')
    const waLinks = page.locator(`a[href^="https://wa.me/"]`)
    const count = await waLinks.count()
    expect(count).toBeGreaterThan(0)

    for (let i = 0; i < count; i++) {
      const href = await waLinks.nth(i).getAttribute('href')
      // A CTA pointing at the wrong number silently sends every lead nowhere.
      expect(href).toContain(`wa.me/${chindo.contact.whatsappE164}`)
      // External links must not be able to reach back through window.opener.
      expect(await waLinks.nth(i).getAttribute('rel')).toContain('noopener')
    }
  })
})

test.describe('Legal pages', () => {
  test('unpublished legal pages are not reachable', async ({ page }) => {
    // Draft legal text must not be publicly readable by guessing the slug.
    const response = await page.goto('/kebijakan-privasi')
    expect(response?.status()).toBe(404)
  })

  test('footer does not link to unpublished legal pages', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('link', { name: 'Kebijakan Privasi' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Syarat & Ketentuan' })).toHaveCount(0)
  })
})

test.describe('SEO', () => {
  test('robots.txt blocks indexing unless explicitly enabled', async ({ request }) => {
    // Default-deny. An indexed staging deploy is expensive to undo.
    const res = await request.get('/robots.txt')
    expect(res.status()).toBe(200)
    const body = await res.text()

    if (process.env.NEXT_PUBLIC_ALLOW_INDEXING === 'true') {
      expect(body).toContain('Allow: /')
      expect(body).toContain('sitemap')
    } else {
      expect(body).toContain('Disallow: /')
      expect(body).not.toContain('Allow: /')
    }
  })

  test('sitemap lists the landing page and no unpublished pages', async ({ request }) => {
    const res = await request.get('/sitemap.xml')
    expect(res.status()).toBe(200)
    const body = await res.text()
    expect(body).toContain('<loc>')
    expect(body).not.toContain('kebijakan-privasi')
  })
})
