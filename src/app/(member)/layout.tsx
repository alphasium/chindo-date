import type { Metadata } from 'next'
import { Fraunces, Plus_Jakarta_Sans } from 'next/font/google'

import { chindo } from '@/brands/chindo'
// The palette and type scale live in one file (ADR-0003). Importing the public site's
// stylesheet here keeps the member area on the same tokens rather than starting a second
// definition that drifts.
import '../(chindo)/styles.css'

const fraunces = Fraunces({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-fraunces',
  fallback: ['Georgia', 'Times New Roman', 'serif'],
})

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-jakarta',
  fallback: ['Calibri', 'Candara', 'Segoe UI', 'system-ui', 'sans-serif'],
})

/*
 * The member area is never indexed, and unlike the public site this is not a flag.
 *
 * Every page here is either a login form or personal data behind one. There is no
 * NEXT_PUBLIC_ALLOW_INDEXING check because there is no deployment where indexing these is
 * correct — a switch would only be a way to get it wrong.
 */
export const metadata: Metadata = {
  metadataBase: new URL(chindo.siteUrl),
  robots: { index: false, follow: false },
  title: {
    default: `Portal Member — ${chindo.name}`,
    template: `%s — ${chindo.name}`,
  },
}

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={chindo.htmlLang} className={`${fraunces.variable} ${jakarta.variable}`}>
      {/*
        No background class: the member area sits on the same page-wide gold field as the
        public site, painted on `html` in `(chindo)/styles.css`. Overriding it here would
        put members on a different surface from the site they just logged in from.

        This used to be `bg-cream`, chosen because the wordmark's gold-dark cleared AA on
        cream (4.59:1) but not on cream-alt (4.21:1). That constraint has not gone away —
        it moved. gold-dark was darkened to #6e5330 in the same change as the field, so the
        wordmark now measures 5.92:1 on the field base and 4.99:1 on its brightest point.
        The background is still a contrast decision here, not only a visual one.
      */}
      <body>{children}</body>
    </html>
  )
}
