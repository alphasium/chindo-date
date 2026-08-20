import { getPayload, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { DECISION, LEGAL_TRANSITIONS, STATE, checkCriteria } from '@/lib/introduction'
import { MEMBER_FACING } from '@/lib/introductionFlow'
import type { CatalogProfile, Introduction, Member } from '@/payload-types'

/**
 * What these catch: contact details reaching the wrong person, and quota being spent more
 * or less than once.
 *
 * The two are different in weight. A miscounted unit is a billing argument. A phone number
 * handed to somebody who has not been consented to is a personal data disclosure under
 * UU No. 27/2022, against a published promise that it never happens — so most of what
 * follows queries the collection AS a specific member rather than checking that a page
 * looks right. A page that hides a value has still been sent it.
 *
 * Nothing is mocked. Every assertion runs against the real Postgres through the same access
 * rules, hooks and field rules the API and the admin panel use.
 */

const ANNA = {
  email: 'intro-anna@chindo-date.local',
  password: 'intro-anna-not-a-secret',
  whatsapp: '628111333001',
  fullName: 'Anna Introduction Testcase',
  city: 'Yogyakarta',
}
const BUDI = {
  email: 'intro-budi@chindo-date.local',
  password: 'intro-budi-not-a-secret',
  whatsapp: '628111333002',
  fullName: 'Budi Introduction Testcase',
  city: 'Bandung',
}
const CITRA = {
  email: 'intro-citra@chindo-date.local',
  password: 'intro-citra-not-a-secret',
  whatsapp: '628111333003',
  fullName: 'Citra Introduction Testcase',
  city: 'Semarang',
}

const PACKAGE_SLUG = 'intro-int-test-package'
const QUOTA = 3

let payload: Payload
let anna: Member
let budi: Member
let citra: Member
let budiCard: CatalogProfile
let citraCard: CatalogProfile
let staff: { id: number; collection: 'users' }

/** A birth date that reads as exactly `age` today, so a criteria assertion can name it. */
function birthDateForAge(age: number): string {
  const date = new Date()
  date.setFullYear(date.getFullYear() - age)
  date.setDate(date.getDate() - 100)
  return date.toISOString()
}

async function createMember(
  who: typeof ANNA,
  age: number,
  extra: Record<string, unknown> = {},
): Promise<Member> {
  /*
   * Clear what a previous failed run may have left, in dependency order.
   *
   * Deleting the member alone is not enough and never was: `memberships.member_id` is NOT
   * NULL with `ON DELETE SET NULL`, so Postgres refuses the cascade and the delete fails
   * outright. That is the Stage 3 defect written up against design item 5 — here it just
   * means the fixtures have to tidy up in order.
   */
  const existing = await payload.find({
    collection: 'members',
    where: { email: { equals: who.email } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  if (existing.docs[0]) await purge(existing.docs[0].id)

  await payload.delete({ collection: 'members', where: { email: { equals: who.email } } })
  return payload.create({
    collection: 'members',
    data: {
      email: who.email,
      password: who.password,
      honorific: 'Ci',
      fullName: who.fullName,
      displayName: who.fullName.split(' ')[0],
      birthDate: birthDateForAge(age),
      whatsapp: who.whatsapp,
      city: who.city,
      accountStatus: 'active',
      verification: 'terverifikasi',
      profile: { occupation: 'Dokter', relationshipGoal: 'marriage' },
      // Consent, so `syncCatalogCard()` builds them a live card — the thing each side is
      // shown of the other before contact moves (ADR-0015).
      catalogConsent: { granted: true, grantedAt: new Date().toISOString() },
      ...extra,
    },
  })
}

/** Grant a live membership the way the admin panel does, hooks and all. */
async function grantMembership(memberId: number) {
  const packages = await payload.find({
    collection: 'packages',
    where: { slug: { equals: PACKAGE_SLUG } },
    limit: 1,
  })

  const pkg =
    packages.docs[0] ??
    (await payload.create({
      collection: 'packages',
      data: {
        nameZh: '红线',
        namePinyin: 'Intro Int Test',
        tier: 'Reguler',
        slug: PACKAGE_SLUG,
        durationMonths: 6,
        priceMember: 498000,
        priceNonMember: 598000,
        introductionQuota: QUOTA,
        guaranteeDays: 90,
        features: [{ text: `${QUOTA}x perkenalan` }],
        order: 992,
      },
    }))

  return payload.create({
    collection: 'memberships',
    data: { member: memberId, package: pkg.id, status: 'aktif', grantReason: 'pembayaran' },
  })
}

async function cardFor(memberId: number): Promise<CatalogProfile> {
  const found = await payload.find({
    collection: 'catalog-profiles',
    where: { member: { equals: memberId } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const card = found.docs[0]
  if (!card) throw new Error(`[TEST][ERROR] member=${memberId} has no catalogue card.`)
  return card
}

/**
 * Assert a refusal, on the message the MEMBER is shown rather than on the logged one.
 *
 * The two are deliberately different: the thrown message carries ids for whoever reads the
 * log, and the tagged one is what reaches a screen. Asserting on the second is what keeps a
 * member-facing wording change from passing unnoticed.
 */
async function expectRefusal(work: Promise<unknown>, pattern: RegExp): Promise<void> {
  let thrown: unknown
  await work.catch((error) => {
    thrown = error
  })

  expect(thrown, 'expected a refusal, got none').toBeDefined()
  const shown = (thrown as { data?: Record<string, unknown> }).data?.[MEMBER_FACING]
  expect(shown, `no member-facing message on: ${(thrown as Error).message}`).toBeTypeOf('string')
  expect(shown as string).toMatch(pattern)
}

/** Raise an introduction the way the catalogue button does: as the member, one field. */
async function raiseAs(member: Member, card: CatalogProfile): Promise<Introduction> {
  return payload.create({
    collection: 'introductions',
    data: { candidateCard: card.id } as never,
    overrideAccess: false,
    user: member as never,
  })
}

/** Move an introduction the way a matchmaker does: change the status, hooks do the rest. */
async function moveTo(
  id: number,
  state: string,
  extra: Record<string, unknown> = {},
): Promise<Introduction> {
  return payload.update({
    collection: 'introductions',
    id,
    data: { state, ...extra } as never,
    overrideAccess: true,
  })
}

/** Read one row as a specific member, through the access and field rules. */
async function readAs(id: number, member: Member): Promise<Record<string, unknown>> {
  const doc = await payload.findByID({
    collection: 'introductions',
    id,
    depth: 0,
    overrideAccess: false,
    user: member as never,
  })
  return doc as unknown as Record<string, unknown>
}

/** Take one introduction from raised all the way to contact exchanged. */
async function runToExchange(introduction: Introduction): Promise<Introduction> {
  await moveTo(introduction.id, STATE.awaitingConsent, {
    match: { rationale: 'Sama-sama mencari pernikahan dan tinggal berdekatan.' },
  })
  await payload.update({
    collection: 'introductions',
    id: introduction.id,
    data: { candidateConsent: { decision: DECISION.agreed } } as never,
    overrideAccess: true,
  })
  return moveTo(introduction.id, STATE.running)
}

/**
 * Remove every introduction between the fixture members, and the rows that point at one.
 *
 * Runs after each test rather than tearing the members down, because the catalogue cards
 * are what an introduction is opened against: deleting a member takes their card with them
 * (`Members.beforeDelete`), and every later test would then be raising interest in a card
 * that no longer exists. Memberships and cards survive; only the introductions and the
 * quota movements they caused are undone.
 */
async function resetIntroductions(): Promise<void> {
  const ids = [anna?.id, budi?.id, citra?.id].filter(Boolean) as number[]
  if (ids.length === 0) return

  const introductions = await payload.find({
    collection: 'introductions',
    where: { or: [{ member: { in: ids } }, { candidate: { in: ids } }] },
    limit: 500,
    depth: 0,
    overrideAccess: true,
  })

  for (const introduction of introductions.docs) {
    await payload.delete({
      collection: 'introduction-events',
      where: { introduction: { equals: introduction.id } },
    })
    await payload.delete({
      collection: 'entitlement-events',
      where: { introduction: { equals: introduction.id } },
    })
    await payload.delete({ collection: 'introductions', id: introduction.id })
  }

  // Anything that moved the quota by hand goes too, so each test starts from the granted
  // amount. `granted` rows stay — deleting them would leave a live membership with no
  // entitlement, which is a state the fixtures should never be in.
  await payload.delete({
    collection: 'entitlement-events',
    where: { and: [{ member: { in: ids } }, { type: { not_equals: 'granted' } }] },
  })
}

/** Full teardown for one member, used only at the end and for one-off fixtures. */
async function purge(memberId: number | undefined) {
  if (!memberId) return

  const introductions = await payload.find({
    collection: 'introductions',
    where: { or: [{ member: { equals: memberId } }, { candidate: { equals: memberId } }] },
    limit: 200,
    depth: 0,
    overrideAccess: true,
  })

  for (const introduction of introductions.docs) {
    await payload.delete({
      collection: 'introduction-events',
      where: { introduction: { equals: introduction.id } },
    })
    await payload.delete({
      collection: 'entitlement-events',
      where: { introduction: { equals: introduction.id } },
    })
    await payload.delete({ collection: 'introductions', id: introduction.id })
  }

  await payload.delete({ collection: 'entitlement-events', where: { member: { equals: memberId } } })
  await payload.delete({ collection: 'memberships', where: { member: { equals: memberId } } })
  await payload.delete({ collection: 'catalog-profiles', where: { member: { equals: memberId } } })
}

beforeAll(async () => {
  payload = await getPayload({ config: await config })

  anna = await createMember(ANNA, 30, {
    // Stated criteria, so the recommendation snapshot has something to be judged against.
    criteria: { ageMin: 28, ageMax: 36, cities: [{ city: 'Bandung' }], relationshipGoal: 'marriage' },
  })
  budi = await createMember(BUDI, 32)
  citra = await createMember(CITRA, 45)

  await grantMembership(anna.id)
  await grantMembership(budi.id)
  await grantMembership(citra.id)

  budiCard = await cardFor(budi.id)
  citraCard = await cardFor(citra.id)

  const users = await payload.find({ collection: 'users', limit: 1, overrideAccess: true })
  const user = users.docs[0]
  if (!user) throw new Error('[TEST][ERROR] No staff user exists to act as a matchmaker.')
  staff = { id: user.id as number, collection: 'users' }
})

afterEach(async () => {
  await resetIntroductions()
})

afterAll(async () => {
  for (const member of [anna, budi, citra]) await purge(member?.id)
  await payload.delete({
    collection: 'members',
    where: { email: { in: [ANNA.email, BUDI.email, CITRA.email] } },
  })
  await payload.delete({ collection: 'packages', where: { slug: { equals: PACKAGE_SLUG } } })
})

describe('raising an interest', () => {
  it('creates a row for the signed-in member, whatever else the request contained', async () => {
    /*
     * The forged-request case. A Server Action is reachable by direct POST, so this sends
     * the fields somebody would use to open an introduction on another member's behalf,
     * pre-agreed by both sides and already at the exchange.
     */
    const introduction = await payload.create({
      collection: 'introductions',
      data: {
        candidateCard: budiCard.id,
        member: citra.id,
        state: STATE.approved,
        origin: 'rekomendasi_matchmaker',
        candidateConsent: { decision: DECISION.agreed },
        notes: 'injected',
      } as never,
      overrideAccess: false,
      user: anna as never,
    })

    expect(introduction.member).toBe(anna.id)
    expect(introduction.candidate).toBe(budi.id)
    expect(introduction.state).toBe(STATE.raised)
    expect(introduction.origin).toBe('minat_member')
    expect(introduction.candidateConsent?.decision).toBe(DECISION.pending)
    expect(introduction.notes ?? null).toBeNull()

    // Raising your own interest is consenting, and it is recorded as a decision rather than
    // inferred later.
    expect(introduction.memberConsent?.decision).toBe(DECISION.agreed)
    expect(introduction.memberConsent?.decidedAt).toBeTruthy()

  })

  it('refuses a demo card, because there is nobody behind it to consent', async () => {
    const demo = await payload.find({
      collection: 'catalog-profiles',
      where: { isDemo: { equals: true } },
      limit: 1,
      overrideAccess: true,
    })
    const demoCard = demo.docs[0]
    expect(demoCard, 'the seed has no demo card to test against').toBeDefined()

    await expectRefusal(raiseAs(anna, demoCard!), /data contoh/i)
  })

  it('refuses a second introduction with the same person', async () => {
    await raiseAs(anna, budiCard)
    await expectRefusal(raiseAs(anna, budiCard), /sudah berjalan/i)
  })

  it('refuses a member whose in-flight introductions already cover their quota', async () => {
    /*
     * Quota is spent at the exchange, so the ledger alone would let a member carry more
     * introductions to that point than they can pay for. Each of those would fail at the
     * last step, after both people had already agreed to meet.
     */
    await raiseAs(anna, budiCard)

    const membership = await payload.find({
      collection: 'memberships',
      where: { and: [{ member: { equals: anna.id } }, { status: { equals: 'aktif' } }] },
      limit: 1,
      overrideAccess: true,
    })

    // Leave exactly one unit against exactly one introduction already in flight.
    await payload.create({
      collection: 'entitlement-events',
      data: {
        member: anna.id,
        membership: membership.docs[0]!.id,
        type: 'revoked',
        delta: -(QUOTA - 1),
        reason: 'Int test: leave one unit, against one introduction already in flight',
        occurredAt: new Date().toISOString(),
      },
      overrideAccess: true,
    })

    /*
     * A DIFFERENT candidate, so the refusal can only be the capacity rule. Reusing Budi
     * would be refused as a duplicate and the test would pass without the arithmetic ever
     * being exercised.
     */
    await expectRefusal(raiseAs(anna, citraCard), /sedang berjalan prosesnya/i)
  })
})

describe('the state machine', () => {
  it('refuses a jump straight from raised to running', async () => {
    const introduction = await raiseAs(anna, budiCard)

    await expect(moveTo(introduction.id, STATE.running)).rejects.toThrow(/cannot move to/i)

    // And the row did not move.
    const after = await payload.findByID({
      collection: 'introductions',
      id: introduction.id,
      overrideAccess: true,
    })
    expect(after.state).toBe(STATE.raised)

  })

  it('refuses to put an introduction to the parties with no rationale', async () => {
    const introduction = await raiseAs(anna, budiCard)

    await expect(moveTo(introduction.id, STATE.awaitingConsent)).rejects.toThrow(/alasan/i)

  })

  it('snapshots the criteria the recommendation was judged against', async () => {
    const introduction = await raiseAs(anna, budiCard)
    const moved = await moveTo(introduction.id, STATE.awaitingConsent, {
      match: { rationale: 'Kriteria usia dan domisili terpenuhi.' },
    })

    // Anna asked for 28-36, Bandung, marriage. Budi is 32, in Bandung, seeking marriage.
    expect(moved.match?.ageMin).toBe(28)
    expect(moved.match?.cities).toBe('Bandung')
    expect(moved.match?.meetsStatedCriteria).toBe(true)
    expect(moved.match?.assessedAt).toBeTruthy()

    // Changing the criteria afterwards must not rewrite what was recorded — that is the
    // whole reason it is a snapshot and not a live comparison.
    await payload.update({
      collection: 'members',
      id: anna.id,
      data: { criteria: { ageMin: 20, ageMax: 22, cities: [{ city: 'Medan' }] } },
      overrideAccess: true,
    })

    const reread = await payload.findByID({
      collection: 'introductions',
      id: introduction.id,
      overrideAccess: true,
    })
    expect(reread.match?.ageMin).toBe(28)
    expect(reread.match?.meetsStatedCriteria).toBe(true)

    await payload.update({
      collection: 'members',
      id: anna.id,
      data: {
        criteria: {
          ageMin: 28,
          ageMax: 36,
          cities: [{ city: 'Bandung' }],
          relationshipGoal: 'marriage',
        },
      },
      overrideAccess: true,
    })

  })

  it('moves itself to approved when both sides have agreed', async () => {
    const introduction = await raiseAs(anna, budiCard)
    await moveTo(introduction.id, STATE.awaitingConsent, {
      match: { rationale: 'Cocok pada usia dan domisili.' },
    })

    const agreed = await payload.update({
      collection: 'introductions',
      id: introduction.id,
      data: { candidateConsent: { decision: DECISION.agreed } } as never,
      overrideAccess: true,
    })

    // Nobody set the state. Both consents being `setuju` IS the approval.
    expect(agreed.state).toBe(STATE.approved)
    expect(agreed.sharedAt ?? null).toBeNull()

  })

  it('moves itself to declined the moment either side refuses', async () => {
    const introduction = await raiseAs(anna, budiCard)
    await moveTo(introduction.id, STATE.awaitingConsent, {
      match: { rationale: 'Cocok pada usia dan domisili.' },
    })

    const declined = await payload.update({
      collection: 'introductions',
      id: introduction.id,
      data: { candidateConsent: { decision: DECISION.declined } } as never,
      overrideAccess: true,
    })

    expect(declined.state).toBe(STATE.declined)
    expect(declined.closedAt).toBeTruthy()

  })

  it('leaves every terminal state final', () => {
    // Read off the table the collection enforces, so a future edit that opens a way out of
    // a closed introduction fails here rather than in production.
    for (const state of [STATE.closed, STATE.declined, STATE.cancelled]) {
      expect(LEGAL_TRANSITIONS[state]).toEqual([])
    }
  })

  it('writes one history row per move, and refuses to let anyone edit them', async () => {
    const introduction = await raiseAs(anna, budiCard)
    await moveTo(introduction.id, STATE.awaitingConsent, {
      match: { rationale: 'Cocok pada usia dan domisili.' },
    })

    const events = await payload.find({
      collection: 'introduction-events',
      where: { introduction: { equals: introduction.id } },
      sort: 'occurredAt',
      overrideAccess: true,
    })

    expect(events.docs.map((event) => event.toState)).toEqual([
      STATE.raised,
      STATE.awaitingConsent,
    ])
    expect(events.docs[0]?.fromState ?? null).toBeNull()

    // Append-only means append-only, including for an admin.
    await expect(
      payload.update({
        collection: 'introduction-events',
        id: events.docs[0]!.id,
        data: { toState: STATE.running } as never,
        overrideAccess: false,
        user: staff as never,
      }),
    ).rejects.toThrow()

  })
})

describe('contact details', () => {
  it('are absent from both parties until the exchange, then reach one side each', async () => {
    const introduction = await raiseAs(anna, budiCard)
    await moveTo(introduction.id, STATE.awaitingConsent, {
      match: { rationale: 'Cocok pada usia dan domisili.' },
    })
    await payload.update({
      collection: 'introductions',
      id: introduction.id,
      data: { candidateConsent: { decision: DECISION.agreed } } as never,
      overrideAccess: true,
    })

    // Both agreed, contact not yet released.
    const annaBefore = await readAs(introduction.id, anna)
    const budiBefore = await readAs(introduction.id, budi)
    expect(annaBefore.contactForMember).toBeUndefined()
    expect(annaBefore.contactForCandidate).toBeUndefined()
    expect(budiBefore.contactForMember).toBeUndefined()
    expect(budiBefore.contactForCandidate).toBeUndefined()

    await moveTo(introduction.id, STATE.running)

    const annaAfter = await readAs(introduction.id, anna)
    const budiAfter = await readAs(introduction.id, budi)

    // Each party gets the OTHER side's details, and only those.
    expect((annaAfter.contactForMember as { whatsapp: string }).whatsapp).toBe(BUDI.whatsapp)
    expect(annaAfter.contactForCandidate).toBeUndefined()
    expect((budiAfter.contactForCandidate as { whatsapp: string }).whatsapp).toBe(ANNA.whatsapp)
    expect(budiAfter.contactForMember).toBeUndefined()

  })

  it('are not readable by a member who is not a party, on any row', async () => {
    const introduction = await raiseAs(anna, budiCard)
    await runToExchange(introduction)

    // Citra is a member in good standing and simply not part of this. The access rule keeps
    // the whole row from her, so there is nothing to hide a field on.
    const forCitra = await payload.find({
      collection: 'introductions',
      overrideAccess: false,
      user: citra as never,
      limit: 200,
    })
    expect(forCitra.docs.map((doc) => doc.id)).not.toContain(introduction.id)

  })

  it('cannot be used as a query filter to guess at them', async () => {
    /*
     * Hiding a value from a response body is not enough. Payload decides separately whether
     * a field may appear in a `where` clause, and asks the same rule with no document —
     * which is why the rule answers false when there is none. Without that, this query would
     * return rows whose number starts with the guess and leak it a digit at a time.
     */
    const introduction = await raiseAs(anna, budiCard)
    await runToExchange(introduction)

    await expect(
      payload.find({
        collection: 'introductions',
        where: { 'contactForCandidate.whatsapp': { like: ANNA.whatsapp.slice(0, 6) } },
        overrideAccess: false,
        user: anna as never,
      }),
    ).rejects.toThrow()

  })

  it('are refused while only one side has agreed', async () => {
    const introduction = await raiseAs(anna, budiCard)
    await moveTo(introduction.id, STATE.awaitingConsent, {
      match: { rationale: 'Cocok pada usia dan domisili.' },
    })

    /*
     * Anna consented by raising it; Budi has not answered. Two separate refusals, and both
     * matter: `berjalan` is not reachable from here at all, and `disetujui` — the one state
     * that does reach it, and the one a matchmaker can set by hand — refuses to be entered
     * while an answer is outstanding.
     */
    await expect(moveTo(introduction.id, STATE.running)).rejects.toThrow(/cannot move to/i)
    await expectRefusal(moveTo(introduction.id, STATE.approved), /kedua pihak setuju/i)

    const after = await payload.findByID({
      collection: 'introductions',
      id: introduction.id,
      overrideAccess: true,
    })
    expect(after.state).toBe(STATE.awaitingConsent)
    expect(after.sharedAt ?? null).toBeNull()
  })
})

describe('quota', () => {
  it('is spent exactly once, and the ledger row names the introduction', async () => {
    const introduction = await raiseAs(anna, budiCard)
    await runToExchange(introduction)

    // A retry of the same move must not charge again.
    await payload.update({
      collection: 'introductions',
      id: introduction.id,
      data: { state: STATE.running } as never,
      overrideAccess: true,
    })

    const consumed = await payload.find({
      collection: 'entitlement-events',
      where: {
        and: [{ introduction: { equals: introduction.id } }, { type: { equals: 'consumed' } }],
      },
      depth: 0,
      overrideAccess: true,
    })

    expect(consumed.totalDocs).toBe(1)
    expect(consumed.docs[0]?.delta).toBe(-1)
    expect(consumed.docs[0]?.member).toBe(anna.id)

    // The candidate pays nothing — Chūjiàn buys catalogue access with no perkenalan at all,
    // and charging both sides would make such a member permanently un-introducible.
    const budiConsumed = await payload.find({
      collection: 'entitlement-events',
      where: { and: [{ member: { equals: budi.id } }, { type: { equals: 'consumed' } }] },
      overrideAccess: true,
    })
    expect(budiConsumed.totalDocs).toBe(0)

  })

  it('refuses the exchange when there is none left', async () => {
    const introduction = await raiseAs(anna, budiCard)
    await moveTo(introduction.id, STATE.awaitingConsent, {
      match: { rationale: 'Cocok pada usia dan domisili.' },
    })
    await payload.update({
      collection: 'introductions',
      id: introduction.id,
      data: { candidateConsent: { decision: DECISION.agreed } } as never,
      overrideAccess: true,
    })

    const membership = await payload.find({
      collection: 'memberships',
      where: { and: [{ member: { equals: anna.id } }, { status: { equals: 'aktif' } }] },
      limit: 1,
      overrideAccess: true,
    })
    await payload.create({
      collection: 'entitlement-events',
      data: {
        member: anna.id,
        membership: membership.docs[0]!.id,
        type: 'revoked',
        delta: -QUOTA,
        reason: 'Int test: empty the ledger before the exchange',
        occurredAt: new Date().toISOString(),
      },
      overrideAccess: true,
    })

    await expect(moveTo(introduction.id, STATE.running)).rejects.toThrow(/quota/i)

    const stillHidden = await readAs(introduction.id, anna)
    expect(stillHidden.contactForMember).toBeUndefined()

  })
})

describe('what a member may write', () => {
  it('lets them record their own answer', async () => {
    const introduction = await raiseAs(anna, budiCard)
    await moveTo(introduction.id, STATE.awaitingConsent, {
      match: { rationale: 'Cocok pada usia dan domisili.' },
    })

    const updated = await payload.update({
      collection: 'introductions',
      id: introduction.id,
      data: { candidateConsent: { decision: DECISION.agreed } } as never,
      overrideAccess: false,
      user: budi as never,
    })

    expect(updated.state).toBe(STATE.approved)
    // A member answering for themselves leaves `recordedBy` empty; that field means a staff
    // member typed it in on their behalf.
    expect(updated.candidateConsent?.recordedBy ?? null).toBeNull()

  })

  it('refuses them the other side’s answer, the status, and anything else', async () => {
    const introduction = await raiseAs(anna, budiCard)
    await moveTo(introduction.id, STATE.awaitingConsent, {
      match: { rationale: 'Cocok pada usia dan domisili.' },
    })

    for (const data of [
      // Anna's answer is `setuju` already, so this is a real change to the other side's
      // consent rather than a no-op that would be allowed through as unchanged.
      { memberConsent: { decision: DECISION.declined } },
      { state: STATE.running },
      { notes: 'let me in' },
      { sharedAt: new Date().toISOString() },
    ]) {
      await expect(
        payload.update({
          collection: 'introductions',
          id: introduction.id,
          data: data as never,
          overrideAccess: false,
          user: budi as never,
        }),
      ).rejects.toThrow(/own answer/i)
    }

  })

  it('refuses a member who is not a party at all', async () => {
    const introduction = await raiseAs(anna, budiCard)
    await moveTo(introduction.id, STATE.awaitingConsent, {
      match: { rationale: 'Cocok pada usia dan domisili.' },
    })

    await expect(
      payload.update({
        collection: 'introductions',
        id: introduction.id,
        data: { candidateConsent: { decision: DECISION.agreed } } as never,
        overrideAccess: false,
        user: citra as never,
      }),
    ).rejects.toThrow()

  })

  it('never shows the candidate the criteria the member stated', async () => {
    const introduction = await raiseAs(anna, budiCard)
    await moveTo(introduction.id, STATE.awaitingConsent, {
      match: { rationale: 'Cocok pada usia dan domisili.' },
    })

    const forAnna = await readAs(introduction.id, anna)
    const forBudi = await readAs(introduction.id, budi)

    expect((forAnna.match as { ageMin: number }).ageMin).toBe(28)
    expect(forBudi.match).toBeUndefined()
  })
})

describe('deleting a member', () => {
  it('cancels their open introductions and leaves no contact details behind', async () => {
    const doomed = await createMember(
      {
        email: 'intro-doomed@chindo-date.local',
        password: 'intro-doomed-not-a-secret',
        whatsapp: '628111333009',
        fullName: 'Doomed Introduction Testcase',
        city: 'Bandung',
      },
      31,
    )
    await grantMembership(doomed.id)
    const doomedCard = await cardFor(doomed.id)

    const exchanged = await raiseAs(anna, doomedCard)
    await runToExchange(exchanged)

    /*
     * A second introduction, with a different member and still open. Reusing Anna would be
     * refused as a duplicate of the exchanged one, and the cancellation half of this test
     * would never run.
     */
    const open = await raiseAs(doomed, citraCard)

    /*
     * Their membership rows go first, and that is a workaround rather than a tidy-up.
     *
     * `memberships.member_id` is NOT NULL with `ON DELETE SET NULL`, so Postgres refuses the
     * cascade and deleting ANY member who has ever held a membership fails outright — a
     * Stage 3 defect this test found, written up against design item 5 in
     * docs/product/phase-2-plan.md. What is being proved below is the introduction hook, so
     * the unrelated blocker is cleared rather than tested around silently.
     */
    await payload.delete({
      collection: 'entitlement-events',
      where: { member: { equals: doomed.id } },
    })
    await payload.delete({ collection: 'memberships', where: { member: { equals: doomed.id } } })

    await payload.delete({ collection: 'members', id: doomed.id, overrideAccess: true })

    const after = await payload.findByID({
      collection: 'introductions',
      id: exchanged.id,
      overrideAccess: true,
    })

    // The row survives — the other party's consent and the unit they spent are records of
    // things that happened — but the personal data on it does not.
    expect(after.contactForMember?.whatsapp ?? null).toBeNull()
    expect(after.contactForCandidate?.whatsapp ?? null).toBeNull()

    const stillOpen = await payload.findByID({
      collection: 'introductions',
      id: open.id,
      overrideAccess: true,
    })
    expect(stillOpen.state).toBe(STATE.cancelled)
    expect(stillOpen.closedAt).toBeTruthy()

    // The member row is already gone; their membership and ledger rows are not, and the
    // package teardown in afterAll cannot run while a membership still points at it.
    await purge(doomed.id)
  })
})

describe('the criteria check itself', () => {
  it('counts an unstated criterion as met, because nothing was asked for', () => {
    // "Sesuai kriteria" cannot mean "failed a requirement nobody made" — that reading would
    // hand every member a refund claim over criteria they never filled in.
    const check = checkCriteria(
      { criteria: null } as never,
      { birthDate: birthDateForAge(60), city: 'Medan', profile: { relationshipGoal: 'serious' } } as never,
    )
    expect(check.meetsStatedCriteria).toBe(true)
  })

  it('fails a candidate outside a stated age range', () => {
    const check = checkCriteria(
      { criteria: { ageMin: 28, ageMax: 36 } } as never,
      { birthDate: birthDateForAge(45), city: 'Medan', profile: {} } as never,
    )
    expect(check.ageMet).toBe(false)
    expect(check.meetsStatedCriteria).toBe(false)
  })

  it('matches a city case-insensitively', () => {
    const check = checkCriteria(
      { criteria: { cities: [{ city: 'bandung' }] } } as never,
      { birthDate: birthDateForAge(30), city: 'Bandung', profile: {} } as never,
    )
    expect(check.cityMet).toBe(true)
  })
})
