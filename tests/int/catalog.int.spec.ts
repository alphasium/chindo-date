import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { CATALOG_VISIBILITY, PUBLICATION } from '@/lib/catalog'
import { syncCatalogCard } from '@/lib/catalogCard'
import type { CatalogProfile, Member } from '@/payload-types'

/**
 * What these catch: a real person appearing in the catalogue when they should not, and a
 * card describing somebody incorrectly.
 *
 * The two failure modes are different in weight. A wrong number on a card is a bug. A card
 * that is readable by the wrong person, or that survives a withdrawal of consent, is a
 * disclosure of personal data under UU No. 27/2022 — which is why most of what follows
 * queries the collection as an anonymous caller rather than checking that a page looks
 * right. A page that hides data has still served it.
 *
 * Nothing is mocked. Every assertion runs against the real Postgres through the same
 * access rules a page render and the REST API use.
 */

const LISTED = {
  email: 'catalog-listed@chindo-date.local',
  password: 'catalog-listed-not-a-secret',
  whatsapp: '628111222001',
}
const VIEWER = {
  email: 'catalog-viewer@chindo-date.local',
  password: 'catalog-viewer-not-a-secret',
  whatsapp: '628111222002',
}
const PACKAGE_SLUG = 'catalog-int-test-package'

let payload: Payload
let listed: Member
let viewer: Member
let listedCardId: number | string

/** A birth date that reads as exactly `age` today, so an assertion can name the number. */
function birthDateForAge(age: number): string {
  const date = new Date()
  date.setFullYear(date.getFullYear() - age)
  date.setDate(date.getDate() - 100)
  return date.toISOString()
}

/** Only the fields these tests vary. Kept narrow so a typo is a type error, not a surprise. */
type MemberOverrides = {
  accountStatus?: 'active' | 'suspended' | 'closed'
  verification?: 'belum' | 'menunggu_wawancara' | 'terverifikasi'
  catalogConsent?: { granted?: boolean; grantedAt?: string; withdrawnAt?: string }
}

async function createMember(
  who: { email: string; password: string; whatsapp: string },
  overrides: MemberOverrides = {},
): Promise<Member> {
  await payload.delete({ collection: 'members', where: { email: { equals: who.email } } })
  return payload.create({
    collection: 'members',
    data: {
      email: who.email,
      password: who.password,
      honorific: 'Ci',
      fullName: 'Catalog Testcase',
      displayName: 'Catalog T.',
      birthDate: birthDateForAge(30),
      whatsapp: who.whatsapp,
      city: 'Yogyakarta',
      accountStatus: 'active',
      verification: 'terverifikasi',
      profile: { occupation: 'Dokter', relationshipGoal: 'marriage' },
      ...overrides,
    },
  })
}

/** Grant a live membership the way the admin panel does, hooks and all. */
async function grantMembership(memberId: number, expiresAt?: string) {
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
        namePinyin: 'Katalog Int Test',
        tier: 'Reguler',
        slug: PACKAGE_SLUG,
        durationMonths: 6,
        priceMember: 498000,
        priceNonMember: 598000,
        introductionQuota: 3,
        guaranteeDays: 90,
        features: [{ text: '3x perkenalan' }],
        order: 991,
      },
    }))

  return payload.create({
    collection: 'memberships',
    data: {
      member: memberId,
      package: pkg.id,
      status: 'aktif',
      grantReason: 'pembayaran',
      ...(expiresAt ? { expiresAt } : {}),
    },
  })
}

async function setVisibility(value: string) {
  await payload.updateGlobal({
    slug: 'site-settings',
    data: { catalogVisibility: value as never },
  })
}

