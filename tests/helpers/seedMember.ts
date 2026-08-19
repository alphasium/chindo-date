import { getPayload } from 'payload'

import config from '../../src/payload.config.js'

export const testMember = {
  email: 'e2e-member@chindo-date.local',
  password: 'e2e-member-not-a-secret',
  whatsapp: '628111999001',
  displayName: 'Elin E.',
}

/** The package the seeded member is given, so the portal assertions know what to expect. */
export const testPackage = {
  slug: 'e2e-hongxian',
  namePinyin: 'Hóngxiàn E2E',
  nameZh: '红线',
  durationMonths: 6,
  introductionQuota: 3,
  guaranteeDays: 90,
}

/** Creates the e2e member from scratch, so a previous run cannot make this one pass. */
export async function seedTestMember(): Promise<string> {
  const payload = await getPayload({ config: await config })

  await payload.delete({ collection: 'members', where: { email: { equals: testMember.email } } })

  const created = await payload.create({
    collection: 'members',
    data: {
      email: testMember.email,
      password: testMember.password,
      honorific: 'Ci',
      fullName: 'Elin E2E Testcase',
      displayName: testMember.displayName,
      birthDate: new Date('1994-03-02').toISOString(),
      whatsapp: testMember.whatsapp,
      city: 'Yogyakarta',
      accountStatus: 'active',
      verification: 'terverifikasi',
    },
  })

  return created.code as string
}

/**
 * Gives the seeded member a live membership with one introduction already used.
 *
 * Deliberately NOT a clean 3-of-3: an off-by-one in the ledger arithmetic would pass a
 * full-quota assertion and fail a real member. The event is written the way Stage 4 will
 * write it, so the portal is reading the same shape of data production would hold.
 */
export async function seedTestMembership(): Promise<{ remaining: number; granted: number }> {
  const payload = await getPayload({ config: await config })

  const member = await payload.find({
    collection: 'members',
    where: { email: { equals: testMember.email } },
    limit: 1,
  })
  const memberId = member.docs[0]?.id
  if (!memberId) throw new Error('[SEED][ERROR] seedTestMembership called before seedTestMember')

  await payload.delete({ collection: 'packages', where: { slug: { equals: testPackage.slug } } })
  const pkg = await payload.create({
    collection: 'packages',
    data: {
      nameZh: testPackage.nameZh,
      namePinyin: testPackage.namePinyin,
      tier: 'Reguler',
      slug: testPackage.slug,
      durationMonths: testPackage.durationMonths,
      priceMember: 498000,
      priceNonMember: 598000,
      introductionQuota: testPackage.introductionQuota,
      guaranteeDays: testPackage.guaranteeDays,
      features: [{ text: '3x perkenalan terkurasi' }],
      order: 990,
    },
  })

  // Activation writes the `granted` event through the collection hook — the same path a
  // matchmaker takes in the admin panel, not a hand-built row.
  const membership = await payload.create({
    collection: 'memberships',
    data: {
      member: memberId,
      package: pkg.id,
      status: 'aktif',
      grantReason: 'pembayaran',
    },
  })

  await payload.create({
    collection: 'entitlement-events',
    data: {
      member: memberId,
      membership: membership.id,
      type: 'consumed',
      delta: -1,
      reason: 'Perkenalan e2e, kontak ditukar',
      occurredAt: new Date().toISOString(),
    },
  })

  return { granted: testPackage.introductionQuota, remaining: testPackage.introductionQuota - 1 }
}

export async function cleanupTestMember(): Promise<void> {
  const payload = await getPayload({ config: await config })

  const member = await payload.find({
    collection: 'members',
    where: { email: { equals: testMember.email } },
    limit: 1,
  })
  const memberId = member.docs[0]?.id

  if (memberId) {
    // Events first: they carry a required relationship to the membership row.
    await payload.delete({ collection: 'entitlement-events', where: { member: { equals: memberId } } })
    await payload.delete({ collection: 'memberships', where: { member: { equals: memberId } } })
  }

  await payload.delete({ collection: 'packages', where: { slug: { equals: testPackage.slug } } })
  await payload.delete({ collection: 'members', where: { email: { equals: testMember.email } } })
}
