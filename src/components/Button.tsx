import Link from 'next/link'

import type { Cta } from '@/lib/cta'

type Variant = 'primary' | 'ghost' | 'onDark'

const base =
  'inline-flex items-center justify-center rounded-sm px-6 py-3 text-sm tracking-[0.02em] ' +
  'transition-colors duration-200 font-body'

const variants: Record<Variant, string> = {
  primary: 'bg-maroon text-cream hover:bg-maroon-dark',
  ghost: 'border border-maroon text-maroon hover:bg-maroon hover:text-cream',
  onDark: 'bg-gold text-ink hover:bg-gold-dark hover:text-cream',
}

export function ButtonLink({
  cta,
  variant = 'primary',
  className = '',
}: {
  cta: Cta
  variant?: Variant
  className?: string
}) {
  const classes = `${base} ${variants[variant]} ${className}`.trim()

  // External links get rel="noopener noreferrer" — without noopener the opened page
  // can reach back through window.opener.
  if (cta.external) {
    return (
      <a href={cta.href} target="_blank" rel="noopener noreferrer" className={classes}>
        {cta.label}
      </a>
    )
  }

  return (
    <Link href={cta.href} className={classes}>
      {cta.label}
    </Link>
  )
}
