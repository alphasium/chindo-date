/**
 * Chindo Date brand configuration — single source for non-visual brand data.
 *
 * Colours are NOT here; they live in the Tailwind `@theme` block in
 * src/app/(chindo)/styles.css so there is exactly one definition of the palette.
 *
 * Nothing in src/components or src/blocks may hardcode a phone number, handle,
 * URL or brand string. Import from here. When KCI and SMI are added in a later
 * phase they become sibling files implementing the same `Brand` shape, selected
 * by hostname in middleware.
 */

export type Brand = {
  /** Route group / config key. */
  readonly id: string
  readonly name: string
  /** Rendered as two-tone in the wordmark: "CHINDO" + "DATE". */
  readonly wordmark: readonly [string, string]
  readonly locale: string
  readonly htmlLang: string
  readonly tagline: { readonly zh: string; readonly id: string }
  readonly parentOrg: { readonly name: string; readonly short: string; readonly city: string }
  readonly contact: Contact
  readonly siteUrl: string
}

type Contact = {
  /** E.164 without '+', as required by wa.me deep links. */
  readonly whatsappE164: string
  /** Local formatting for display to Indonesian users. */
  readonly whatsappDisplay: string
  readonly instagram: string
  readonly email: string
}

/**
 * NOTE — unconfirmed with client (plan Conflict #10). These are transcribed from
 * reference/chindo-date-visual.html and must be verified before the site goes live.
 * `email` in particular is KCI's address, not a Chindo Date one.
 */
const contact: Contact = {
  whatsappE164: '6287884924385',
  whatsappDisplay: '0878-8492-4385',
  instagram: 'chindo_date',
  email: 'info@kci.or.id',
}

/**
 * Public origin. Falls back to localhost so `next build` never emits a
 * half-formed absolute URL into sitemap/OpenGraph when the env var is missing.
 */
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') || 'http://localhost:3000'

export const chindo: Brand = {
  id: 'chindo',
  name: 'Chindo Date',
  wordmark: ['CHINDO', 'DATE'],
  locale: 'id-ID',
  htmlLang: 'id',
  tagline: {
    zh: '红线牵姻缘',
    id: 'Benang Merah Menjalin Jodoh',
  },
  parentOrg: {
    name: 'Komunitas Chinese Indonesia',
    short: 'KCI',
    city: 'Yogyakarta',
  },
  contact,
  siteUrl,
}

/**
 * Build a wa.me deep link with a prefilled message.
 *
 * Every conversion path in the mockups terminates in WhatsApp, so this is the
 * single funnel entry point. Phase 1 has no checkout; see `getPackageCta`.
 */
export function whatsappUrl(message?: string): string {
  const base = `https://wa.me/${chindo.contact.whatsappE164}`
  if (!message) return base
  return `${base}?text=${encodeURIComponent(message)}`
}

export function instagramUrl(): string {
  return `https://instagram.com/${chindo.contact.instagram}`
}
