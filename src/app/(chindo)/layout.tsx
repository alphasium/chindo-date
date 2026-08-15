import type { Metadata } from 'next'
import { Fraunces, Plus_Jakarta_Sans } from 'next/font/google'

import { chindo } from '@/brands/chindo'
import './styles.css'

/*
 * Font substitutes for the mockups' Calibri / Cambria / Georgia (see styles.css).
 *
 * next/font downloads these at build time and serves them from our own origin —
 * per Next.js docs, "No requests are sent to Google by the browser." That matters
 * here for both performance on Indonesian mobile and for not leaking visitor IPs
 * to a third party on a site that will later handle sensitive personal data.
 *
 * Pairing matches what the client already chose in reference/SMI_Prototype.html.
 */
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
 * Per-page indexing control, and the reason it exists separately from robots.ts.
 *
 * RFC 9309 §2.3 requires robots.txt to live at the TOP-LEVEL path of the authority:
 * https://example.github.io/robots.txt. A project Pages site is served from a
 * subpath, so the /<repo>/robots.txt this app emits is never fetched by a crawler,
 * and §2.3.1.3 says that when robots.txt returns 4xx the crawler "MAY access any
 * resources on the server". A subpath deploy is therefore fully crawlable no matter
 * what robots.ts says.
 *
 * A robots meta tag is path-independent, so it is what actually holds. Indexing
 * stays opt-in via the same flag, so there is one switch, not two.
 */
const allowIndexing = process.env.NEXT_PUBLIC_ALLOW_INDEXING === 'true'

export const metadata: Metadata = {
  metadataBase: new URL(chindo.siteUrl),
  robots: allowIndexing ? { index: true, follow: true } : { index: false, follow: false },
  title: {
    default: `${chindo.name} — ${chindo.tagline.id}`,
    template: `%s — ${chindo.name}`,
  },
  description:
    'Layanan perjodohan terkurasi untuk komunitas Tionghoa-Indonesia, di bawah naungan ' +
    `${chindo.parentOrg.name} (${chindo.parentOrg.short}). Setiap profil diverifikasi, ` +
    'setiap perkenalan didampingi.',
  openGraph: {
    type: 'website',
    locale: chindo.locale.replace('-', '_'),
    siteName: chindo.name,
    url: chindo.siteUrl,
  },
  alternates: {
    canonical: '/',
  },
}

export default function ChindoLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={chindo.htmlLang} className={`${fraunces.variable} ${jakarta.variable}`}>
      <body>{children}</body>
    </html>
  )
}