async function cardFor(memberId: number): Promise<CatalogProfile | null> {
  const found = await payload.find({
    collection: 'catalog-profiles',
    where: { member: { equals: memberId } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return found.docs[0] ?? null
}

beforeAll(async () => {
  payload = await getPayload({ config: await config })

  listed = await createMember(LISTED, {
    catalogConsent: { granted: true, grantedAt: new Date().toISOString() },
  })
  viewer = await createMember(VIEWER)

  await grantMembership(listed.id)
  await grantMembership(viewer.id)

  const card = await cardFor(listed.id)
  if (!card) throw new Error('[TEST][ERROR] The listed member has no catalogue card to test.')
  listedCardId = card.id
})

afterAll(async () => {
  for (const member of [listed, viewer]) {
    if (!member?.id) continue
    await payload.delete({ collection: 'entitlement-events', where: { member: { equals: member.id } } })
    await payload.delete({ collection: 'memberships', where: { member: { equals: member.id } } })
    await payload.delete({ collection: 'catalog-profiles', where: { member: { equals: member.id } } })
  }
  await payload.delete({
    collection: 'members',
    where: { email: { in: [LISTED.email, VIEWER.email] } },
  })
  await payload.delete({ collection: 'packages', where: { slug: { equals: PACKAGE_SLUG } } })
  await setVisibility(CATALOG_VISIBILITY.publicDemo)
})

describe('a card is built from the member, not typed', () => {
  it('creates a card the moment consent, verification and a membership all hold', async () => {
    const card = await cardFor(listed.id)

    expect(card).not.toBeNull()
    expect(card?.publication).toBe(PUBLICATION.live)
    expect(card?.code).toBe(listed.code)
    expect(card?.city).toBe('Yogyakarta')
    expect(card?.profession).toBe('Dokter')
    expect(card?.isDemo).toBe(false)
  })

  it('follows the member when their details change', async () => {
    await payload.update({
      collection: 'members',
      id: listed.id,
      data: { city: 'Semarang', profile: { occupation: 'Arsitek', relationshipGoal: 'marriage' } },
    })

    const card = await cardFor(listed.id)
    expect(card?.city).toBe('Semarang')
    expect(card?.profession).toBe('Arsitek')

    await payload.update({
      collection: 'members',
      id: listed.id,
      data: { city: 'Yogyakarta', profile: { occupation: 'Dokter', relationshipGoal: 'marriage' } },
    })
  })

  it('refuses a hand edit to a field the member record owns', async () => {
    // Staff editing the card would produce a card that disagrees with the member and never
    // corrects itself. The message has to say where to make the change instead.
    await expect(
      payload.update({
        collection: 'catalog-profiles',
        id: listedCardId,
        data: { city: 'Denpasar' },
        overrideAccess: true,
      }),
    ).rejects.toThrow(/cannot be edited here/i)
  })

  it('refuses a row that is both a demo card and a member card', async () => {
    await expect(
      payload.update({
        collection: 'catalog-profiles',
        id: listedCardId,
        data: { isDemo: true },
        overrideAccess: true,
      }),
    ).rejects.toThrow(/cannot be both/i)
  })

  it('refuses a card that belongs to nobody', async () => {
    await expect(
      payload.create({
        collection: 'catalog-profiles',
        data: {
          code: 'CD-TEST-ORPHAN',
          isDemo: false,
          order: 0,
          publication: PUBLICATION.draft,
        },
        overrideAccess: true,
      }),
    ).rejects.toThrow(/either be a demo card or be linked to a member/i)
  })
})

describe('age is derived, never stored', () => {
  it('reads the age from the birth date on every request', async () => {
    const card = await payload.findByID({
      collection: 'catalog-profiles',
      id: listedCardId,
      overrideAccess: true,
    })

    // The member was created at exactly 30 by construction. A stored column could hold any
    // number and this assertion would still pass — so the next one is the real test.
    expect(card.age).toBe(30)
  })

  it('gives two members born a year apart different ages from the same code path', async () => {
    const younger = await payload.create({
      collection: 'members',
      data: {
        email: 'catalog-age-probe@chindo-date.local',
        password: 'age-probe-not-a-secret',
        honorific: 'Ko',
        fullName: 'Age Probe',
        displayName: 'Age P.',
        birthDate: birthDateForAge(25),
        whatsapp: '628111222003',
        city: 'Jakarta',
        accountStatus: 'active',
        verification: 'terverifikasi',
        profile: { occupation: 'Guru', relationshipGoal: 'serious' },
        catalogConsent: { granted: true, grantedAt: new Date().toISOString() },
      },
    })

    try {
      await grantMembership(younger.id)
      const card = await cardFor(younger.id)
      const read = await payload.findByID({
        collection: 'catalog-profiles',
        id: card!.id,
        overrideAccess: true,
      })

      expect(read.age).toBe(25)
      expect(read.age).not.toBe(30)
    } finally {
      await payload.delete({ collection: 'entitlement-events', where: { member: { equals: younger.id } } })
      await payload.delete({ collection: 'memberships', where: { member: { equals: younger.id } } })
      await payload.delete({ collection: 'catalog-profiles', where: { member: { equals: younger.id } } })
      await payload.delete({ collection: 'members', id: younger.id })
    }
  })
})

describe('who can read what', () => {
  it('gives an anonymous visitor demo cards only, never a member card', async () => {
    await setVisibility(CATALOG_VISIBILITY.publicDemo)

    const result = await payload.find({
      collection: 'catalog-profiles',
      overrideAccess: false,
      limit: 200,
    })

    expect(result.docs.length).toBeGreaterThan(0)
    expect(result.docs.every((doc) => doc.isDemo === true)).toBe(true)
    expect(result.docs.map((doc) => doc.code)).not.toContain(listed.code)
  })

  it('gives an anonymous visitor nothing at all when the setting says members-only', async () => {
    await setVisibility(CATALOG_VISIBILITY.membersOnly)

    // The rule returns false rather than a `where`, so the query is refused outright — an
    // anonymous caller cannot even learn how many cards exist.
    await expect(
      payload.find({ collection: 'catalog-profiles', overrideAccess: false }),
    ).rejects.toThrow(/not allowed/i)

    // And the page path, which asks for an empty result instead of an exception.
    const forThePage = await payload.find({
      collection: 'catalog-profiles',
      overrideAccess: false,
      disableErrors: true,
    })
    expect(forThePage.docs).toHaveLength(0)

    await setVisibility(CATALOG_VISIBILITY.publicDemo)
  })

  it('shows a member with a live membership the other members, but not themselves', async () => {
    const result = await payload.find({
      collection: 'catalog-profiles',
      overrideAccess: false,
      user: viewer,
      limit: 200,
    })

    const codes = result.docs.map((doc) => doc.code)
    expect(codes).toContain(listed.code)
    expect(codes).not.toContain(viewer.code)
  })

  it('never serialises the birth date or the member link to a member', async () => {
    const result = await payload.find({
      collection: 'catalog-profiles',
      overrideAccess: false,
      user: viewer,
      where: { code: { equals: listed.code } },
    })

    const card = result.docs[0] as unknown as Record<string, unknown>
    expect(card).toBeDefined()
    // The age is what a card is for; the date it comes from identifies a person far more
    // precisely, and the member link says whose card this is.
    expect(card.age).toBe(30)
    expect(card.birthDate).toBeUndefined()
    expect(card.member).toBeUndefined()
  })

  it('drops a member back to the public view when their membership lapses', async () => {
    const memberships = await payload.find({
      collection: 'memberships',
      where: { member: { equals: viewer.id } },
      limit: 1,
      overrideAccess: true,
    })
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

    await payload.update({
      collection: 'memberships',
      id: memberships.docs[0]!.id,
      data: { expiresAt: yesterday },
      overrideAccess: true,
    })

    const result = await payload.find({
      collection: 'catalog-profiles',
      overrideAccess: false,
      user: viewer,
      limit: 200,
    })

    // No job ran. The membership simply stopped being live, and the rule is a comparison.
    expect(result.docs.every((doc) => doc.isDemo === true)).toBe(true)
    expect(result.docs.map((doc) => doc.code)).not.toContain(listed.code)
  })

  it('takes a lapsed member off the catalogue without anything being scheduled', async () => {
    const memberships = await payload.find({
      collection: 'memberships',
      where: { member: { equals: listed.id } },
      limit: 1,
      overrideAccess: true,
    })
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

    await payload.update({
      collection: 'memberships',
      id: memberships.docs[0]!.id,
      data: { expiresAt: yesterday },
      overrideAccess: true,
    })

    // Read as staff, so this proves the card is out of the catalogue rather than proving
    // the reader lost access.
    const card = await cardFor(listed.id)
    expect(card?.publication).toBe(PUBLICATION.draft)

    // Restore for the withdrawal test below.
    const future = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString()
    await payload.update({
      collection: 'memberships',
      id: memberships.docs[0]!.id,
      data: { expiresAt: future },
      overrideAccess: true,
    })
    expect((await cardFor(listed.id))?.publication).toBe(PUBLICATION.live)
  })
})

describe('withdrawing consent', () => {
  it('clears the personal data instead of hiding it behind a flag', async () => {
    await payload.update({
      collection: 'members',
      id: listed.id,
      data: {
        catalogConsent: {
          granted: false,
          withdrawnAt: new Date().toISOString(),
        },
      },
    })

    // Read past every access rule: the question is what the database still holds, not what
    // a caller is shown.
    const card = await cardFor(listed.id)

    expect(card?.publication).toBe(PUBLICATION.withdrawn)
    expect(card?.city).toBeNull()
    expect(card?.profession).toBeNull()
    expect(card?.birthDate).toBeNull()
    expect(card?.honorific).toBeNull()
    expect(card?.visibleUntil).toBeNull()

    // The tombstone keeps the code, so it cannot be handed to somebody else.
    expect(card?.code).toBe(listed.code)
  })

  it('leaves the withdrawn card unreadable by another member', async () => {
    const result = await payload.find({
      collection: 'catalog-profiles',
      overrideAccess: false,
      user: viewer,
      limit: 200,
    })
    expect(result.docs.map((doc) => doc.code)).not.toContain(listed.code)
  })

  it('does not build a card for a member who has consented but is not verified', async () => {
    const unverified = await createMember(
      {
        email: 'catalog-unverified@chindo-date.local',
        password: 'unverified-not-a-secret',
        whatsapp: '628111222004',
      },
      {
        verification: 'menunggu_wawancara',
        catalogConsent: { granted: true, grantedAt: new Date().toISOString() },
      },
    )

    try {
      await grantMembership(unverified.id)
      // Their own copy promises every profile is verified, and every mockup card carries a
      // Verified mark. Consent alone is not enough.
      expect(await cardFor(unverified.id)).toBeNull()
    } finally {
      await payload.delete({ collection: 'entitlement-events', where: { member: { equals: unverified.id } } })
      await payload.delete({ collection: 'memberships', where: { member: { equals: unverified.id } } })
      await payload.delete({ collection: 'members', id: unverified.id })
    }
  })

  it('never lists a member who never consented, however complete their record', async () => {
    // `viewer` is verified, active and was given a membership, and has no consent on file.
    expect(await cardFor(viewer.id)).toBeNull()
  })

  it('takes the card with the member when the member is deleted', async () => {
    /*
     * Deleting a member is a data-subject right, and the foreign key is ON DELETE SET NULL —
     * so without a hook the card outlives the person, still `tayang`, still carrying their
     * city, profession and birth date, and no longer linked to anybody who could ask for it
     * to go.
     */
    const doomed = await createMember(
      {
        email: 'catalog-doomed@chindo-date.local',
        password: 'doomed-not-a-secret',
        whatsapp: '628111222005',
      },
      { catalogConsent: { granted: true, grantedAt: new Date().toISOString() } },
    )
    await grantMembership(doomed.id)

    const card = await cardFor(doomed.id)
    expect(card?.publication).toBe(PUBLICATION.live)

    await payload.delete({ collection: 'entitlement-events', where: { member: { equals: doomed.id } } })
    await payload.delete({ collection: 'memberships', where: { member: { equals: doomed.id } } })
    await payload.delete({ collection: 'members', id: doomed.id })

    const orphan = await payload.findByID({
      collection: 'catalog-profiles',
      id: card!.id,
      overrideAccess: true,
      disableErrors: true,
    })
    expect(orphan).toBeNull()
  })

  it('runs the sync idempotently — a second call writes nothing new', async () => {
    const before = await cardFor(listed.id)
    const id = await syncCatalogCard(payload, listed.id)
    const after = await cardFor(listed.id)

    expect(id).toBe(before?.id)
    expect(after?.updatedAt).toBe(before?.updatedAt)
  })
})
