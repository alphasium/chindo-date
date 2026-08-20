import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { Member } from '@/payload-types'

/**
 * What these catch: a member being treated as staff.
 *
 * There are now two auth collections, so `req.user` is truthy for members too. Every
 * Phase 1 access rule that asked "is anyone logged in" would, unchanged, hand a member the
 * unpublished legal pages, every real catalogue card and every other member's phone
 * number. These tests query the real collections as a real member and assert they do not.
 *
 * Nothing is mocked. `overrideAccess: false` with a `user` is exactly what a page render
 * does, so these exercise the same path the application uses.
 */

const MEMBER_A = { email: 'access-probe-a@chindo-date.local', password: 'probe-a-not-a-secret' }
const MEMBER_B = { email: 'access-probe-b@chindo-date.local', password: 'probe-b-not-a-secret' }

let payload: Payload
let memberA: Member
let memberB: Member

async function createMember(email: string, password: string, whatsapp: string, name: string) {
  await payload.delete({ collection: 'members', where: { email: { equals: email } } })
  return payload.create({
    collection: 'members',
    data: {
      email,
      password,
      honorific: 'Ci',
      fullName: `${name} Testcase`,
      displayName: `${name} T.`,
      birthDate: new Date('1995-06-15').toISOString(),
      whatsapp,
      city: 'Yogyakarta',
      accountStatus: 'active',
      verification: 'terverifikasi',
      interviewNotes: 'Catatan internal yang tidak boleh dibaca member.',
    },
  })
}

describe('member access rules', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    memberA = await createMember(MEMBER_A.email, MEMBER_A.password, '628111000001', 'Amelia')
    memberB = await createMember(MEMBER_B.email, MEMBER_B.password, '628111000002', 'Bella')
  })

  afterAll(async () => {
    for (const email of [MEMBER_A.email, MEMBER_B.email]) {
      await payload.delete({ collection: 'members', where: { email: { equals: email } } })
    }
  })

  it('assigns a unique, sequential member code on creation', () => {
    expect(memberA.code).toMatch(/^CD-\d{4}$/)
    expect(memberB.code).toMatch(/^CD-\d{4}$/)
    expect(memberA.code).not.toBe(memberB.code)
  })

  it('refuses to create a second member with the same WhatsApp number', async () => {
    // One person with two accounts is one person with two introduction quotas.
    await expect(
      createMember('access-probe-c@chindo-date.local', 'probe-c-not-a-secret', '628111000001', 'Clara'),
    ).rejects.toThrow()
  })

  it('refuses the member collection to an anonymous visitor outright', async () => {
    // Stricter than "returns an empty page": `selfOrStaff` returns false rather than a
    // `where`, so Payload rejects the query instead of running it. An anonymous caller
    // cannot even learn how many members exist.
    await expect(payload.find({ collection: 'members', overrideAccess: false })).rejects.toThrow(
      /not allowed/i,
    )
  })

  it('shows a member only their own record, never another member', async () => {
    const result = await payload.find({
      collection: 'members',
      overrideAccess: false,
      user: memberA,
    })

    expect(result.totalDocs).toBe(1)
    expect(result.docs[0]?.id).toBe(memberA.id)
    expect(result.docs.map((doc) => doc.email)).not.toContain(MEMBER_B.email)
  })

  it('hides staff interview notes from the member they are about', async () => {
    const result = await payload.find({
      collection: 'members',
      overrideAccess: false,
      user: memberA,
      where: { id: { equals: memberA.id } },
    })

    expect(result.docs[0]).toBeDefined()
    // Field-level access: the member reads their own record, minus the staff-only fields.
    expect(result.docs[0]).not.toHaveProperty('interviewNotes')
  })

  it('does not let a member read unpublished pages', async () => {
    // The Phase 1 rule was `if (req.user) return true`. A member is a user.
    const asMember = await payload.find({
      collection: 'pages',
      overrideAccess: false,
      user: memberA,
      limit: 100,
    })
    const unpublished = asMember.docs.filter((page) => page.published !== true)
    expect(unpublished).toHaveLength(0)
  })

  it('does not let a member without a live membership read real catalogue cards', async () => {
    /*
     * The Phase 1 rule was `if (req.user) return true`, and a member is a user. From Stage 2
     * a member with a live membership DOES read real cards — this member has none, so they
     * fall back to what an anonymous visitor sees (ADR-0014). The catalogue rule proper is
     * exercised in catalog.int.spec.ts.
     */
    const asMember = await payload.find({
      collection: 'catalog-profiles',
      overrideAccess: false,
      user: memberA,
      limit: 100,
    })
    const real = asMember.docs.filter((profile) => profile.isDemo !== true)
    expect(real).toHaveLength(0)
  })

  it('does not let a member create CMS content', async () => {
    await expect(
      payload.create({
        collection: 'faq-items',
        overrideAccess: false,
        user: memberA,
        data: {
          question: 'Bisakah member menulis di sini?',
          answer: 'Seharusnya tidak.',
          published: false,
          order: 999,
        },
      }),
    ).rejects.toThrow()
  })
})
