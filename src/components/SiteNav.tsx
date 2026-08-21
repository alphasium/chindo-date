import { Logo } from '@/components/Brand'
import { ButtonLink } from '@/components/Button'
import { getConsultationCta } from '@/lib/cta'

const LINKS = [
  { href: '#cara-kerja', label: 'Cara Kerja' },
  { href: '#katalog', label: 'Katalog Jodoh' },
  { href: '#paket', label: 'Paket' },
  { href: '#stories', label: 'Success Stories' },
  { href: '#faq', label: 'FAQ' },
]

export function SiteNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-cream/95 backdrop-blur">
      <div className="mx-auto flex max-w-content items-center justify-between px-6 py-4 md:px-10">
        <a href="#top" className="flex items-center">
          {/* Above the fold on every page, so it is the one image worth loading eagerly. */}
          <Logo className="h-10 w-auto md:h-12" priority />
        </a>

        <nav aria-label="Navigasi utama" className="hidden items-center gap-8 text-sm text-ink-soft md:flex">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="hover:text-maroon">
              {l.label}
            </a>
          ))}
        </nav>

        <ButtonLink
          cta={getConsultationCta('Konsultasi via WhatsApp')}
          className="hidden md:inline-flex"
        />
        <ButtonLink
          cta={getConsultationCta('Konsultasi')}
          className="md:hidden !px-4 !py-2 text-[13px]"
        />
      </div>
    </header>
  )
}
