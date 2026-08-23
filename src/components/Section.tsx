/**
 * Section shell and heading, matching the mockups' `.section` rhythm
 * (max-w-6xl / 72rem, 80px vertical padding, kicker + serif heading + lede).
 */

/**
 * What a section does to the page background.
 *
 * `gold` paints nothing: the page-wide gold field defined in `(chindo)/styles.css` shows
 * through. It is the default because the client asked for gold to carry the surface
 * ("background emas", docs/client/feedback-log.md 2026-08-18), so cream is now the
 * exception used to break a long run of it rather than the base.
 *
 * Which section gets which tone is set in code, in the TONES map in
 * `src/blocks/RenderBlocks.tsx`, and is deliberately NOT a CMS field — decided with Alvin
 * on 2026-08-23. Every tone has a contrast consequence for the text on it, so it is not a
 * choice that should be editable by whoever is writing copy that day.
 *
 * Known gap, unrelated to the tone chosen: `--color-line` reaches only 1.39:1 against the
 * gold field, so a border alone is not a WCAG 1.4.11 (3:1) boundary for a UI component.
 * That was already true on cream (1.32:1) before the field existed. Form inputs are the
 * case that matters; fixing them is a separate change, not a side effect of the palette.
 */
export type SectionTone = 'gold' | 'cream' | 'maroon' | 'maroonDark'

export function Section({
  id,
  children,
  tone = 'gold',
  className = '',
}: {
  id?: string
  children: React.ReactNode
  tone?: SectionTone
  className?: string
}) {
  const tones: Record<SectionTone, string> = {
    gold: '',
    cream: 'bg-cream',
    maroon: 'bg-maroon text-cream-alt',
    maroonDark: 'bg-maroon-dark text-cream-alt',
  }

  return (
    <section id={id} className={`${tones[tone]} ${className}`.trim()}>
      <div className="mx-auto max-w-content px-6 py-20 md:px-10">{children}</div>
    </section>
  )
}

export function SectionHead({
  kicker,
  heading,
  intro,
  align = 'left',
  onDark = false,
}: {
  kicker?: string | null
  heading: string
  intro?: string | null
  align?: 'left' | 'center'
  onDark?: boolean
}) {
  const alignment = align === 'center' ? 'mx-auto text-center' : ''
  return (
    <div className={`max-w-2xl ${alignment}`.trim()}>
      {kicker ? (
        <p
          className={`text-[13px] font-semibold tracking-[0.18em] uppercase ${
            onDark ? 'text-gold-light' : 'text-gold-dark'
          }`}
        >
          {kicker}
        </p>
      ) : null}
      <h2 className={`mt-3 text-3xl md:text-4xl ${onDark ? 'text-cream' : ''}`.trim()}>
        {heading}
      </h2>
      {intro ? (
        <p
          className={`mt-3 text-sm leading-relaxed ${onDark ? 'text-cream-alt/80' : 'text-ink-soft'}`}
        >
          {intro}
        </p>
      ) : null}
    </div>
  )
}
