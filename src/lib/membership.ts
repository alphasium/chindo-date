import type { Payload, PayloadRequest } from 'payload'

import { chindo } from '@/brands/chindo'
import type { EntitlementEvent, Membership, Package } from '@/payload-types'

/**
 * Values derived from a membership, never stored on it.
 *
 * NOTHING ABOUT "NOW" IS STORED (ADR-0013). Whether a membership is active, how many
 * introductions remain and how many guarantee days are left are all computed here, at read
 * time, from rows that only ever describe the past. The consequence worth stating: there is
 * no scheduled job that expires anybody, so there is no scheduled job that can silently stop
 * running — and no 24-hour window in which an expired member still has access.
 *
 * The opposite rule applies to the membership row itself: `expiresAt`, `guaranteeDays` and
 * `guaranteeStartedAt` ARE stored, snapshotted from the package at activation, because they
 * are terms of an agreement made on a particular day. See the header of Memberships.ts.
 */

/** Event types that add entitlement. Used to compute the "dari 3" half of "2 dari 3". */
const CREDIT_TYPES = new Set(['granted', 'carried_over', 'returned'])

const MS_PER_DAY = 1000 * 60 * 60 * 24

/**
 * Relationship fields arrive as an id at depth 0 and as a populated object at depth >= 1.
 *
 * Generic over the id type so the caller keeps Postgres's `number` rather than widening to
 * `number | string` — otherwise every call site needs a cast back to the type it started with.
 */
export function relationId<Id extends number | string, T extends { id: Id }>(
  value: Id | T | null | undefined,
): Id | null {
  if (value == null) return null
  if (typeof value === 'object') return value.id
  return value
}

/**
 * Add whole months, clamping to the last day of the target month.
 *
 * JavaScript's `setMonth` rolls 31 Jan + 1 month over into 3 March, which would hand a
 * member two extra days of membership and put a wrong end date on their card. Clamping to
 * 28 February is the answer every calendar application uses.
 */
export function addMonths(from: Date, months: number): Date {
  const result = new Date(from.getTime())
  const targetMonth = result.getMonth() + months
  const dayOfMonth = result.getDate()

  result.setDate(1)
  result.setMonth(targetMonth)

  const lastDayOfTargetMonth = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate()
  result.setDate(Math.min(dayOfMonth, lastDayOfTargetMonth))

  return result
}

/**
 * Is this membership live right now?
 *
 * Two conditions, and both matter. `status` is what a person set — paid, cancelled,
 * replaced by an upgrade. `expiresAt` is time passing, which nobody sets. A membership with
 * `status: 'aktif'` and a date in the past is expired, and there is deliberately no
 * `kedaluwarsa` status for anyone to forget to apply.
 */
export function isActive(membership: Pick<Membership, 'status' | 'expiresAt'>, now: Date = new Date()): boolean {
  if (membership.status !== 'aktif') return false
  if (!membership.expiresAt) return false

  const expires = new Date(membership.expiresAt)
  if (Number.isNaN(expires.getTime())) return false

  return now.getTime() < expires.getTime()
}

/** Whole days until a membership lapses. Negative once it has. Null when it has no end date. */
export function daysRemaining(expiresAt: string | null | undefined, now: Date = new Date()): number | null {
  if (!expiresAt) return null
  const expires = new Date(expiresAt)
  if (Number.isNaN(expires.getTime())) return null
  return Math.ceil((expires.getTime() - now.getTime()) / MS_PER_DAY)
}

/**
 * The 90-day guarantee countdown — "Jaminan Match 90 Hari — 54 hari tersisa".
 *
 * Null means there is no guarantee to count down: either the package carries none
 * (`guaranteeDays: 0`), or the clock has not been started. The clock is a separate field
 * rather than an alias for `startedAt` because "90 days from what" is still an open question
 * with the client — payment date, or the day the profile goes live after verification.
 */
export function guaranteeDaysRemaining(
  membership: Pick<Membership, 'guaranteeDays' | 'guaranteeStartedAt'>,
  now: Date = new Date(),
): number | null {
  const days = membership.guaranteeDays ?? 0
  if (days <= 0 || !membership.guaranteeStartedAt) return null

  const started = new Date(membership.guaranteeStartedAt)
  if (Number.isNaN(started.getTime())) return null

  const ends = new Date(started.getTime() + days * MS_PER_DAY)
  return Math.ceil((ends.getTime() - now.getTime()) / MS_PER_DAY)
}

export type Quota = {
  /** The "3" in "2 dari 3" — everything ever added to this membership. */
  granted: number
  /** The "2" in "2 dari 3" — the sum of every delta. */
  remaining: number
  /** How many have been spent. Kept separate so a screen never has to subtract. */
  consumed: number
}

