import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'

import { ConsentButtons } from '../ActionButtons'
import { Logo } from '@/components/Brand'
import { CatalogCard } from '@/components/CatalogCard'
import {
  CLOSED_STATES,
  DECISION,
  STATE,
  type Decision,
  type IntroductionState,
} from '@/lib/introduction'
import { formatMembershipDate } from '@/lib/membership'
import { getMember } from '@/lib/session'
import configPromise from '@/payload.config'
import type { CatalogProfile, Introduction } from '@/payload-types'

export const metadata: Metadata = { title: 'Perkenalan Saya' }

/** One screen of introductions. A member's quota caps this well below any paging threshold. */
const PAGE_SIZE = 50

const STATE_LABEL: Record<IntroductionState, string> = {
  [STATE.raised]: 'Diajukan — menunggu tim kami',
  [STATE.awaitingConsent]: 'Menunggu persetujuan',
  [STATE.approved]: 'Disetujui — kontak segera ditukar',
  [STATE.running]: 'Berjalan',
  [STATE.closed]: 'Selesai',
  [STATE.declined]: 'Tidak dilanjutkan',
  [STATE.cancelled]: 'Dibatalkan',
}

/**
 * "Perkenalan Saya" — the member's own introductions, from first interest to follow-up.
 *
 * WHAT KEEPS THE OTHER PERSON PRIVATE IS NOT THIS FILE. The query runs with
 * `overrideAccess: false` and the member's session, so the collection decides which rows
 * come back and the field rules decide which parts of each row are in the response at all
 * (ADR-0015). Contact details are absent from the object below until both sides agreed and
 * a matchmaker released them — this page cannot show what it was never sent.
 *
 * Until then each side sees the other as a catalogue card, which is the same anonymised
 * projection the catalogue itself serves (ADR-0014). No page in the member group reads the
 * `members` table for anybody but the person signed in.
 */
export default async function IntroductionsPage() {
  const member = await getMember()

  // The real protection is the collection's access rule; this redirect is for the person,
  // not for the data (ADR-0012).
  if (!member) redirect('/masuk')

  const payload = await getPayload({ config: await configPromise })

  /*
   * No `where`. The collection's read rule already limits this to rows the member is a
   * party to, and re-stating the filter here would be a second copy of the rule that can
   * drift from the first.
   */
  const result = await payload.find({
    collection: 'introductions',
    sort: '-raisedAt',
    limit: PAGE_SIZE,
    depth: 0,
    overrideAccess: false,
    user: member,
  })

  /*
   * Counterpart cards in one query, rather than by letting the relationship populate.
   *
   * The row carries both cards and one of them is the reader's own, which ADR-0014's rule
   * deliberately refuses them — populating in place would fail the whole request over a card
   * this page never shows. Asking only for the other side's card asks only for what that
   * rule allows.
   */
  const wanted = result.docs
    .map((introduction) => counterpartCardId(introduction, member.id))
    .filter((id): id is number => id != null)

  const cards = new Map<number, CatalogProfile>()
  if (wanted.length > 0) {
    const found = await payload.find({
      collection: 'catalog-profiles',
      where: { id: { in: wanted } },
      limit: wanted.length,
      depth: 0,
      overrideAccess: false,
      user: member,
      // A member whose own membership has lapsed falls back to the public catalogue rule,
      // which can refuse outright rather than return nothing (ADR-0014). Their introductions
      // still render; the counterpart's card is simply absent, and the card says so.
      disableErrors: true,
    })
    for (const card of found.docs) cards.set(card.id, card)
  }

  const rows = result.docs.map((introduction) => describe(introduction, member.id, cards))

  const awaitingYou = rows.filter((row) => row.awaitingYourAnswer)
  const open = rows.filter((row) => !row.awaitingYourAnswer && !row.isClosed)
  const closed = rows.filter((row) => row.isClosed)

  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <header className="mb-10 flex items-center justify-between">
        <Logo className="h-10 w-auto" />
        <Link href="/portal" className="text-[13px] text-ink-soft underline hover:text-maroon">
          Kembali ke portal
        </Link>
      </header>

      <h1 className="text-3xl">Perkenalan Saya</h1>
      <p className="mt-3 max-w-2xl text-sm text-ink-soft">
        Kontak hanya ditukar bila kedua pihak setuju. Sebelum itu, kamu dan pihak lain
        sama-sama hanya melihat kartu anonim.
      </p>

      {rows.length === 0 ? (
        <p className="mt-10 text-sm text-ink-soft">
          Belum ada perkenalan. Buka{' '}
          <Link href="/katalog" className="text-maroon underline">
            Katalog Jodoh
          </Link>{' '}
          dan ajukan minat pada profil yang cocok.
        </p>
      ) : null}

      <Group title="Menunggu jawabanmu" rows={awaitingYou} emptyNote={null} />
      <Group title="Sedang berjalan" rows={open} emptyNote={null} />
      <Group title="Sudah ditutup" rows={closed} emptyNote={null} />
    </main>
  )
}

/** The card of whoever the reader is NOT. Both fields are ids: neither is ever populated. */
function counterpartCardId(introduction: Introduction, memberId: number): number | null {
  const side = introduction.member === memberId ? 'member' : 'candidate'
  const card = side === 'member' ? introduction.candidateCard : introduction.memberCard
  return typeof card === 'number' ? card : (card?.id ?? null)
}

