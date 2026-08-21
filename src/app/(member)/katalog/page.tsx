import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'

import { InterestButton } from '../ActionButtons'
import { CatalogCard } from '@/components/CatalogCard'
import { Logo } from '@/components/Brand'
import { interestCapacity } from '@/lib/introduction'
import { activeMembership } from '@/lib/membership'
import { getMember } from '@/lib/session'
import configPromise from '@/payload.config'

export const metadata: Metadata = { title: 'Katalog Jodoh' }

/** One screen of cards. Paging arrives with search and filtering, which is not this stage. */
const PAGE_SIZE = 48

/**
 * The Katalog Jodoh, behind the member login. Stage 2 of the phase 2 plan.
 *
 * WHAT KEEPS THIS PRIVATE IS NOT THIS FILE. The query runs with `overrideAccess: false` and
 * the member's own session, so the collection's read rule decides what comes back — the
 * same rule that governs the REST API, GraphQL and the admin panel (ADR-0012, ADR-0014).
 * The redirect below is for the person, not for the data.
 *
 * A member whose membership has lapsed still reaches this page and sees what an anonymous
 * visitor sees, plus an explanation. Silently showing them an empty grid would read as a
 * broken page rather than an expired one.
 */
export default async function CatalogPage() {
  const member = await getMember()
  if (!member) redirect('/masuk')

  const payload = await getPayload({ config: await configPromise })

  const [membership, capacity, profiles] = await Promise.all([
    activeMembership(payload, member.id),
    interestCapacity(payload, member.id),
    payload.find({
      collection: 'catalog-profiles',
      sort: 'order',
      limit: PAGE_SIZE,
      depth: 0,
      overrideAccess: false,
      user: member,
      /*
       * A lapsed member falls back to the public rule, which can be "nothing" — and a
       * refusal throws rather than returning an empty list (payload/dist/auth/
       * executeAccess.js). This page explains the lapse; it should not 500 because of it.
       */
      disableErrors: true,
    }),
  ])

  const cards = profiles.docs
  const demoCount = cards.filter((card) => card.isDemo).length

  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <header className="mb-10 flex items-center justify-between">
        <Logo className="h-10 w-auto" />
        <Link href="/portal" className="text-[13px] text-ink-soft underline hover:text-maroon">
          Kembali ke portal
        </Link>
      </header>

      <h1 className="text-3xl">Katalog Jodoh</h1>

      {membership ? (
        <>
          <p className="mt-3 max-w-2xl text-sm text-ink-soft">
            Profil ditampilkan anonim dengan kode member dan siluet. Ajukan minat pada profil
            yang cocok — tim kami yang menghubungkan, dan kontak hanya ditukar bila kedua pihak
            setuju.
          </p>
          <p className="mt-2 text-[13px] text-ink-soft">
            Sisa jatah perkenalan: {capacity.remaining}
            {capacity.inFlight > 0 ? ` · ${capacity.inFlight} sedang diproses` : ''} ·{' '}
            <Link href="/perkenalan" className="text-maroon underline">
              Perkenalan Saya
            </Link>
          </p>
        </>
      ) : (
        <p className="border-gold bg-cream-alt mt-6 max-w-2xl border-l-2 p-4 text-sm text-ink-soft">
          Keanggotaanmu sedang tidak aktif, jadi katalog lengkap belum terbuka.{' '}
          <Link href="/portal" className="text-maroon underline">
            Lihat status keanggotaan
          </Link>
          .
        </p>
      )}

      {demoCount > 0 ? (
        <p className="mt-3 text-[13px] text-ink-soft">
          {demoCount === cards.length
            ? 'Semua kartu di bawah adalah data contoh.'
            : `${demoCount} kartu di bawah adalah data contoh.`}
        </p>
      ) : null}

      {cards.length > 0 ? (
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((profile) => (
            <CatalogCard
              key={profile.id}
              profile={profile}
              /*
               * A demo card has no member behind it, so there is nobody to introduce and
               * nobody to consent — the collection refuses it, and offering the button
               * anyway would be an invitation to a refusal (ADR-0015).
               */
              footer={
                profile.isDemo ? (
                  <p className="mt-4 text-[12px] text-ink-soft">Data contoh — bukan member.</p>
                ) : (
                  <InterestButton cardId={profile.id} disabledReason={capacity.refusal} />
                )
              }
            />
          ))}
        </div>
      ) : (
        <p className="mt-10 text-sm text-ink-soft">
          Belum ada profil yang bisa ditampilkan. Tim kami sedang menyiapkan katalog.
        </p>
      )}
    </main>
  )
}
