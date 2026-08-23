import Link from 'next/link'

import type { Page } from '@/payload-types'

import { chindo, instagramUrl, whatsappUrl } from '@/brands/chindo'

const NAV_COLUMNS = [
  {
    heading: 'Layanan',
    links: [
      { href: '#cara-kerja', label: 'Cara Kerja' },
      { href: '#katalog', label: 'Katalog Jodoh' },
      { href: '#paket', label: 'Paket Membership' },
      { href: '#faq', label: 'FAQ' },
    ],
  },
  {
    heading: 'Komunitas',
    links: [
      { href: '#kenapa', label: 'Kenapa Chindo Date' },
      { href: '#keamanan', label: 'Keamanan & Verifikasi' },
      { href: '#stories', label: 'Success Stories' },
    ],
  },
]

/**
 * `legalPages` contains only PUBLISHED pages — the query in the page component
 * filters on that. A link is therefore never rendered for a legal document that
 * does not yet have real text, which is why the column can come back empty.
 */
export function SiteFooter({ legalPages }: { legalPages: Pick<Page, 'title' | 'slug'>[] }) {
  const year = new Date().getFullYear()

  return (
    /* `/60`, not the `/50` this was: composited over --color-ink the lighter value reaches
       only 4.40:1, under the 4.5:1 AA minimum for 12px text. Caught by the rendered
       contrast check in scripts/a11y.mjs, which axe misses because Tailwind compiles the
       opacity suffix to a color-mix() that axe does not resolve. */
    <footer className="bg-ink text-cream-alt">
      <div className="mx-auto max-w-content px-6 py-16 md:px-10">
        <div className="grid gap-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <span className="font-display text-lg text-cream">
              {chindo.wordmark[0]} {chindo.wordmark[1]}
            </span>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-cream-alt/70">
              Platform matchmaking untuk Chinese Indonesian yang ingin menemukan hubungan
              serius dan bermakna, di bawah naungan {chindo.parentOrg.name} (
              {chindo.parentOrg.short}).
            </p>
            <p className="mt-4 text-sm text-gold-light/80">
              {chindo.tagline.zh} · {chindo.tagline.id}
            </p>
          </div>

          {NAV_COLUMNS.map((col) => (
            <div key={col.heading}>
              <h2 className="text-xs tracking-[0.16em] uppercase text-gold-light/80">
                {col.heading}
              </h2>
              <ul className="mt-4 space-y-2 text-sm text-cream-alt/70">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <a href={l.href} className="hover:text-cream">
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div>
            <h2 className="text-xs tracking-[0.16em] uppercase text-gold-light/80">
              Hubungi Kami
            </h2>
            <ul className="mt-4 space-y-2 text-sm text-cream-alt/70">
              <li>
                <a
                  href={whatsappUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-cream"
                >
                  WhatsApp {chindo.contact.whatsappDisplay}
                </a>
              </li>
              <li>
                <a
                  href={instagramUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-cream"
                >
                  @{chindo.contact.instagram}
                </a>
              </li>
              <li>
                <a href={`mailto:${chindo.contact.email}`} className="hover:text-cream">
                  {chindo.contact.email}
                </a>
              </li>
              <li>{chindo.parentOrg.city}, Indonesia</li>
            </ul>

            {legalPages.length > 0 ? (
              <>
                <h2 className="mt-8 text-xs tracking-[0.16em] uppercase text-gold-light/80">
                  Legal
                </h2>
                <ul className="mt-4 space-y-2 text-sm text-cream-alt/70">
                  {legalPages.map((p) => (
                    <li key={p.slug}>
                      <Link href={`/${p.slug}`} className="hover:text-cream">
                        {p.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-4 border-t border-white/10 pt-6 text-xs text-cream-alt/60 md:flex-row md:justify-between">
          <p>
            © {year} {chindo.name} · by {chindo.parentOrg.name} ({chindo.parentOrg.short}),{' '}
            {chindo.parentOrg.city}.
          </p>
          <p>{chindo.tagline.id}</p>
        </div>
      </div>
    </footer>
  )
}
