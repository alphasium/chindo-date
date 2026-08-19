import { formatMembershipDate, type MembershipSummary } from '@/lib/membership'

/**
 * The three status cards from the client's member portal mockup.
 *
 * Every number here is computed from the membership row and its entitlement ledger at render
 * time (ADR-0013). Nothing is read from a stored total, and nothing depends on a scheduled
 * job having run.
 *
 * ONE CARD IS DELIBERATELY INCOMPLETE. The mockup's "Sisa Jatah Perkenalan" carries a second
 * line, "1 sedang berjalan", which counts introductions currently in flight. That needs the
 * `introductions` collection, which is Stage 4. The line is left out rather than filled with
 * a plausible number.
 */

type CardProps = {
  label: string
  value: string
  sub?: string | null
}

function StatusCard({ label, value, sub }: CardProps) {
  return (
    <div className="bg-cream p-5">
      <p className="font-body text-[13px] tracking-[0.08em] text-ink-soft uppercase">{label}</p>
      <p className="mt-1 font-display text-xl text-maroon">{value}</p>
      {sub ? <p className="mt-1 font-body text-sm text-ink-soft">{sub}</p> : null}
    </div>
  )
}

export function MembershipCards({ summary }: { summary: MembershipSummary | null }) {
  if (!summary) {
    return (
      <section className="mt-8">
        <h2 className="font-display text-xl text-maroon">Keanggotaan</h2>
        <p className="mt-2 font-body text-sm leading-relaxed text-ink-soft">
          Belum ada paket aktif. Hubungi tim Chindo Date untuk mengaktifkan keanggotaan —
          paket, sisa jatah perkenalan dan jaminan akan tampil di sini setelah aktif.
        </p>
      </section>
    )
  }

  const { membership, package: pkg, quota, guaranteeDaysLeft } = summary
  const expiry = formatMembershipDate(membership.expiresAt)
  const packageName = pkg ? `${pkg.namePinyin} ${pkg.nameZh}` : 'Paket tidak ditemukan'

  return (
    <section className="mt-8">
      <h2 className="sr-only">Keanggotaan</h2>
      <div className="grid gap-px overflow-hidden rounded-sm border border-line bg-line sm:grid-cols-3">
        <StatusCard
          label="Paket Aktif"
          value={packageName}
          sub={expiry ? `Berakhir ${expiry}` : null}
        />
        <StatusCard
          label="Sisa Jatah Perkenalan"
          value={`${quota.remaining} dari ${quota.granted}`}
        />
        <StatusCard
          label={
            membership.guaranteeDays
              ? `Jaminan Match ${membership.guaranteeDays} Hari`
              : 'Jaminan Match'
          }
          // A lapsed countdown is not "Aktif". Reporting it as expired is the honest state,
          // and the refund terms behind it are still with the client (open question 6).
          value={
            guaranteeDaysLeft === null ? 'Tidak termasuk' : guaranteeDaysLeft > 0 ? 'Aktif' : 'Berakhir'
          }
          sub={
            guaranteeDaysLeft !== null && guaranteeDaysLeft > 0
              ? `${guaranteeDaysLeft} hari tersisa`
              : null
          }
        />
      </div>
    </section>
  )
}
