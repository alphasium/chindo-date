import { APIError, type Payload, type PayloadRequest } from 'payload'

import { CATALOG_SYNC_CONTEXT, PUBLICATION, SNAPSHOT_FIELDS, type Publication } from '@/lib/catalog'
import { activeMembership, relationId } from '@/lib/membership'
import type { CatalogProfile, Member } from '@/payload-types'

/**
 * Keeping a member's catalogue card in step with the member (ADR-0014).
 *
 * THIS FUNCTION IS THE ONLY THING THAT PUTS A REAL PERSON IN THE CATALOGUE. Everything
 * about who is listed is decided here, in one place, on purpose: one function can be read
 * end to end and audited, and a rule spread over eleven call sites cannot.
 *
 * It is called from `afterChange` on `members` and on `memberships`, and it runs inside the
 * caller's transaction (`req` is passed through). That matters in both directions:
 *
 *   - a membership activated in the same request is visible to the read below, so the card
 *     goes up on the request that paid for it rather than the next one;
 *   - a failure here rolls the member's save back, so a withdrawal of consent can never
 *     half-apply and leave a card standing.
 *
 * It is idempotent. Every call recomputes the whole answer from the member record and
 * writes only when something actually differs, so a save that changed a phone number does
 * not churn the catalogue.
 */

/** The four conditions, all of which must hold, from ADR-0014 §8. */
type Eligibility = {
  eligible: boolean
  /** Why not, for the log line. Empty when eligible. */
  reasons: string[]
}

function eligibilityOf(member: Member, hasActiveMembership: boolean): Eligibility {
  const reasons: string[] = []

  const consent = member.catalogConsent
  if (!consent?.granted) reasons.push('no-consent')
  if (consent?.withdrawnAt) reasons.push('consent-withdrawn')
  if (member.accountStatus !== 'active') reasons.push(`account-${member.accountStatus}`)
  // Their own copy promises "Setiap profil diverifikasi", and every card in the mockup
  // carries a Verified mark. An unverified member is not a card.
  if (member.verification !== 'terverifikasi') reasons.push(`verification-${member.verification}`)
  if (!hasActiveMembership) reasons.push('no-active-membership')

  return { eligible: reasons.length === 0, reasons }
}

/** The card's fields as they should be, given the member and their membership. */
function snapshotOf(member: Member, code: string, visibleUntil: string | null) {
  return {
    code,
    honorific: member.honorific ?? null,
    birthDate: member.birthDate ?? null,
    city: member.city ?? null,
    profession: member.profile?.occupation ?? null,
    relationshipGoal: member.profile?.relationshipGoal ?? null,
    verified: member.verification === 'terverifikasi',
    visibleUntil,
    isDemo: false,
    member: member.id,
    publication: PUBLICATION.live,
  }
}

/** A tombstone: the row survives so its code cannot be reused, the person does not. */
function clearedSnapshot(member: Member, code: string, publication: Publication) {
  const cleared: Record<string, null> = {}
  for (const field of SNAPSHOT_FIELDS) cleared[field] = null

  return {
    ...cleared,
    code,
    isDemo: false,
    member: member.id,
    publication,
  }
}

/** True when the stored card already says exactly what it should. */
function matches(card: CatalogProfile, desired: Record<string, unknown>): boolean {
  return Object.entries(desired).every(([key, value]) => {
    const current = (card as unknown as Record<string, unknown>)[key]

    // Relationships arrive populated or as an id depending on depth; compare identities.
    if (key === 'member') return relationId(current as never) === value

    // Dates round-trip through Postgres as ISO strings that may differ in precision.
    if (key === 'birthDate' || key === 'visibleUntil') {
      if (current == null || value == null) return current == null && value == null
      return new Date(current as string).getTime() === new Date(value as string).getTime()
    }

    return (current ?? null) === (value ?? null)
  })
}

