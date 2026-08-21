import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { DECISION, STATE } from '@/lib/introduction'
import type { Member } from '@/payload-types'

/**
 * What these catch: a deletion request that cannot be honoured, and one that leaves the
 * person behind in a table nobody thought to look in.
 *
 * The first is not hypothetical. Until 2026-08-21 deleting any member who had ever held a
 * membership failed outright — `memberships.member_id` was a NOT NULL column behind an
 * `ON DELETE SET NULL` foreign key, so Postgres refused the cascade and raised
 * `null value in column "member_id" ... violates not-null constraint`. A data subject
 * right that errors is not a right. These tests exist so it cannot come back.
 *
 * The rule being asserted (see the `beforeDelete` comment in `src/collections/Members.ts`):
 * **personal data goes, accounting and audit rows survive de-identified.**
 *
 * Nothing is mocked. The deletion runs through the real collection hooks and the real
 * foreign keys.
 */

const DOOMED = {
  email: 'erasure-doomed@chindo-date.local',
  password: 'erasure-doomed-not-a-secret',
  fullName: 'Doomed Erasure Testcase',
  displayName: 'Doomed E.',
  whatsapp: '628111444001',
  city: 'Yogyakarta',
}
const OTHER = {
  email: 'erasure-other@chindo-date.local',
  password: 'erasure-other-not-a-secret',
  fullName: 'Other Erasure Testcase',
  displayName: 'Other E.',
  whatsapp: '628111444002',
  city: 'Bandung',
}

const PACKAGE_SLUG = 'erasure-int-test-package'

let payload: Payload
let doomed: Member
let other: Member
let membershipId: number
let introductionId: number

async function createMember(who: typeof DOOMED): Promise<Member> {
  await payload.delete({ collection: 'members', where: { email: { equals: who.email } } })
  return payload.create({
    collection: 'members',
    data: {
      email: who.email,
      password: who.password,
      honorific: 'Ci',
      fullName: who.fullName,
      displayName: who.displayName,
      birthDate: new Date('1993-05-05').toISOString(),
      whatsapp: who.whatsapp,
      city: who.city,
      accountStatus: 'active',
      verification: 'terverifikasi',
      profile: { occupation: 'Dokter', relationshipGoal: 'marriage' },
      catalogConsent: { granted: true, grantedAt: new Date().toISOString() },
    },
  })
}

async function grantMembership(memberId: number): Promise<number> {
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
        namePinyin: 'Erasure Int Test',
        tier: 'Reguler',
        slug: PACKAGE_SLUG,
        durationMonths: 6,
        priceMember: 498000,
        priceNonMember: 598000,
        introductionQuota: 3,
        guaranteeDays: 90,
        features: [{ text: '3x perkenalan' }],
        order: 993,
      },
    }))

  const membership = await payload.create({
    collection: 'memberships',
    data: { member: memberId, package: pkg.id, status: 'aktif', grantReason: 'pembayaran' },
  })

  return membership.id
}

