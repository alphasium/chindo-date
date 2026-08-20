import type { Payload, PayloadRequest, Where } from 'payload'

import { ageFrom } from '@/lib/member'
import { activeMembership, eventsFor, quotaFromEvents, relationId } from '@/lib/membership'
import type { Introduction, Member } from '@/payload-types'

/**
 * The vocabulary and the rules of an introduction, in one place (ADR-0015).
 *
 * The collection, the pages, the seed and the tests all have to mean the same strings by
 * these names. A typo in any one of them turns a consent check into a comparison that is
 * quietly always false, which is the failure mode this file exists to remove.
 */

/**
 * Where an introduction came from.
 *
 * Both produce the same record. Which happened decides only one thing: whether the served
 * member's consent is already recorded at creation, because raising your own interest IS
 * consenting.
 */
export const ORIGIN = {
  /** The member clicked "Ajukan Minat" on a catalogue card. */
  memberInterest: 'minat_member',
  /** A matchmaker put this candidate to the member — the mockup's "Rekomendasi Untukmu". */
  matchmakerRecommendation: 'rekomendasi_matchmaker',
} as const

export type Origin = (typeof ORIGIN)[keyof typeof ORIGIN]

/**
 * The seven states, evidenced one by one in ADR-0015.
 *
 * `approved` is separate from `running` on purpose: it is the last moment before personal
 * data moves and quota is spent, and the client's own copy says the exchange is
 * "difasilitasi admin".
 */
export const STATE = {
  /** Raised. Nobody has been asked yet. */
  raised: 'diajukan',
  /** Put to the parties. Waiting on at least one answer. */
  awaitingConsent: 'menunggu_persetujuan',
  /** Both said yes. Contact has NOT been released. */
  approved: 'disetujui',
  /** Contact released, introduction running. The portal's "1 sedang berjalan". */
  running: 'berjalan',
  /** Closed out after follow-up. */
  closed: 'selesai',
  /** One side declined. */
  declined: 'ditolak',
  /** Staff stopped it, or a party left the service. */
  cancelled: 'dibatalkan',
} as const

export type IntroductionState = (typeof STATE)[keyof typeof STATE]

/** A party's answer. `pending` is a real value, not the absence of one — see below. */
export const DECISION = {
  pending: 'menunggu',
  agreed: 'setuju',
  declined: 'tolak',
} as const

export type Decision = (typeof DECISION)[keyof typeof DECISION]

/**
 * Which state may follow which.
 *
 * A table rather than a chain of `if`s so that the machine can be read in one glance and
 * tested by iterating it. Every legal edge appears exactly once; anything absent is refused
 * by the collection, over REST and GraphQL as well as in the admin panel.
 */
export const LEGAL_TRANSITIONS: Readonly<Record<IntroductionState, readonly IntroductionState[]>> = {
  [STATE.raised]: [STATE.awaitingConsent, STATE.declined, STATE.cancelled],
  [STATE.awaitingConsent]: [STATE.approved, STATE.declined, STATE.cancelled],
  [STATE.approved]: [STATE.running, STATE.declined, STATE.cancelled],
  // Contact has already been handed over. There is no path back to a state where it had not.
  [STATE.running]: [STATE.closed, STATE.cancelled],
  [STATE.closed]: [],
  [STATE.declined]: [],
  [STATE.cancelled]: [],
} as const

/**
 * States in which an introduction has not yet cost a unit of quota but is going to.
 *
 * `berjalan` is deliberately absent. Its unit was spent at the exchange, so the ledger's
 * `remaining` already reflects it; counting it here as well would subtract it twice and
 * refuse a member an introduction they can afford.
 */
export const IN_FLIGHT_STATES: readonly IntroductionState[] = [
  STATE.raised,
  STATE.awaitingConsent,
  STATE.approved,
] as const

/** Terminal states. Nothing moves out of these. */
export const CLOSED_STATES: readonly IntroductionState[] = [
  STATE.closed,
  STATE.declined,
  STATE.cancelled,
] as const

/**
 * Set on `req.context` when a member is being erased.
 *
 * The only escape hatch past the guards below, and it exists for one caller: the
 * `beforeDelete` hook on `members`, which has to clear contact snapshots on introductions
 * that are already closed — rows whose transition-only fields nothing else may touch.
 * Erasing somebody's data is not a state transition and should not have to pretend to be
 * one.
 */
export const INTRODUCTION_ERASURE_CONTEXT = 'introductionErasure'

/**
 * Fields only the transition routine may write.
 *
 * Each is the record OF a transition, so writing one by hand means claiming something
 * happened without it having happened. The collection refuses hand edits to these.
 */
export const TRANSITION_ONLY_FIELDS = [
  'state',
  'sharedAt',
  'contactForMember',
  'contactForCandidate',
  'closedAt',
] as const

export function isLegalTransition(from: IntroductionState, to: IntroductionState): boolean {
  return LEGAL_TRANSITIONS[from]?.includes(to) ?? false
}

/**
 * Which consent group belongs to which side. The hooks, the field rules and the pages all
 * need this mapping, and a fourth copy of it is a fourth chance to read the wrong one.
 */
export const CONSENT_FIELD = { member: 'memberConsent', candidate: 'candidateConsent' } as const

export type Party = keyof typeof CONSENT_FIELD

/** The document as the hooks see it: a relationship may still be a bare id. */
export type IntroductionData = Partial<Introduction> & Record<string, unknown>

/**
 * Which side of this introduction the caller is on, or null.
 *
 * Takes an unknown rather than a typed row because field access receives whatever the read
 * produced, where a relationship may be an id or a populated object.
 */
