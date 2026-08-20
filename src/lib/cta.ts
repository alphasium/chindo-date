import type { Bundle, Package } from '@/payload-types'

import { chindo, whatsappUrl } from '@/brands/chindo'
import { formatRupiah } from '@/lib/money'

export type Cta = {
  href: string
  label: string
  /** Opens off-site; the renderer adds target/rel accordingly. */
  external: boolean
}

/**
 * The single place that decides where a "buy" action goes.
 *
 * Phase 1 has no checkout — payment is handled directly by the client, and every
 * conversion path in the mockups ends in a WhatsApp conversation with an admin. So
 * these all resolve to a wa.me deep link with the package prefilled, which is both
 * what the mockups do and what the business actually does today.
 *
 * When a payment provider is chosen, change these two functions to return
 * `/checkout/${pkg.slug}` and nothing else in the UI has to move. Do not scatter
 * wa.me links through components — that is the thing this exists to prevent.
 */

export function getPackageCta(pkg: Package, label = 'Pilih Paket'): Cta {
  const price = formatRupiah(pkg.priceMember)
  return {
    href: whatsappUrl(
      `Halo ${chindo.name}, saya tertarik dengan paket ${pkg.namePinyin} ` +
        `(${pkg.durationMonths} bulan, ${price}). Boleh dibantu prosesnya?`,
    ),
    label,
    external: true,
  }
}

export function getBundleCta(bundle: Bundle, label = 'Pilih Paket Gerbang'): Cta {
  return {
    href: whatsappUrl(
      `Halo ${chindo.name}, saya tertarik dengan ${bundle.name} ` +
        `(${formatRupiah(bundle.price)}). Boleh dibantu prosesnya?`,
    ),
    label,
    external: true,
  }
}

/** General enquiry — hero, footer and closing CTA. */
export function getConsultationCta(label: string): Cta {
  return {
    href: whatsappUrl(
      `Halo ${chindo.name}, saya ingin konsultasi awal mengenai layanan perjodohan.`,
    ),
    label,
    external: true,
  }
}

/**
 * Getting from the public page to the full catalogue.
 *
 * Two answers, because there are two builds. A server deploy sends people to the member
 * login. The GitHub Pages export has no server and no login — `scripts/build-static.sh`
 * stashes the whole `(member)` route group — so on that build a `/masuk` link would be a
 * 404, and the honest path is the WhatsApp conversation the business already runs on.
 *
 * The check belongs here rather than in a component, for the same reason the rest of this
 * file exists: one place decides where an action goes.
 */
export function getCatalogAccessCta(label = 'Masuk untuk Melihat Semua'): Cta {
  if (process.env.STATIC_EXPORT === 'true') {
    return {
      href: whatsappUrl(
        `Halo ${chindo.name}, saya ingin melihat Katalog Jodoh lengkap. ` +
          `Bagaimana cara menjadi member?`,
      ),
      label: 'Tanya Cara Menjadi Member',
      external: true,
    }
  }

  return { href: '/masuk', label, external: false }
}

/**
 * Expressing interest in a specific catalog profile.
 *
 * Phase 1 only ever called this with demo profiles. From Stage 2 a signed-in member sees
 * real cards here too; the destination is still WhatsApp until Stage 4 replaces it with a
 * recorded introduction request.
 */
export function getProfileInterestCta(code: string, label = 'Ajukan Minat'): Cta {
  return {
    href: whatsappUrl(
      `Halo ${chindo.name}, saya ingin mengajukan minat pada profil ${code}.`,
    ),
    label,
    external: true,
  }
}