async function cardIdFor(memberId: number): Promise<number | undefined> {
  const found = await payload.find({
    collection: 'catalog-profiles',
    where: { member: { equals: memberId } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return found.docs[0]?.id
}

beforeAll(async () => {
  payload = await getPayload({ config: await config })

  doomed = await createMember(DOOMED)
  other = await createMember(OTHER)

  membershipId = await grantMembership(doomed.id)
  await grantMembership(other.id)

  const otherCard = await cardIdFor(other.id)
  if (!otherCard) throw new Error('[TEST][ERROR] the other member has no catalogue card.')

  // An introduction taken all the way to contact exchanged, so the row holds both parties'
  // real names and numbers — the thing an erasure has to reach.
  const introduction = await payload.create({
    collection: 'introductions',
    data: { candidateCard: otherCard } as never,
    overrideAccess: false,
    user: doomed as never,
  })
  introductionId = introduction.id

  await payload.update({
    collection: 'introductions',
    id: introductionId,
    data: {
      state: STATE.awaitingConsent,
      match: { rationale: 'Int test: both in range.' },
    } as never,
    overrideAccess: true,
  })
  await payload.update({
    collection: 'introductions',
    id: introductionId,
    data: { candidateConsent: { decision: DECISION.agreed } } as never,
    overrideAccess: true,
  })
  await payload.update({
    collection: 'introductions',
    id: introductionId,
    data: { state: STATE.running } as never,
    overrideAccess: true,
  })
})

afterAll(async () => {
  for (const member of [doomed, other]) {
    if (!member?.id) continue
    const introductions = await payload.find({
      collection: 'introductions',
      where: { or: [{ member: { equals: member.id } }, { candidate: { equals: member.id } }] },
      limit: 100,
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
    await payload.delete({
      collection: 'entitlement-events',
      where: { member: { equals: member.id } },
    })
    await payload.delete({ collection: 'memberships', where: { member: { equals: member.id } } })
    await payload.delete({ collection: 'catalog-profiles', where: { member: { equals: member.id } } })
  }

  // Rows the deletion under test de-identified: they no longer name a member, so the loop
  // above cannot find them.
  await payload.delete({ collection: 'introduction-events', where: { member: { exists: false } } })
  await payload.delete({ collection: 'entitlement-events', where: { member: { exists: false } } })
  await payload.delete({ collection: 'memberships', where: { member: { exists: false } } })
  await payload.delete({ collection: 'introductions', where: { member: { exists: false } } })

  await payload.delete({
    collection: 'members',
    where: { email: { in: [DOOMED.email, OTHER.email] } },
  })
  await payload.delete({ collection: 'packages', where: { slug: { equals: PACKAGE_SLUG } } })
})

describe('deleting a member', () => {
  it('succeeds at all, for a member who holds a membership', async () => {
    /*
     * The regression test for the defect itself. Before the fix this threw
     * `null value in column "member_id" of relation "memberships" violates not-null
     * constraint`, and no amount of hook work could have made it pass — the block was in
     * the column definition.
     */
    const card = await cardIdFor(doomed.id)
    expect(card, 'the fixture has no catalogue card, so this proves less than it should')
      .toBeDefined()

    await expect(
      payload.delete({ collection: 'members', id: doomed.id, overrideAccess: true }),
    ).resolves.toBeTruthy()

    const gone = await payload.find({
      collection: 'members',
      where: { email: { equals: DOOMED.email } },
      overrideAccess: true,
    })
    expect(gone.totalDocs).toBe(0)
  })

  it('takes the catalogue card with them', async () => {
    // A card that outlives the member is a public description of somebody who asked to be
    // removed. It is deleted outright rather than de-identified.
    expect(await cardIdFor(doomed.id)).toBeUndefined()
  })

  it('keeps the membership as an accounting record, with the person removed', async () => {
    const membership = await payload.findByID({
      collection: 'memberships',
      id: membershipId,
      depth: 0,
      overrideAccess: true,
    })

    expect(membership.member ?? null).toBeNull()
    // What it is FOR survives: a package was bought, on a date, for a term.
    expect(membership.package).toBeTruthy()
    expect(membership.startedAt).toBeTruthy()
    expect(membership.expiresAt).toBeTruthy()
  })

  it('keeps the entitlement ledger, with the person removed', async () => {
    const events = await payload.find({
      collection: 'entitlement-events',
      where: { membership: { equals: membershipId } },
      depth: 0,
      limit: 100,
      overrideAccess: true,
    })

    // The grant and the unit spent on the introduction both survive — that is what answers
    // a refund argument — but neither names anybody now.
    expect(events.totalDocs).toBeGreaterThan(0)
    for (const event of events.docs) {
      expect(event.member ?? null).toBeNull()
      expect(typeof event.delta).toBe('number')
      expect(event.reason).toBeTruthy()
    }
  })

  it('keeps the introduction but clears the contact details from it', async () => {
    const introduction = await payload.findByID({
      collection: 'introductions',
      id: introductionId,
      depth: 0,
      overrideAccess: true,
    })

    // The other party consented, and that happened to THEM — the row stays.
    expect(introduction.candidate).toBe(other.id)
    expect(introduction.member ?? null).toBeNull()

    // Both sides go, not just the deleted member's. The surviving party's number was
    // written onto this row for the deleted one to read, so it is their data leaving too.
    expect(introduction.contactForMember?.name ?? null).toBeNull()
    expect(introduction.contactForMember?.whatsapp ?? null).toBeNull()
    expect(introduction.contactForCandidate?.name ?? null).toBeNull()
    expect(introduction.contactForCandidate?.whatsapp ?? null).toBeNull()
  })

  it('leaves no trace of their name or number in any surviving row', async () => {
    /*
     * The test that would catch a table nobody remembered. Rather than asserting field by
     * field, this reads back every collection that could reference a member and searches
     * the raw JSON for the two values that identify them.
     */
    const collections = [
      'memberships',
      'entitlement-events',
      'introductions',
      'introduction-events',
      'catalog-profiles',
    ] as const

    for (const collection of collections) {
      const all = await payload.find({
        collection,
        limit: 500,
        depth: 0,
        overrideAccess: true,
      })
      const raw = JSON.stringify(all.docs)

      expect(raw, `${collection} still contains the deleted member's WhatsApp number`)
        .not.toContain(DOOMED.whatsapp)
      expect(raw, `${collection} still contains the deleted member's name`)
        .not.toContain(DOOMED.fullName)
      expect(raw, `${collection} still contains the deleted member's display name`)
        .not.toContain(DOOMED.displayName)
    }
  })
})

describe('the constraints that made the deletion possible', () => {
  it('still refuses a membership with no member', async () => {
    // Dropping `required` moved the check, it did not remove it. Without this test the fix
    // reads as "we stopped validating".
    await expect(
      payload.create({
        collection: 'memberships',
        data: { status: 'menunggu_bayar', grantReason: 'pembayaran' } as never,
        overrideAccess: true,
      }),
    ).rejects.toThrow(/needs member/i)
  })

  it('still refuses an entitlement event with no member or membership', async () => {
    await expect(
      payload.create({
        collection: 'entitlement-events',
        data: {
          type: 'granted',
          delta: 3,
          reason: 'Int test: no owner',
          occurredAt: new Date().toISOString(),
        } as never,
        overrideAccess: true,
      }),
    ).rejects.toThrow(/needs member and membership/i)
  })

  it('still refuses a bundle with no package', async () => {
    await expect(
      payload.create({
        collection: 'bundles',
        data: {
          name: 'Erasure Int Test Bundle',
          slug: 'erasure-int-test-bundle',
          price: 100000,
          order: 999,
        } as never,
        overrideAccess: true,
      }),
    ).rejects.toThrow(/needs the Chindo Date package/i)
  })
})
