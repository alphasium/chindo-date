import type { Bundle, Package } from '@/payload-types'

import { ButtonLink } from '@/components/Button'
import { getBundleCta, getPackageCta } from '@/lib/cta'
import { formatPerMonth, formatRupiah } from '@/lib/money'

export function PackageCard({ pkg }: { pkg: Package }) {
  const perMonth = formatPerMonth(pkg.priceMember, pkg.durationMonths)
  const cta = getPackageCta(pkg)

  return (
    <div
      className={`relative flex flex-col rounded-sm border p-6 ${
        pkg.recommended
          ? 'border-gold bg-cream shadow-[0_0_0_1px_rgba(176,141,87,.35),0_20px_45px_-25px_rgba(176,141,87,.45)]'
          : 'border-line bg-cream'
      }`}
    >
      {pkg.recommended ? (
        <span className="absolute -top-3 left-6 rounded-full bg-maroon px-3 py-1 text-[11px] tracking-wide text-cream">
          PALING DIREKOMENDASIKAN
        </span>
      ) : null}

      <p className="font-display text-2xl text-maroon">
        {pkg.nameZh} {pkg.namePinyin}
      </p>
      <p className="mt-1 text-xs tracking-wide uppercase text-gold-dark">
        {pkg.durationMonths} Bulan
        {pkg.savingsLabel ? ` · ${pkg.savingsLabel}` : ''}
      </p>
      {pkg.tagline ? <p className="mt-3 text-sm text-ink-soft">{pkg.tagline}</p> : null}

      <div className="mt-5">
        <p className="text-xs text-ink-soft">Member KCI</p>
        <p className="font-display text-2xl text-maroon">
          {formatRupiah(pkg.priceMember)}
          {perMonth ? <span className="ml-2 text-sm text-ink-soft">{perMonth}</span> : null}
        </p>
        <p className="text-xs text-ink-soft">
          Non-Member {formatRupiah(pkg.priceNonMember)}
        </p>
      </div>

      {pkg.features?.length ? (
        <ul className="mt-5 flex-1 space-y-2 text-[13px] leading-relaxed text-ink-soft">
          {pkg.features.map((f, i) => (
            <li key={f.id ?? i} className="flex gap-2">
              <span aria-hidden="true" className="text-gold">
                —
              </span>
              <span>{f.text}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <ButtonLink
        cta={cta}
        variant={pkg.recommended ? 'primary' : 'ghost'}
        className="mt-6 w-full"
      />
    </div>
  )
}

/**
 * "Paket Gerbang" strip.
 *
 * Renders the bundle price alongside the equivalent separate-purchase total when the
 * bundle is not actually cheaper, rather than repeating a "lebih hemat" claim the
 * numbers do not support. See the Bundles collection for the full explanation.
 */
export function BundleCard({
  bundle,
  separateTotal,
}: {
  bundle: Bundle
  separateTotal: number | null
}) {
  const cheaper = separateTotal !== null && bundle.price < separateTotal
  const savings = cheaper ? separateTotal - bundle.price : 0

  return (
    <div className="flex flex-col justify-between rounded-sm border border-line bg-cream p-5">
      <div>
        <p className="font-display text-lg text-maroon">{bundle.name}</p>
        <p className="mt-2 font-display text-xl text-ink">{formatRupiah(bundle.price)}</p>
        {cheaper ? (
          <p className="mt-1 text-xs text-gold-dark">Hemat {formatRupiah(savings)}</p>
        ) : null}
      </div>
      <ButtonLink cta={getBundleCta(bundle)} variant="ghost" className="mt-4 w-full" />
    </div>
  )
}