export function sideOf(doc: unknown, userId: number | string | null | undefined): Party | null {
  if (userId == null || doc == null || typeof doc !== 'object') return null
  const row = doc as IntroductionData
  if (relationId(row.member as never) === userId) return 'member'
  if (relationId(row.candidate as never) === userId) return 'candidate'
  return null
}

/**
 * Rows this member is a party to, either side.
 *
 * Returned by the access rules on both `introductions` and `introduction-events`, and used
 * by the member's own page. One definition, so "which rows are mine" cannot mean two things.
 */
export function partyWhere(memberId: number | string): Where {
  return { or: [{ member: { equals: memberId } }, { candidate: { equals: memberId } }] }
}

/** The legal moves out of a state, for an error message that says what to do instead. */
export function legalMovesFrom(state: IntroductionState): string {
  const moves = LEGAL_TRANSITIONS[state] ?? []
  return moves.length > 0 ? moves.join(', ') : 'none — this state is final'
}

/** Nothing moves out of a terminal state. */
export function isTerminal(state: IntroductionState): boolean {
  return CLOSED_STATES.includes(state)
}

export type InterestCapacity = {
  /** Units left on the ledger. */
  remaining: number
  /** Introductions raised but not yet paid for. */
  inFlight: number
  /** What is actually available to start something new. Never negative. */
  available: number
  /** Why a new introduction cannot be raised, in the member's language. Null when it can. */
  refusal: string | null
}

/**
 * Can this member raise another introduction right now?
 *
 * Quota is spent at the exchange, not when interest is raised (ADR-0015), so the ledger
 * alone would let a member carry more introductions to the point of exchange than they can
 * pay for — and the ones that failed would fail after both people had already said yes.
 * Subtracting what is in flight is what stops that.
 */
export async function interestCapacity(
  payload: Payload,
  memberId: number | string,
  { now = new Date(), req }: { now?: Date; req?: PayloadRequest } = {},
): Promise<InterestCapacity> {
  const membership = await activeMembership(payload, memberId, { now, req })

  if (!membership) {
    return {
      remaining: 0,
      inFlight: 0,
      available: 0,
      refusal: 'Keanggotaanmu sedang tidak aktif, jadi perkenalan baru belum bisa diajukan.',
    }
  }

  const [events, inFlightResult] = await Promise.all([
    eventsFor(payload, membership.id, req),
    payload.count({
      collection: 'introductions',
      where: {
        and: [{ member: { equals: memberId } }, { state: { in: [...IN_FLIGHT_STATES] } }],
      },
      overrideAccess: true,
      req,
    }),
  ])

  const { remaining } = quotaFromEvents(events)
  const inFlight = inFlightResult.totalDocs
  const available = Math.max(0, remaining - inFlight)

  let refusal: string | null = null
  if (remaining <= 0) {
    refusal =
      'Jatah perkenalan pada paketmu sudah habis. Hubungi tim kami untuk menambah atau ' +
      'menaikkan paket.'
  } else if (available <= 0) {
    // Say which number stopped them. "You have 2 left" and "you cannot raise one" look like
    // a contradiction unless the page explains the two in-flight ones.
    refusal =
      `Kamu punya ${remaining} jatah perkenalan dan ${inFlight} sedang berjalan prosesnya, ` +
      'jadi belum ada sisa untuk mengajukan yang baru.'
  }

  return { remaining, inFlight, available, refusal }
}

/**
 * Does this candidate meet the criteria the member stated?
 *
 * Only the three structured criteria are checked, because only three are stored as criteria
 * (ADR-0015). `notes` is free text a person reads. The answer is snapshotted onto the
 * introduction at the moment it is put to the member — criteria change, and a refund
 * conversation months later cannot be settled against criteria as they read today.
 *
 * A criterion the member never stated counts as met: they did not ask for anything, so
 * nothing can fail it. That is the reading that matters for the guarantee — "sesuai kriteria"
 * cannot mean "failed a requirement nobody made".
 */
export type CriteriaCheck = {
  ageMin: number | null
  ageMax: number | null
  cities: string | null
  relationshipGoal: string | null
  ageMet: boolean
  cityMet: boolean
  goalMet: boolean
  meetsStatedCriteria: boolean
}

export function checkCriteria(
  member: Pick<Member, 'criteria'>,
  candidate: Pick<Member, 'birthDate' | 'city' | 'profile'>,
  now: Date = new Date(),
): CriteriaCheck {
  const criteria = member.criteria ?? {}
  const ageMin = criteria.ageMin ?? null
  const ageMax = criteria.ageMax ?? null

  const cityList = (criteria.cities ?? [])
    .map((row) => row?.city?.trim())
    .filter((city): city is string => Boolean(city))
  const cities = cityList.length > 0 ? cityList.join(', ') : null

  const wantedGoal = criteria.relationshipGoal ?? null

  const candidateAge = ageFrom(candidate.birthDate, now)
  const ageMet =
    (ageMin == null || (candidateAge != null && candidateAge >= ageMin)) &&
    (ageMax == null || (candidateAge != null && candidateAge <= ageMax))

  const candidateCity = candidate.city?.trim().toLowerCase() ?? ''
  const cityMet =
    cityList.length === 0 || cityList.some((city) => city.toLowerCase() === candidateCity)

  const candidateGoal = candidate.profile?.relationshipGoal ?? null
  const goalMet = wantedGoal == null || wantedGoal === candidateGoal

  return {
    ageMin,
    ageMax,
    cities,
    relationshipGoal: wantedGoal,
    ageMet,
    cityMet,
    goalMet,
    meetsStatedCriteria: ageMet && cityMet && goalMet,
  }
}
