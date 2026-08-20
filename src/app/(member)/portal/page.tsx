import type { Metadata } from 'next'
import Link from 'next/link'
import { getPayload } from 'payload'
import { redirect } from 'next/navigation'

import { LogoutButton } from './LogoutButton'
import { MembershipCards } from './MembershipCards'
import { Wordmark } from '@/components/Brand'
import { ageFrom, memberLabel } from '@/lib/member'
import { membershipSummary } from '@/lib/membership'
import { getMember } from '@/lib/session'
import configPromise from '@/payload.config'

export const metadata: Metadata = { title: 'Portal Member' }

const VERIFICATION_LABEL: Record<string, string> = {
  belum: 'Belum diverifikasi',
  menunggu_wawancara: 'Menunggu wawancara',
  terverifikasi: 'Terverifikasi',
}

/**
 * The member's own page.
 *
 * Reads run through Payload's local API in-process, with the member's own session, which is
 * lane 1 of ADR-0012 — no HTTP hop, and the collection access rules are still the gate.
 *
 * The membership cards are computed from the entitlement ledger on every render (ADR-0013).
 * The one line still missing from the client's mockup is "1 sedang berjalan", which counts
 * introductions in flight and needs Stage 4.
 */
export default async function PortalPage() {
  const member = await getMember()

  // The real protection is the collection's access rule; this redirect is for the person,
  // not for the data (ADR-0012).
  if (!member) redirect('/masuk')

  const payload = await getPayload({ config: await configPromise })
  const summary = await membershipSummary(payload, member.id)
  const age = ageFrom(member.birthDate)

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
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

      <MembershipCards summary={summary} />

      <p className="mt-10">
        <Link
          href="/katalog"
          className="border-gold text-maroon hover:bg-cream-alt inline-block border px-5 py-2.5 text-[13px] tracking-[0.08em] uppercase"
        >
          Buka Katalog Jodoh
        </Link>
      </p>
    </main>
  )
}
