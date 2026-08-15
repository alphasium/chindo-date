/**
 * Section shell and heading, matching the mockups' `.section` rhythm
 * (max-w-6xl / 72rem, 80px vertical padding, kicker + serif heading + lede).
 */

export function Section({
  id,
  children,
  tone = 'default',
  className = '',
}: {
  id?: string
  children: React.ReactNode
  tone?: 'default' | 'alt' | 'maroon' | 'maroonDark'
  className?: string
}) {
  const tones = {
    default: '',
    alt: 'bg-cream-alt',
    maroon: 'bg-maroon text-cream-alt',
    maroonDark: 'bg-maroon-dark text-cream-alt',
  } as const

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
