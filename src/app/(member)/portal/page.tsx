import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { LogoutButton } from './LogoutButton'
import { Wordmark } from '@/components/Brand'
import { ageFrom, memberLabel } from '@/lib/member'
import { getMember } from '@/lib/session'

export const metadata: Metadata = { title: 'Portal Member' }

const VERIFICATION_LABEL: Record<string, string> = {
  belum: 'Belum diverifikasi',
  menunggu_wawancara: 'Menunggu wawancara',
  terverifikasi: 'Terverifikasi',
}

/**
 * The member's own page.
 *
 * Stage 1 shows only what a member record actually holds. The package, the remaining
 * introductions and the guarantee countdown in the client's mockup all come from the
 * membership record, which is not designed yet — so they are absent rather than filled
 * with plausible-looking numbers.
 */
export default async function PortalPage() {
  const member = await getMember()

  // The real protection is the collection's access rule; this redirect is for the person,
  // not for the data (ADR-0012).
  if (!member) redirect('/masuk')

  const age = ageFrom(member.birthDate)

  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <header className="mb-10 flex items-center justify-between">
        <Wordmark />
        <LogoutButton />
      </header>

      <h1 className="text-3xl">Halo, {memberLabel(member.honorific, member.displayName)}</h1>

      <dl className="mt-8 grid gap-px overflow-hidden rounded-sm border border-line bg-line sm:grid-cols-2">
        <div className="bg-cream p-5">
          <dt className="font-body text-[13px] tracking-[0.08em] text-ink-soft uppercase">
            Kode Member
          </dt>
          <dd className="mt-1 font-display text-xl text-maroon">{member.code}</dd>
        </div>
        <div className="bg-cream p-5">
          <dt className="font-body text-[13px] tracking-[0.08em] text-ink-soft uppercase">
            Verifikasi
          </dt>
          <dd className="mt-1 font-display text-xl text-maroon">
            {VERIFICATION_LABEL[member.verification] ?? member.verification}
          </dd>
        </div>
        <div className="bg-cream p-5">
          <dt className="font-body text-[13px] tracking-[0.08em] text-ink-soft uppercase">
            Domisili
          </dt>
          <dd className="mt-1 font-display text-xl text-maroon">{member.city}</dd>
        </div>
        <div className="bg-cream p-5">
          <dt className="font-body text-[13px] tracking-[0.08em] text-ink-soft uppercase">
            Usia
          </dt>
          <dd className="mt-1 font-display text-xl text-maroon">
            {age === null ? '—' : `${age} tahun`}
          </dd>
        </div>
      </dl>

      <p className="mt-8 font-body text-sm leading-relaxed text-ink-soft">
        Paket, sisa jatah perkenalan dan jaminan 90 hari akan tampil di sini setelah data
        keanggotaan tersedia.
      </p>
    </main>
  )
}
