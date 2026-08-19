import { chindo } from '@/brands/chindo'

/**
 * The interlocking-knot mark, traced from reference/chindo-date-visual.html.
 *
 * Two-tone by design (gold outer, maroon inner), so it takes explicit token colours
 * rather than currentColor. `aria-hidden` because the adjacent wordmark already
 * carries the accessible name — announcing both would repeat it.
 */
export function KnotMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true" focusable="false">
      <path
        d="M32 50C18 42 8 34 8 22.5 8 14.5 14.5 9 21.5 9c5 0 8.5 2.6 10.5 6.2C34 11.6 37.5 9 42.5 9 49.5 9 56 14.5 56 22.5 56 34 46 42 32 50Z"
        stroke="var(--color-gold)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M32 46C21 39.5 14 33.6 14 24.4 14 18 18.8 13 25 13c3.6 0 6.3 1.7 7.9 4.3C34.7 14.7 37.4 13 41 13c6.2 0 11 5 11 11.4 0 9.2-7 15.1-18 21.6Z"
        stroke="var(--color-maroon)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <g transform="translate(32 27)" stroke="var(--color-maroon)" strokeWidth="1.6" fill="none">
        <path d="M-5 -5 L5 5 M5 -5 L-5 5" />
        <circle r="6" />
      </g>
    </svg>
  )
}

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
        and failed immediately. --color-gold-dark reaches 4.59:1 on --color-cream.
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