/**
 * Fold an event list into the numbers a screen shows.
 *
 * Pure, and separate from any database call, so a test can replay a handmade event list and
 * assert the arithmetic without seeding rows. That test is the whole point of the ledger:
 * it proves the number on the card is reconstructible from the record.
 */
export function quotaFromEvents(events: Pick<EntitlementEvent, 'type' | 'delta'>[]): Quota {
  let granted = 0
  let remaining = 0

  for (const event of events) {
    const delta = event.delta ?? 0
    remaining += delta
    if (CREDIT_TYPES.has(event.type)) granted += delta
  }

  return { granted, remaining, consumed: granted - remaining }
}

/**
 * The member's live membership, or null.
 *
 * TWO ACTIVE MEMBERSHIPS IS A DATA ERROR, not a case to handle gracefully. A partial unique
 * index (`WHERE status = 'aktif'`) makes it impossible at the database level, so reaching
 * the branch below means that index is missing — which is exactly the kind of thing that
 * happens when a migration is skipped on a new host. It is logged loudly with both ids and
 * then resolved in the member's favour, because taking their portal down teaches nobody
 * anything and reading a log line is how an operator finds out.
 */
export async function activeMembership(
  payload: Payload,
  memberId: number | string,
  { now = new Date(), req }: { now?: Date; req?: PayloadRequest } = {},
): Promise<Membership | null> {
  const result = await payload.find({
    collection: 'memberships',
    where: { and: [{ member: { equals: memberId } }, { status: { equals: 'aktif' } }] },
    sort: '-expiresAt',
    limit: 10,
    depth: 1,
    overrideAccess: true,
    /*
     * Passing `req` joins the caller's transaction. It matters when this is called from a
     * membership `afterChange` hook: the row that just changed is not committed yet, so a
     * read on a different connection sees the state before the write and concludes the
     * member has no membership — which would take their catalogue card down on the very
     * request that activated it.
     */
    req,
  })

  const live = result.docs.filter((membership) => isActive(membership, now))
  if (live.length === 0) return null

  if (live.length > 1) {
    payload.logger.error(
      `[MEMBERSHIP][ERROR] member=${memberId} has ${live.length} active memberships ` +
        `(ids: ${live.map((m) => m.id).join(', ')}). The partial unique index on ` +
        `memberships(member_id) WHERE status='aktif' is missing or was never migrated. ` +
        `Falling back to the latest expiry, id=${live[0].id}.`,
    )
  }

  return live[0]
}

/**
 * Every entitlement event for one membership, oldest first. The audit trail, in order.
 *
 * `req` joins the caller's transaction, for the same reason `activeMembership()` takes one:
 * called from a hook, a read on a different connection cannot see the row the same request
 * just inserted, so a quota check would be answered from the state before the write.
 */
export async function eventsFor(
  payload: Payload,
  membershipId: number | string,
  req?: PayloadRequest,
): Promise<EntitlementEvent[]> {
  const result = await payload.find({
    collection: 'entitlement-events',
    where: { membership: { equals: membershipId } },
    sort: 'occurredAt',
    limit: 500,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return result.docs
}

export type MembershipSummary = {
  membership: Membership
  package: Package | null
  quota: Quota
  daysUntilExpiry: number | null
  guaranteeDaysLeft: number | null
}

/**
 * Everything the portal's three cards need, in one call.
 *
 * Returns null when the member has never had a membership or their last one lapsed — the
 * portal renders a "no active membership" state rather than zeros, because zero remaining
 * introductions and no membership at all are different facts.
 */
export async function membershipSummary(
  payload: Payload,
  memberId: number | string,
  now: Date = new Date(),
): Promise<MembershipSummary | null> {
  const membership = await activeMembership(payload, memberId, { now })
  if (!membership) return null

  const events = await eventsFor(payload, membership.id)

  return {
    membership,
    // depth: 1 on the query above resolves the relationship; a bare id means the package was
    // deleted out from under it, which the summary reports as null rather than crashing.
    package: typeof membership.package === 'object' ? membership.package : null,
    quota: quotaFromEvents(events),
    daysUntilExpiry: daysRemaining(membership.expiresAt, now),
    guaranteeDaysLeft: guaranteeDaysRemaining(membership, now),
  }
}

/**
 * "12 Jan 2027" — the format the client's own member card uses.
 *
 * Locale comes from the brand rather than being hardcoded, so a second brand on the same
 * codebase (ADR-0007) is not stuck with Indonesian month names.
 */
const dateFormatter = new Intl.DateTimeFormat(chindo.locale, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

export function formatMembershipDate(value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return dateFormatter.format(date)
}
