import { APIError, type Access } from 'payload'

import { isMember, isStaff } from '@/access'
import { PUBLICATION } from '@/lib/catalog'
import {
  CONSENT_FIELD,
  DECISION,
  IN_FLIGHT_STATES,
  INTRODUCTION_ERASURE_CONTEXT,
  ORIGIN,
  STATE,
  TRANSITION_ONLY_FIELDS,
  checkCriteria,
  interestCapacity,
  isLegalTransition,
  isTerminal,
  legalMovesFrom,
  sideOf,
  type Decision,
  type IntroductionData,
  type IntroductionState,
  type Party,
} from '@/lib/introduction'
import { activeMembership, relationId } from '@/lib/membership'
import type { CatalogProfile, Introduction, Member } from '@/payload-types'

/**
 * What happens when an introduction is created or moved. The rules are in
 * `src/lib/introduction.ts`; this is what enforces them (ADR-0015).
 *
 * Split out of the collection for the same reason `catalogCard.ts` is split out of
 * `CatalogProfiles.ts`: the collection file should read as a description of the data, and
 * the routine that decides whether a disclosure may happen deserves to be read on its own.
 *
 * Everything here runs inside the caller's transaction — `req` is threaded through every
 * call — so a failure anywhere rolls the whole move back. A half-applied exchange would
 * mean one member holding the other's phone number with no record that it happened.
 */

/** Payload's request object, as the hooks receive it. */
type Req = Parameters<Access>[0]['req']

/**
 * A refusal a member is allowed to read.
 *
 * Most refusals in this file are written for whoever is reading the log: they carry ids and
 * say which invariant broke. Those must never reach a member's screen — an id is a joinable
 * identifier and the wording is not their language. The ones a member can legitimately
 * trigger by using the site normally carry a second message, tagged here, and the server
 * action shows that one and only that one.
 */
export const MEMBER_FACING = 'memberFacing'

function refuse(internal: string, memberFacing: string, status = 400): never {
  throw new APIError(`[INTRO] ${internal}`, status, { [MEMBER_FACING]: memberFacing })
}

/**
 * A row names two different people.
 *
 * Only the "different" half is checkable here. `beforeValidate` runs before the hook that
 * resolves the candidate from their catalogue card, so at this point a member-raised
 * interest legitimately has no candidate yet; `onCreate` is where both being present is
 * established, field by field, with a message naming the missing one.
 *
 * Neither relationship is marked `required` on the collection, deliberately: a required
 * relationship column is NOT NULL, Payload's foreign keys are `ON DELETE SET NULL`, and the
 * combination makes deleting a member fail at the database instead of cascading — which is
 * exactly what `memberships.member_id` does today (design item 5). A row that has outlived
 * one of its parties is the correct end state of an erasure.
 */
export function assertDistinctParties(
  data: IntroductionData,
  originalDoc: IntroductionData | undefined,
): void {
  const member = relationId((data.member ?? originalDoc?.member) as never)
  const candidate = relationId((data.candidate ?? originalDoc?.candidate) as never)

  if (member != null && candidate != null && member === candidate) {
    throw new APIError('[INTRO] A member cannot be introduced to themselves.', 400)
  }
}

/** Fields a member is never allowed to send, on create or on update. */
const MEMBER_WRITABLE_ON_CREATE = new Set(['candidateCard'])

function changedKeys(data: IntroductionData, originalDoc: IntroductionData | undefined): string[] {
  return Object.keys(data).filter((key) => {
    const before = originalDoc?.[key]
    const after = data[key]
    if (before === after) return false
    // Groups arrive as objects; compare by value so re-sending an unchanged group is not an
    // edit. Relationships are compared by id for the same reason.
    return JSON.stringify(normalise(before)) !== JSON.stringify(normalise(after))
  })
}

