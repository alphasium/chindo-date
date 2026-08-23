import Image from 'next/image'

import logoHorizontal from '@/assets/brand/logo-horizontal.png'
import logoStacked from '@/assets/brand/logo-stacked.png'
import { chindo } from '@/brands/chindo'

/**
 * The client's own logo, supplied 2026-08-21. Two lockups, both from them:
 *
 *   horizontal — 囍 in a gold quatrefoil, then CHINDO DATE. For a navigation bar.
 *   stacked    — interlocking rose and gold hearts above the wordmark. For a wide space.
 *
 * The originals are in `reference/brand/` untouched, as `reference/` requires. What ships
 * is processed: their near-white studio background is keyed to transparency so the mark can
 * sit on cream, and each is trimmed and resized. The recipe is recorded in
 * docs/client/mockup-deviations.md so it can be re-run when they send a vector source.
 *
 * ONLY FOR LIGHT SURFACES. The wordmark is dark red and gold, which disappears on maroon or
 * ink. Use `Wordmark` there — it is still the brand on dark backgrounds, and still the
 * fallback if this image fails to load.
 *
 * Statically imported rather than served from `public/`, so the intrinsic dimensions come
 * with it (no layout shift) and the emitted URL carries the base path — a bare `/brand.png`
 * would 404 on the GitHub Pages subpath.
 */
export function Logo({
  variant = 'horizontal',
  className = 'h-11 w-auto',
  priority = false,
}: {
  variant?: 'horizontal' | 'stacked'
  className?: string
  /** Set on the one above the fold. Everything else should lazy-load. */
  priority?: boolean
}) {
  return (
    <Image
      src={variant === 'horizontal' ? logoHorizontal : logoStacked}
      // The brand name only. The tagline inside the artwork is decorative here — reading it
      // aloud as part of a navigation link would be noise.
      alt={chindo.name}
      className={className}
      priority={priority}
    />
  )
}

/**
 * The wordmark as text.
 *
 * Still used on dark surfaces, where the supplied logo's dark-red wordmark would vanish,
 * and anywhere the brand has to inherit the surrounding type rather than sit as an image.
 */
export function Wordmark({ onDark = false }: { onDark?: boolean }) {
  const [first, second] = chindo.wordmark
  return (
    <span
      className={`font-display text-xl tracking-wide ${onDark ? 'text-cream' : 'text-maroon'}`}
    >
      {/*
        `gold-dark`, not `gold`, on light backgrounds. --color-gold (#b08d57) on cream is
        2.89:1 — below the 4.5:1 WCAG AA minimum for text this size. The public nav hid the
        problem from axe by sitting on a semi-transparent background, which axe reports as
        "incomplete" rather than as a violation; the member pages have an opaque background
        and failed immediately.

        --color-gold-dark was darkened to #6e5330 on 2026-08-23 for the gold field: the
        previous #8c6b3d cleared cream at 4.59:1 but only reached 3.42:1 on the field's
        brightest bloom, so this wordmark would have failed the moment the surface stopped
        being near-white. It now measures 5.92:1 on --color-gold-field and 4.99:1 on
        --color-gold-light.
      */}
      {first} <span className={onDark ? 'text-gold-light' : 'text-gold-dark'}>{second}</span>
    </span>
  )
}

/**
 * Anonymous silhouette used across the catalog, matching the mockups' privacy
 * stance: public material is a member code and a silhouette, never a photo.
 */
export function Silhouette({
  className = 'h-16 w-16',
  tone = 'maroon',
}: {
  className?: string
  tone?: 'maroon' | 'maroonDark'
}) {
  const fill = tone === 'maroon' ? 'var(--color-maroon)' : 'var(--color-maroon-dark)'
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      <circle cx="50" cy="36" r="18" fill={fill} />
      <path d="M18 90c2-24 16-38 32-38s30 14 32 38z" fill={fill} />
    </svg>
  )
}