function Group({
  title,
  rows,
  emptyNote,
}: {
  title: string
  rows: Described[]
  emptyNote: string | null
}) {
  if (rows.length === 0) return emptyNote ? <p className="mt-6 text-sm">{emptyNote}</p> : null

  return (
    <section className="mt-12">
      <h2 className="font-body text-[13px] tracking-[0.08em] text-ink-soft uppercase">
        {title} ({rows.length})
      </h2>
      <div className="mt-5 grid gap-6 sm:grid-cols-2">
        {rows.map((row) => (
          <IntroductionCard key={row.id} row={row} />
        ))}
      </div>
    </section>
  )
}

function IntroductionCard({ row }: { row: Described }) {
  return (
    <article className="rounded-sm border border-line bg-white/60 p-5">
      <p className="font-body text-[12px] tracking-[0.08em] text-gold-dark uppercase">
        {STATE_LABEL[row.state]}
      </p>

      {row.counterpart ? (
        <div className="mt-4">
          <CatalogCard profile={row.counterpart} footer={null} />
        </div>
      ) : (
        <p className="mt-4 text-sm text-ink-soft">
          {/* The card query runs with the member's own session, so a missing card means the
              other side's profile is no longer on show — a lapsed membership, or a withdrawn
              consent. Saying so beats an empty box. */}
          Profil pihak lain sedang tidak ditampilkan.
        </p>
      )}

      {row.matchNote ? <p className="mt-4 text-[13px] text-ink-soft">{row.matchNote}</p> : null}

      {row.awaitingYourAnswer ? (
        <>
          <p className="mt-4 text-[13px]">
            Setuju berarti kami boleh menukar kontak setelah pihak lain juga setuju.
          </p>
          <ConsentButtons introductionId={row.id} />
        </>
      ) : null}

      {row.yourDecision === DECISION.agreed && !row.contact && !row.isClosed ? (
        <p className="mt-4 text-[13px] text-ink-soft">
          Kamu sudah setuju. Menunggu jawaban pihak lain.
        </p>
      ) : null}

      {row.contact ? (
        <div className="border-gold mt-4 border-l-2 bg-cream-alt p-4 text-[13px]">
          <p className="font-body tracking-[0.06em] text-ink-soft uppercase">Kontak</p>
          <p className="mt-1 text-base">{row.contact.name}</p>
          <p className="text-ink-soft">{row.contact.whatsapp}</p>
          <p className="mt-2 text-[12px] text-ink-soft">
            Ditukar {formatMembershipDate(row.sharedAt) ?? 'baru saja'} atas persetujuan kedua
            pihak.
          </p>
        </div>
      ) : null}
    </article>
  )
}

type Described = {
  id: number
  state: IntroductionState
  isClosed: boolean
  awaitingYourAnswer: boolean
  yourDecision: Decision | null
  counterpart: CatalogProfile | null
  contact: { name: string; whatsapp: string } | null
  sharedAt: string | null
  matchNote: string | null
}

/**
 * Read one row from the signed-in member's point of view.
 *
 * The row is symmetric and the screen is not: everything below turns on which side of it
 * the reader is. Doing that once, here, is what stops a component somewhere showing the
 * wrong party's card.
 */
function describe(
  introduction: Introduction,
  memberId: number,
  cards: Map<number, CatalogProfile>,
): Described {
  const side = introduction.member === memberId ? 'member' : 'candidate'
  const state = introduction.state as IntroductionState

  const consent = side === 'member' ? introduction.memberConsent : introduction.candidateConsent
  const cardId = counterpartCardId(introduction, memberId)
  const contact =
    side === 'member' ? introduction.contactForMember : introduction.contactForCandidate

  const yourDecision = (consent?.decision as Decision | undefined) ?? null
  const isClosed = CLOSED_STATES.includes(state)

  return {
    id: introduction.id,
    state,
    isClosed,
    awaitingYourAnswer:
      state === STATE.awaitingConsent && (!yourDecision || yourDecision === DECISION.pending),
    yourDecision,
    counterpart: cardId == null ? null : (cards.get(cardId) ?? null),
    contact:
      contact?.name && contact?.whatsapp
        ? { name: contact.name, whatsapp: contact.whatsapp }
        : null,
    sharedAt: introduction.sharedAt ?? null,
    matchNote: matchNote(introduction, side),
  }
}

/**
 * What the member is told about the criteria check.
 *
 * Only the served side sees it — it is their own stated criteria, and the field rule on
 * `match` already refuses it to the other party, so this is the display half of a decision
 * the collection has already made.
 *
 * No percentage. The compatibility score in the client's mockups spans seven dimensions and
 * the member record stores criteria for three, so any number here would be typed in rather
 * than computed (ADR-0015, open question 15).
 */
function matchNote(introduction: Introduction, side: 'member' | 'candidate'): string | null {
  if (side !== 'member') return null

  const match = introduction.match
  if (!match?.assessedAt) return null

  if (match.meetsStatedCriteria) return 'Sesuai dengan kriteria yang kamu tetapkan.'

  const missed = [
    match.ageMet ? null : 'usia',
    match.cityMet ? null : 'domisili',
    match.goalMet ? null : 'tujuan hubungan',
  ].filter(Boolean)

  return missed.length > 0
    ? `Di luar kriteriamu pada: ${missed.join(', ')}. Tim kami tetap merekomendasikan ini.`
    : null
}