/**
 * Compare by value, ignoring key order and relationship shape.
 *
 * Field-level `beforeValidate` merges the stored document into the incoming data before this
 * hook sees it, so `data` and `originalDoc` hold equal objects that may serialise
 * differently — a different key order, or a relationship as `{ id: 3 }` on one side and `3`
 * on the other. Either would read as an edit and refuse a member their own consent.
 */
function normalise(value: unknown): unknown {
  if (value == null) return null
  if (Array.isArray(value)) return value.map(normalise)
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    if ('id' in record) return record.id
    return Object.keys(record)
      .sort()
      .reduce<Record<string, unknown>>((sorted, key) => {
        sorted[key] = normalise(record[key])
        return sorted
      }, {})
  }
  return value
}

/** The card a member must have to take part at all, or a reason they cannot. */
async function liveCardFor(
  req: Parameters<Access>[0]['req'],
  memberId: number | string,
): Promise<{ card: CatalogProfile } | { refusal: string }> {
  const result = await req.payload.find({
    collection: 'catalog-profiles',
    where: { member: { equals: memberId } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })

  const card = result.docs[0]
  if (!card) {
    return {
      refusal:
        `member=${memberId} has no catalogue card, so there is nothing to show the other ` +
        `side. Record their catalogue consent first.`,
    }
  }
  if (card.publication !== PUBLICATION.live) {
    return {
      refusal:
        `member=${memberId} has a catalogue card that is not live (${card.publication}). ` +
        `Consent, verification and an active membership all have to hold before an ` +
        `introduction can be made.`,
    }
  }

  return { card }
}

export async function onCreate(data: IntroductionData, req: Req): Promise<IntroductionData> {
  const actingMember = isMember(req.user) ? req.user : null

  if (actingMember) {
    /*
     * A member's request is rebuilt from scratch, keeping only the card they clicked.
     *
     * Discarded rather than refused, and that is the one place in this file where silence is
     * right: a Server Action is reachable by direct POST, so anything else in the payload is
     * a forged request rather than a person making a mistake, and it is owed no explanation.
     * Rebuilding also means the guard cannot be defeated by a field added to this collection
     * later and forgotten in a deny-list.
     *
     * It cannot be a check on what arrived, either. Field-level `beforeValidate` runs before
     * this hook and fills every `defaultValue` in
     * (payload/dist/fields/hooks/beforeValidate/promise.js:8-13), so by now `data` always
     * carries `state`, `origin` and both consent groups whatever the caller sent.
     */
    for (const key of Object.keys(data)) {
      if (!MEMBER_WRITABLE_ON_CREATE.has(key)) delete data[key]
    }

    data.member = actingMember.id
    data.origin = ORIGIN.memberInterest
    data.state = STATE.raised
    // Raising your own interest IS consenting. Recording it as a decision rather than
    // inferring it later keeps one rule — "contact moves when two decisions say setuju".
    data.memberConsent = { decision: DECISION.agreed, decidedAt: new Date().toISOString() }
    data.candidateConsent = { decision: DECISION.pending }
  } else {
    data.state = STATE.raised
    data.origin = data.origin ?? ORIGIN.matchmakerRecommendation
    data.memberConsent = data.memberConsent ?? { decision: DECISION.pending }
    data.candidateConsent = data.candidateConsent ?? { decision: DECISION.pending }
    if (!data.matchmaker && isStaff(req.user)) data.matchmaker = req.user?.id
  }

  const memberId = relationId(data.member as never)
  if (memberId == null) {
    throw new APIError('[INTRO] An introduction needs a member it is for.', 400)
  }

  // The candidate comes from the card, not from a member id. A member cannot read
  // `catalog-profiles.member`, so the card is the only handle they have on the other side —
  // and resolving it here means the two can never disagree.
  const candidateCardId = relationId(data.candidateCard as never)
  if (candidateCardId == null) {
    throw new APIError('[INTRO] An introduction needs the catalogue card of the candidate.', 400)
  }

  const candidateCard = await req.payload.findByID({
    collection: 'catalog-profiles',
    id: candidateCardId,
    depth: 0,
    overrideAccess: true,
    req,
  })

  if (candidateCard.isDemo || candidateCard.member == null) {
    refuse(
      `card=${candidateCardId} is a demo card and has no member behind it`,
      'Kartu ini adalah data contoh, bukan member sungguhan, jadi perkenalan belum bisa diajukan.',
    )
  }

  const candidateId = relationId(candidateCard.member as never)
  if (candidateId === memberId) {
    throw new APIError('[INTRO] A member cannot be introduced to themselves.', 400)
  }

  data.candidate = candidateId ?? undefined

  // Both sides need a live card: it is what each of them is shown of the other before
  // contact moves, and ADR-0014 only lets a card go live once consent, verification, an
  // active account and a live membership all hold — the same four conditions that ought to
  // hold before anybody is introduced.
  const candidateCheck = await liveCardFor(req, candidateId!)
  if ('refusal' in candidateCheck) {
    refuse(
      candidateCheck.refusal,
      'Profil ini sedang tidak tersedia untuk perkenalan baru. Coba profil lain.',
    )
  }
  const memberCheck = await liveCardFor(req, memberId)
  if ('refusal' in memberCheck) {
    refuse(
      memberCheck.refusal,
      'Profilmu belum tayang di Katalog Jodoh, jadi belum ada yang bisa ditunjukkan ke ' +
        'pihak lain. Hubungi tim kami untuk melengkapinya.',
    )
  }
  data.memberCard = memberCheck.card.id
  data.candidateCard = candidateCheck.card.id

  const duplicate = await req.payload.find({
    collection: 'introductions',
    where: {
      and: [
        { state: { in: [...IN_FLIGHT_STATES, STATE.running] } },
        {
          or: [
            { and: [{ member: { equals: memberId } }, { candidate: { equals: candidateId } }] },
            { and: [{ member: { equals: candidateId } }, { candidate: { equals: memberId } }] },
          ],
        },
      ],
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })

  if (duplicate.totalDocs > 0) {
    refuse(
      `member=${memberId} and member=${candidateId} already have introduction=` +
        `${duplicate.docs[0].id} in progress`,
      'Perkenalan dengan profil ini sudah berjalan. Cek halaman Perkenalan Saya.',
    )
  }

  const capacity = await interestCapacity(req.payload, memberId, { req })
  if (capacity.refusal) {
    refuse(
      `member=${memberId} cannot raise another introduction: remaining=${capacity.remaining} ` +
        `inFlight=${capacity.inFlight}`,
      capacity.refusal,
    )
  }

  data.raisedAt = data.raisedAt ?? new Date().toISOString()

  if (data.member == null || data.candidate == null) {
    // Unreachable through the checks above; asserted anyway because the two relationships
    // are not `required` on the collection, so nothing further down would catch a null.
    throw new APIError(
      `[INTRO] Refusing to create an introduction with member=${data.member} ` +
        `candidate=${data.candidate}.`,
      500,
    )
  }

  req.payload.logger.info(
    `[INTRO] Raised origin=${data.origin} member=${memberId} candidate=${candidateId} ` +
      `remaining=${capacity.remaining} inFlight=${capacity.inFlight}`,
  )

  return data
}

export async function onUpdate(
  data: IntroductionData,
  originalDoc: IntroductionData,
  req: Req,
): Promise<IntroductionData> {
  /*
   * Erasure runs past every guard below, deliberately and from exactly one caller — the
   * `beforeDelete` hook on `members`. It clears contact snapshots on introductions that are
   * already closed, and those fields are transition-only for everybody else.
   */
  if (req.context?.[INTRODUCTION_ERASURE_CONTEXT]) return data

  const actingMember = isMember(req.user) ? req.user : null
  const currentState = originalDoc.state as IntroductionState

  if (actingMember) {
    // Stamps their own answer as part of refusing everything else.
    restrictMemberWrite(data, originalDoc, actingMember.id, req)
  } else {
    /*
     * Staff, or an unauthenticated caller with `overrideAccess` — a migration or a script.
     * `recordedBy` is filled only for the first, because that field means "a staff member
     * typed this in on somebody's behalf" and a script is nobody.
     */
    stampConsentTimes(data, originalDoc, isStaff(req.user) ? (req.user?.id ?? null) : null)
  }

  // Two moves are functions of the consents rather than decisions anybody makes twice.
  const memberDecision = decisionOf(data, originalDoc, 'member')
  const candidateDecision = decisionOf(data, originalDoc, 'candidate')

  if (
    (memberDecision === DECISION.declined || candidateDecision === DECISION.declined) &&
    !isTerminal(currentState)
  ) {
    data.state = STATE.declined
  } else if (
    memberDecision === DECISION.agreed &&
    candidateDecision === DECISION.agreed &&
    currentState === STATE.awaitingConsent
  ) {
    data.state = STATE.approved
  }

  const nextState = (data.state as IntroductionState) ?? currentState
  if (nextState === currentState) {
    guardTransitionOnlyFields(data, originalDoc)
    return data
  }

  if (!isLegalTransition(currentState, nextState)) {
    throw new APIError(
      `[INTRO] ${currentState} cannot move to ${nextState}. Legal moves from ${currentState}: ` +
        `${legalMovesFrom(currentState)}.`,
      400,
    )
  }

  if (nextState === STATE.awaitingConsent) await onPutToParties(data, originalDoc, req)
  if (nextState === STATE.approved) assertBothAgreed(data, originalDoc)
  if (nextState === STATE.running) await onExchange(data, originalDoc, req)
  if (isTerminal(nextState)) data.closedAt = data.closedAt ?? new Date().toISOString()

  req.payload.logger.info(
    `[INTRO] introduction=${originalDoc.id} ${currentState} -> ${nextState} ` +
      `by=${req.user?.collection ?? 'system'}:${req.user?.id ?? '-'}`,
  )

  return data
}

function decisionOf(
  data: IntroductionData,
  originalDoc: IntroductionData,
  side: Party,
): Decision | undefined {
  const key = CONSENT_FIELD[side]
  const incoming = data[key] as { decision?: Decision } | undefined
  const existing = originalDoc[key] as { decision?: Decision } | undefined
  return incoming?.decision ?? existing?.decision
}

/**
 * A member may change one thing: their own answer.
 *
 * Refused rather than silently dropped, for the reason CatalogProfiles gives — a change that
 * vanishes with no explanation gets tried again.
 */
function restrictMemberWrite(
  data: IntroductionData,
  originalDoc: IntroductionData,
  memberId: number | string,
  req: Req,
): void {
  const side = sideOf(originalDoc, memberId)
  if (!side) {
    // The access rule already limits the rows; reaching this means the row changed hands.
    throw new APIError('[INTRO] You are not a party to this introduction.', 403)
  }

  const ownConsent = CONSENT_FIELD[side]
  const changed = changedKeys(data, originalDoc)
  const disallowed = changed.filter((key) => key !== ownConsent)

  if (disallowed.length > 0) {
    throw new APIError(
      `[INTRO] A member may only record their own answer here. Refused changes to: ` +
        `${disallowed.join(', ')}.`,
      403,
    )
  }

  const incoming = data[ownConsent] as { decision?: Decision } | undefined
  const existing = (originalDoc[ownConsent] as { decision?: Decision } | undefined)?.decision

  /*
   * Nothing to record. Field-level `beforeValidate` merges the stored document into the
   * incoming data, so every member update arrives carrying their existing answer — treating
   * that as an attempt to change it would refuse every write, including the one this
   * function exists to allow.
   */
  if (!incoming?.decision || incoming.decision === existing) return

  if (incoming.decision === DECISION.pending) {
    refuse(
      `introduction=${originalDoc.id} member=${memberId} tried to reset their answer to pending`,
      'Jawaban tidak bisa dikembalikan ke "menunggu". Hubungi tim kami bila keliru.',
    )
  }

  if (existing && existing !== DECISION.pending) {
    refuse(
      `introduction=${originalDoc.id} member=${memberId} tried to change a recorded consent ` +
        `from ${existing} to ${incoming.decision}`,
      `Jawabanmu sudah tercatat sebagai "${existing}" dan tidak bisa diubah sendiri. ` +
        `Hubungi tim kami bila keliru.`,
    )
  }

  // Members answer for themselves, so `recordedBy` stays empty — that field means "a staff
  // member typed this in on their behalf".
  data[ownConsent] = { decision: incoming.decision, decidedAt: new Date().toISOString() }

  req.payload.logger.info(
    `[INTRO] introduction=${originalDoc.id} consent side=${side} decision=${incoming.decision} ` +
      `by=member:${memberId}`,
  )
}

/** Whoever recorded an answer, and when — filled here so no caller can backdate a consent. */
function stampConsentTimes(
  data: IntroductionData,
  originalDoc: IntroductionData,
  staffId: number | string | null,
): void {
  for (const side of ['member', 'candidate'] as Party[]) {
    const key = CONSENT_FIELD[side]
    const incoming = data[key] as
      | { decision?: Decision; decidedAt?: string; recordedBy?: unknown }
      | undefined
    if (!incoming?.decision) continue

    const existing = (originalDoc[key] as { decision?: Decision } | undefined)?.decision
    if (existing === incoming.decision) continue
    if (incoming.decision === DECISION.pending) continue

    incoming.decidedAt = new Date().toISOString()
    if (staffId != null) incoming.recordedBy = staffId
  }
}

/** Nobody hand-writes the record OF a transition. The transition writes it. */
function guardTransitionOnlyFields(data: IntroductionData, originalDoc: IntroductionData): void {
  const edited = changedKeys(data, originalDoc).filter((key) =>
    (TRANSITION_ONLY_FIELDS as readonly string[]).includes(key),
  )
  if (edited.length === 0) return

  throw new APIError(
    `[INTRO] ${edited.join(', ')} record what the system did and cannot be written by hand. ` +
      `Move the status instead.`,
    400,
  )
}

/**
 * Putting an introduction to the two parties.
 *
 * This is the "rekomendasi" the 90-day guarantee is about, so it is the moment the criteria
 * are snapshotted — and the moment a rationale becomes mandatory. Without one there is
 * nothing to answer a claim with.
 */
async function onPutToParties(
  data: IntroductionData,
  originalDoc: IntroductionData,
  req: Req,
): Promise<void> {
  const rationale =
    (data.match as { rationale?: string } | undefined)?.rationale ??
    (originalDoc.match as { rationale?: string } | undefined)?.rationale

  if (!rationale || rationale.trim() === '') {
    throw new APIError(
      '[INTRO] Tulis alasan kecocokan sebelum perkenalan diajukan ke kedua pihak. Alasan ' +
        'inilah yang menjawab klaim Jaminan 90 Hari.',
      400,
    )
  }

  const memberId = relationId((data.member ?? originalDoc.member) as never)
  const candidateId = relationId((data.candidate ?? originalDoc.candidate) as never)
  if (memberId == null || candidateId == null) {
    throw new APIError('[INTRO] Both parties must be set before the introduction is put out.', 500)
  }

  const [member, candidate] = await Promise.all([
    req.payload.findByID({
      collection: 'members',
      id: memberId,
      depth: 0,
      overrideAccess: true,
      req,
    }),
    req.payload.findByID({
      collection: 'members',
      id: candidateId,
      depth: 0,
      overrideAccess: true,
      req,
    }),
  ])

  const check = checkCriteria(member as Member, candidate as Member)

  data.match = {
    ...(originalDoc.match as object | undefined),
    ...check,
    rationale,
    assessedAt: new Date().toISOString(),
  }

  req.payload.logger.info(
    `[INTRO] introduction=${originalDoc.id} assessed member=${memberId} candidate=${candidateId} ` +
      `age=${check.ageMet} city=${check.cityMet} goal=${check.goalMet} ` +
      `meetsStatedCriteria=${check.meetsStatedCriteria}`,
  )
}

/**
 * Both sides said yes.
 *
 * Checked on the way into `disetujui` and again on the way into `berjalan`. The first is
 * where it can actually be got wrong — the state moves there by itself when both consents
 * land, but staff can also set it by hand, and by hand is how an introduction would reach
 * "approved" with nobody having agreed. The second check costs one comparison and guards
 * the write that actually discloses a phone number.
 */
function assertBothAgreed(data: IntroductionData, originalDoc: IntroductionData): void {
  const memberDecision = decisionOf(data, originalDoc, 'member')
  const candidateDecision = decisionOf(data, originalDoc, 'candidate')

  if (memberDecision === DECISION.agreed && candidateDecision === DECISION.agreed) return

  refuse(
    `introduction=${originalDoc.id} cannot be approved with member=${memberDecision} ` +
      `candidate=${candidateDecision}`,
    `Kontak hanya ditukar bila kedua pihak setuju. Saat ini member=` +
      `${memberDecision ?? DECISION.pending} kandidat=${candidateDecision ?? DECISION.pending}.`,
  )
}

/**
 * The exchange. The only place personal data moves between two members.
 *
 * Everything it needs is checked first and the write is one object, so a half-exchange —
 * one side holding the other's number while the other holds nothing — cannot happen.
 */
async function onExchange(
  data: IntroductionData,
  originalDoc: IntroductionData,
  req: Req,
): Promise<void> {
  assertBothAgreed(data, originalDoc)

  if (originalDoc.sharedAt) {
    throw new APIError(
      `[INTRO] introduction=${originalDoc.id} already exchanged contact at ` +
        `${originalDoc.sharedAt}. There is no second exchange.`,
      400,
    )
  }

  const memberId = relationId((data.member ?? originalDoc.member) as never)
  const candidateId = relationId((data.candidate ?? originalDoc.candidate) as never)
  if (memberId == null || candidateId == null) {
    throw new APIError('[INTRO] Both parties must be set before contact is exchanged.', 500)
  }

  const capacity = await interestCapacity(req.payload, memberId, { req })
  if (capacity.remaining <= 0) {
    throw new APIError(
      `[INTRO] member=${memberId} has no introduction quota left (remaining=` +
        `${capacity.remaining}). Grant or extend a membership before exchanging contact.`,
      400,
    )
  }

  const [member, candidate] = await Promise.all([
    req.payload.findByID({
      collection: 'members',
      id: memberId,
      depth: 0,
      overrideAccess: true,
      req,
    }),
    req.payload.findByID({
      collection: 'members',
      id: candidateId,
      depth: 0,
      overrideAccess: true,
      req,
    }),
  ])

  // Each side receives the OTHER side's details. Getting this the wrong way round would hand
  // each of them their own number and tell them it was the match's.
  data.contactForMember = { name: contactName(candidate), whatsapp: candidate.whatsapp }
  data.contactForCandidate = { name: contactName(member), whatsapp: member.whatsapp }
  data.sharedAt = new Date().toISOString()

  // No names, no numbers — ids only (compliance/data-protection.md).
  req.payload.logger.info(
    `[INTRO] introduction=${originalDoc.id} contact exchanged member=${memberId} ` +
      `candidate=${candidateId} remainingBefore=${capacity.remaining}`,
  )
}

function contactName(member: Member): string {
  return member.honorific ? `${member.honorific} ${member.fullName}` : member.fullName
}

/**
 * Spend the unit, in the same transaction as the state change.
 *
 * Idempotent by querying the ledger for an event already naming this introduction, so a
 * retried request cannot charge twice — the same guard membership activation uses.
 */
async function consumeQuota(doc: Introduction, req: Req): Promise<void> {
  const memberId = relationId(doc.member as never)
  if (memberId == null) {
    throw new APIError(`[INTRO] introduction=${doc.id} has no member; refusing to spend quota.`, 500)
  }

  const already = await req.payload.count({
    collection: 'entitlement-events',
    where: {
      and: [{ introduction: { equals: doc.id } }, { type: { equals: 'consumed' } }],
    },
    overrideAccess: true,
    req,
  })

  if (already.totalDocs > 0) {
    req.payload.logger.info(
      `[INTRO] introduction=${doc.id} already consumed quota; no second ledger entry.`,
    )
    return
  }

  const membership = await activeMembership(req.payload, memberId, { req })

  if (!membership) {
    // Reached only if the membership lapsed between the check in `onExchange` and here.
    // Throwing rolls the exchange back rather than releasing contact details for free.
    throw new APIError(
      `[INTRO] introduction=${doc.id} member=${memberId} has no active membership at the ` +
        `moment of exchange; rolling back.`,
      400,
    )
  }

  await req.payload.create({
    collection: 'entitlement-events',
    data: {
      member: memberId,
      membership: membership.id,
      introduction: doc.id,
      type: 'consumed',
      delta: -1,
      reason: `Kontak ditukar pada perkenalan #${doc.id}`,
      actor: req.user?.collection === 'users' ? req.user.id : undefined,
      occurredAt: new Date().toISOString(),
    },
    overrideAccess: true,
    req,
  })

  req.payload.logger.info(
    `[INTRO] introduction=${doc.id} consumed 1 unit member=${memberId} ` +
      `membership=${membership.id}`,
  )
}

/**
 * What happens once a move has actually been written.
 *
 * Both effects belong after the write rather than before it: the ledger row and the log row
 * name the introduction by id, and on a create there is no id until the insert lands. They
 * still share the transaction, so a failure in either rolls the move back.
 */
export async function onStateChanged(
  doc: Record<string, unknown>,
  from: IntroductionState | null,
  req: Req,
): Promise<void> {
  const row = doc as unknown as Introduction
  const to = row.state as IntroductionState

  if (to === STATE.running && from !== STATE.running) {
    await consumeQuota(row, req)
  }

  if (from !== to) {
    await appendEvent(row, from, to, req)
  }
}

/** Every move, on the record. Written here so it cannot be forgotten at a call site. */
async function appendEvent(
  doc: Introduction,
  from: IntroductionState | null,
  to: IntroductionState,
  req: Req,
): Promise<void> {
  const memberId = relationId(doc.member as never)
  const candidateId = relationId(doc.candidate as never)

  if (memberId == null || candidateId == null) {
    // Both are `required` on the collection, so this is a malformed row rather than a case
    // to log around. Throwing rolls the transition back instead of recording a history entry
    // that points at nobody.
    throw new APIError(
      `[INTRO] introduction=${doc.id} moved to ${to} with member=${memberId} ` +
        `candidate=${candidateId}; refusing to write a history row that names neither.`,
      500,
    )
  }

  await req.payload.create({
    collection: 'introduction-events',
    data: {
      introduction: doc.id,
      member: memberId,
      candidate: candidateId,
      fromState: from ?? undefined,
      toState: to,
      staffActor: req.user?.collection === 'users' ? req.user.id : undefined,
      memberActor: req.user?.collection === 'members' ? req.user.id : undefined,
      occurredAt: new Date().toISOString(),
    },
    overrideAccess: true,
    req,
  })
}