/**
 * Recompute one member's catalogue card. Safe to call on every save.
 *
 * Returns the card id when one exists afterwards, or null when the member has never had a
 * card and is not eligible for one — the common case, and the one that writes nothing.
 */
export async function syncCatalogCard(
  payload: Payload,
  memberId: number | string,
  { req }: { req?: PayloadRequest } = {},
): Promise<number | string | null> {
  const member = (await payload.findByID({
    collection: 'members',
    id: memberId,
    depth: 0,
    overrideAccess: true,
    req,
  })) as Member

  /*
   * A member always has a code — `beforeValidate` on the collection assigns one on create.
   * Reaching this without one means the row was written around that hook, and a card keyed
   * on an empty public identifier is worse than no card.
   */
  if (!member.code) {
    throw new APIError(
      `[CATALOG] member=${memberId} has no member code; refusing to build a catalogue card.`,
      500,
    )
  }
  const code = member.code

  const membership = await activeMembership(payload, memberId, { req })
  const { eligible, reasons } = eligibilityOf(member, membership !== null)

  const existing = await payload.find({
    collection: 'catalog-profiles',
    where: { member: { equals: memberId } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })
  const card = existing.docs[0] ?? null

  // Never listed, still not eligible: nothing to do, and no row to create. Most saves land
  // here — a member who has not consented never gets a catalogue row at all.
  if (!eligible && !card) {
    payload.logger.info(
      `[CATALOG] member=${memberId} not listed (${reasons.join(', ')}); no card exists.`,
    )
    return null
  }

  if (!eligible && card) {
    /*
     * Withdrawing consent is different in kind from becoming ineligible. Consent gone means
     * the personal data goes with it; a lapsed membership or a paused account is a card that
     * is not on show but is expected back, so its snapshot is kept and `visibleUntil` does
     * the hiding. Either way the row stops being readable.
     */
    const consentGone = member.catalogConsent?.withdrawnAt != null || !member.catalogConsent?.granted
    const desired = consentGone
      ? clearedSnapshot(member, code, PUBLICATION.withdrawn)
      : {
          ...snapshotOf(member, code, membership?.expiresAt ?? null),
          publication: PUBLICATION.draft,
        }

    if (matches(card, desired)) return card.id

    payload.logger.info(
      `[CATALOG] Taking card=${card.id} down for member=${memberId} ` +
        `(${reasons.join(', ')}), ${consentGone ? 'clearing its data' : 'keeping its snapshot'}.`,
    )

    const updated = await payload.update({
      collection: 'catalog-profiles',
      id: card.id,
      data: desired,
      depth: 0,
      overrideAccess: true,
      req,
      context: { [CATALOG_SYNC_CONTEXT]: true },
    })
    return updated.id
  }

  const desired = snapshotOf(member, code, membership?.expiresAt ?? null)

  if (card && matches(card, desired)) return card.id

  if (card) {
    payload.logger.info(
      `[CATALOG] Refreshing card=${card.id} for member=${memberId}, ` +
        `visibleUntil=${desired.visibleUntil ?? 'unset'}.`,
    )
    const updated = await payload.update({
      collection: 'catalog-profiles',
      id: card.id,
      data: desired,
      depth: 0,
      overrideAccess: true,
      req,
      context: { [CATALOG_SYNC_CONTEXT]: true },
    })
    return updated.id
  }

  payload.logger.info(
    `[CATALOG] Listing member=${memberId} for the first time, ` +
      `visibleUntil=${desired.visibleUntil ?? 'unset'}.`,
  )
  const created = await payload.create({
    collection: 'catalog-profiles',
    // `order` is required and means "where in the grid"; new cards go last. Staff reorder
    // demo cards by hand, and a member card has no editorial position to defend.
    data: { ...desired, order: 0 },
    depth: 0,
    overrideAccess: true,
    req,
    context: { [CATALOG_SYNC_CONTEXT]: true },
  })
  return created.id
}
