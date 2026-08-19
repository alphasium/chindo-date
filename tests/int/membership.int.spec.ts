import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import {
  activeMembership,
  addMonths,
  daysRemaining,
  eventsFor,
  guaranteeDaysRemaining,
  isActive,
  membershipSummary,
  quotaFromEvents,
} from '@/lib/membership'
import type { Member, Membership, Package, User } from '@/payload-types'

/**
 * What these catch, stated as bugs rather than as features:
 *
 *  - An active membership that grants no quota, so every screen shows "0 dari 0" and looks
 *    like a member who used everything up.
 *  - An editor changing a package's duration and silently extending — or cutting short —
 *    every member who already paid. This is the single claim ADR-0013 rests on.
 *  - Two live memberships for one person, which makes "Paket Aktif" unanswerable. Tested
 *    through Payload AND by inserting straight into Postgres, because the hook and the index
 *    are two different guards and only one of them survives a race.
 *  - An admin quietly editing the audit log the refund conversation depends on.
 *  - A member reading another member's entitlements.
 *  - A membership whose end date has passed still counting as active — the failure a
 *    scheduled expiry job produces on the day it stops running.
 *
 * Nothing is mocked. `overrideAccess: false` with a `user` is the same path a page render
 * takes, and the raw-SQL test uses the adapter's own connection pool.
 */

const SUFFIX = 'membership-probe'
const PACKAGE_SLUG = `${SUFFIX}-hongxian`
const PACKAGE_QUOTA = 3
const PACKAGE_MONTHS = 6
const PACKAGE_GUARANTEE_DAYS = 90

let payload: Payload
let memberA: Member
let memberB: Member
let staffUser: User
let testPackage: Package

async function createMember(email: string, whatsapp: string, name: string): Promise<Member> {
  await payload.delete({ collection: 'members', where: { email: { equals: email } } })
  return payload.create({
    collection: 'members',
    data: {
      email,
      password: `${SUFFIX}-not-a-secret`,
      honorific: 'Ci',
      fullName: `${name} Testcase`,
      displayName: `${name} T.`,
      birthDate: new Date('1993-04-11').toISOString(),
      whatsapp,
      city: 'Yogyakarta',
      accountStatus: 'active',
      verification: 'terverifikasi',
    },
  })
}

/** A membership in the state a matchmaker leaves it in before money arrives. */
async function createPending(member: Member): Promise<Membership> {
  return payload.create({
    collection: 'memberships',
    data: {
      member: member.id,
      package: testPackage.id,
      status: 'menunggu_bayar',
      grantReason: 'pembayaran',
    },
  })
}

async function activate(membership: Membership): Promise<Membership> {
  return payload.update({
    collection: 'memberships',
    id: membership.id,
    data: { status: 'aktif' },
  })
}

async function deleteMembershipsFor(member: Member): Promise<void> {
  // Events first: they hold a required relationship to the membership row.
  await payload.delete({
    collection: 'entitlement-events',
    where: { member: { equals: member.id } },
  })
  await payload.delete({ collection: 'memberships', where: { member: { equals: member.id } } })
}

describe('entitlement arithmetic (no database)', () => {
  it('replays an event list into "2 dari 3"', () => {
    const quota = quotaFromEvents([
      { type: 'granted', delta: 3 },
      { type: 'consumed', delta: -1 },
    ])
    expect(quota).toEqual({ granted: 3, remaining: 2, consumed: 1 })
  })

  it('counts a carried-over grant towards the total, and a correction back into it', () => {
    // The upgrade path: one unused introduction moves across from the old package.
    const quota = quotaFromEvents([
      { type: 'granted', delta: 3 },
      { type: 'carried_over', delta: 1 },
      { type: 'consumed', delta: -2 },
      { type: 'returned', delta: 1 },
    ])
    // 3 granted + 1 carried + 1 returned = 5 available; 2 spent; 3 left.
    expect(quota).toEqual({ granted: 5, remaining: 3, consumed: 2 })
  })

  it('does not let a revocation inflate the granted total', () => {
    // `revoked` is negative and is NOT a credit type. Counting it as one would make the
    // card read "2 dari 1" — a smaller total than the number remaining.
    const quota = quotaFromEvents([
      { type: 'granted', delta: 3 },
      { type: 'revoked', delta: -1 },
    ])
    expect(quota.granted).toBe(3)
    expect(quota.remaining).toBe(2)
  })

  it('clamps a month-end start date instead of rolling into the next month', () => {
    // setMonth() turns 31 Jan + 1 month into 3 March, handing the member two free days and
    // printing a date their card cannot justify.
    expect(addMonths(new Date('2026-01-31T00:00:00Z'), 1).toISOString().slice(0, 10)).toBe(
      '2026-02-28',
    )
    expect(addMonths(new Date('2024-01-31T00:00:00Z'), 1).toISOString().slice(0, 10)).toBe(
      '2024-02-29',
    )
    expect(addMonths(new Date('2026-08-15T00:00:00Z'), 6).toISOString().slice(0, 10)).toBe(
      '2027-02-15',
    )
  })

  it('treats a past end date as expired even when the status still says aktif', () => {
    const now = new Date('2026-08-20T00:00:00Z')
    expect(isActive({ status: 'aktif', expiresAt: '2027-01-12T00:00:00Z' }, now)).toBe(true)
    expect(isActive({ status: 'aktif', expiresAt: '2026-08-19T00:00:00Z' }, now)).toBe(false)
    // Status alone is never enough in either direction.
    expect(isActive({ status: 'dibatalkan', expiresAt: '2027-01-12T00:00:00Z' }, now)).toBe(false)
    expect(isActive({ status: 'aktif', expiresAt: null }, now)).toBe(false)
  })

  it('reports no guarantee countdown when there is no guarantee', () => {
    const now = new Date('2026-08-20T00:00:00Z')
    expect(
      guaranteeDaysRemaining({ guaranteeDays: 0, guaranteeStartedAt: '2026-08-01T00:00:00Z' }, now),
    ).toBeNull()
    expect(guaranteeDaysRemaining({ guaranteeDays: 90, guaranteeStartedAt: null }, now)).toBeNull()
    // 90 days from 1 August, read on 20 August: 71 left. The mockup's "54 hari tersisa".
    expect(
      guaranteeDaysRemaining(
        { guaranteeDays: 90, guaranteeStartedAt: '2026-08-01T00:00:00Z' },
        now,
      ),
    ).toBe(71)
  })
})

/*
 * File-scope, not inside a describe. Vitest tears a suite's `afterAll` down as soon as that
 * suite finishes, so fixtures created inside the first describe are gone before the access
 * rules below run — which showed up as three tests failing on a null membership.
 */
beforeAll(async () => {
  payload = await getPayload({ config: await config })

  memberA = await createMember(`${SUFFIX}-a@chindo-date.local`, '628111222001', 'Amelia')
  memberB = await createMember(`${SUFFIX}-b@chindo-date.local`, '628111222002', 'Bella')

  const existingStaff = await payload.find({
    collection: 'users',
    where: { email: { equals: `${SUFFIX}-staff@chindo-date.local` } },
    limit: 1,
  })
  staffUser =
    existingStaff.docs[0] ??
    (await payload.create({
      collection: 'users',
      data: {
        email: `${SUFFIX}-staff@chindo-date.local`,
        password: `${SUFFIX}-staff-not-a-secret`,
        name: 'Probe Admin',
        roles: ['admin'],
      },
    }))

  await payload.delete({ collection: 'packages', where: { slug: { equals: PACKAGE_SLUG } } })
  testPackage = await payload.create({
    collection: 'packages',
    data: {
      nameZh: '红线',
      namePinyin: 'Hóngxiàn Probe',
      tier: 'Reguler',
      slug: PACKAGE_SLUG,
      durationMonths: PACKAGE_MONTHS,
      priceMember: 498000,
      priceNonMember: 598000,
      introductionQuota: PACKAGE_QUOTA,
      guaranteeDays: PACKAGE_GUARANTEE_DAYS,
      features: [{ text: '3x perkenalan terkurasi' }],
      order: 900,
    },
  })
})

afterAll(async () => {
  for (const member of [memberA, memberB]) {
    if (member) await deleteMembershipsFor(member)
  }
  await payload.delete({ collection: 'packages', where: { slug: { equals: PACKAGE_SLUG } } })
  await payload.delete({
    collection: 'members',
    where: { email: { in: [`${SUFFIX}-a@chindo-date.local`, `${SUFFIX}-b@chindo-date.local`] } },
  })
})

describe('memberships and the entitlement ledger', () => {
  it('grants the package quota as a ledger event when the membership is activated', async () => {
    const pending = await createPending(memberA)

    // Before activation there is nothing to spend. A pending membership is not entitlement.
    expect(await eventsFor(payload, pending.id)).toHaveLength(0)

    const active = await activate(pending)
    const events = await eventsFor(payload, active.id)

    expect(events).toHaveLength(1)
    expect(events[0].type).toBe('granted')
    expect(events[0].delta).toBe(PACKAGE_QUOTA)
    expect(quotaFromEvents(events)).toEqual({ granted: 3, remaining: 3, consumed: 0 })
  })

  it('snapshots the terms so a later package edit cannot rewrite a paid agreement', async () => {
    const active = await activeMembership(payload, memberA.id)
    expect(active).not.toBeNull()

    const agreedExpiry = active!.expiresAt
    const agreedGuarantee = active!.guaranteeDays
    expect(agreedGuarantee).toBe(PACKAGE_GUARANTEE_DAYS)
    // 6 months from the activation date, not an arbitrary value.
    expect(new Date(agreedExpiry!).toISOString().slice(0, 10)).toBe(
      addMonths(new Date(active!.startedAt!), PACKAGE_MONTHS).toISOString().slice(0, 10),
    )

    // An editor doubles the duration and drops the guarantee in the admin panel.
    await payload.update({
      collection: 'packages',
      id: testPackage.id,
      data: { durationMonths: 12, guaranteeDays: 0 },
    })

    const reread = await payload.findByID({ collection: 'memberships', id: active!.id })
    expect(reread.expiresAt).toBe(agreedExpiry)
    expect(reread.guaranteeDays).toBe(agreedGuarantee)

    // Put it back so later tests see the package they expect.
    await payload.update({
      collection: 'packages',
      id: testPackage.id,
      data: { durationMonths: PACKAGE_MONTHS, guaranteeDays: PACKAGE_GUARANTEE_DAYS },
    })
  })

  it('refuses a second active membership through Payload, with a message naming the conflict', async () => {
    const second = await createPending(memberA)
    await expect(activate(second)).rejects.toThrow(/already has an active membership/)
    await payload.delete({ collection: 'memberships', id: second.id })
  })

  it('refuses a second active membership at the database level, where a race would land', async () => {
    /*
     * The hook above runs a SELECT and then an INSERT. Two staff activating at the same
     * moment both pass the SELECT. This inserts straight through the adapter's pool,
     * skipping Payload entirely, which is the only way to prove the partial unique index
     * is doing the work the hook cannot.
     */
    const pool = (
      payload.db as unknown as {
        pool: { query: (text: string, values: unknown[]) => Promise<unknown> }
      }
    ).pool

    await expect(
      pool.query(
        `INSERT INTO memberships (member_id, package_id, status, grant_reason, started_at, expires_at, updated_at, created_at)
         VALUES ($1, $2, 'aktif', 'manual', now(), now() + interval '30 days', now(), now())`,
        [memberA.id, testPackage.id],
      ),
    ).rejects.toThrow(/memberships_one_active_per_member_idx/)
  })

  it('allows a second membership once the first is superseded', async () => {
    // The upgrade path. The index is partial, so history is unconstrained.
    const active = await activeMembership(payload, memberA.id)
    await payload.update({
      collection: 'memberships',
      id: active!.id,
      data: { status: 'digantikan' },
    })

    const upgrade = await payload.create({
      collection: 'memberships',
      data: {
        member: memberA.id,
        package: testPackage.id,
        status: 'aktif',
        grantReason: 'upgrade',
        supersedes: active!.id,
      },
    })

    expect(upgrade.status).toBe('aktif')
    expect((await activeMembership(payload, memberA.id))!.id).toBe(upgrade.id)

    // Restore: the superseded row goes back to being the live one for the tests below.
    await payload.delete({
      collection: 'entitlement-events',
      where: { membership: { equals: upgrade.id } },
    })
    await payload.delete({ collection: 'memberships', id: upgrade.id })
    await payload.update({ collection: 'memberships', id: active!.id, data: { status: 'aktif' } })
  })

  it('does not grant quota twice when an existing membership is re-saved', async () => {
    const active = await activeMembership(payload, memberA.id)
    await payload.update({
      collection: 'memberships',
      id: active!.id,
      data: { notes: 'disentuh lagi' },
    })

    const events = await eventsFor(payload, active!.id)
    expect(events.filter((event) => event.type === 'granted')).toHaveLength(1)
  })

  it('consumes quota by appending an event, never by changing a total', async () => {
    const active = await activeMembership(payload, memberA.id)
    const before = quotaFromEvents(await eventsFor(payload, active!.id))

    await payload.create({
      collection: 'entitlement-events',
      data: {
        member: memberA.id,
        membership: active!.id,
        type: 'consumed',
        delta: -1,
        reason: 'Perkenalan dengan CD-9999, kontak ditukar',
        occurredAt: new Date().toISOString(),
      },
    })

    const events = await eventsFor(payload, active!.id)
    const after = quotaFromEvents(events)

    expect(after.remaining).toBe(before.remaining - 1)
    // The grant is untouched — "2 dari 3" still knows what the 3 was.
    expect(after.granted).toBe(before.granted)
    expect(events.find((event) => event.type === 'granted')!.delta).toBe(PACKAGE_QUOTA)
  })

  it('refuses to update an entitlement event, even as an admin', async () => {
    const active = await activeMembership(payload, memberA.id)
    const [event] = await eventsFor(payload, active!.id)

    await expect(
      payload.update({
        collection: 'entitlement-events',
        id: event.id,
        data: { delta: 99, reason: 'diubah diam-diam' },
        overrideAccess: false,
        user: staffUser,
      }),
    ).rejects.toThrow()
  })

  it('refuses to delete an entitlement event, even as an admin', async () => {
    const active = await activeMembership(payload, memberA.id)
    const [event] = await eventsFor(payload, active!.id)

    await expect(
      payload.delete({
        collection: 'entitlement-events',
        id: event.id,
        overrideAccess: false,
        user: staffUser,
      }),
    ).rejects.toThrow()
  })

  it('expires a membership the moment its date passes, with nothing scheduled', async () => {
    const active = await activeMembership(payload, memberA.id)
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

    await payload.update({
      collection: 'memberships',
      id: active!.id,
      data: { expiresAt: yesterday },
    })

    // Same call, no job run in between, no cache cleared.
    expect(await activeMembership(payload, memberA.id)).toBeNull()
    expect(await membershipSummary(payload, memberA.id)).toBeNull()
    expect(daysRemaining(yesterday)).toBeLessThanOrEqual(0)

    // The row and its ledger survive — an expired membership is history, not a deletion.
    const stillThere = await payload.findByID({ collection: 'memberships', id: active!.id })
    expect(stillThere.status).toBe('aktif')
    expect((await eventsFor(payload, active!.id)).length).toBeGreaterThan(0)
  })

  it('summarises the portal cards from the ledger, not from stored totals', async () => {
    const pending = await createPending(memberB)
    await activate(pending)

    const summary = await membershipSummary(payload, memberB.id)
    expect(summary).not.toBeNull()
    expect(summary!.package?.namePinyin).toBe('Hóngxiàn Probe')
    expect(summary!.quota).toEqual({ granted: 3, remaining: 3, consumed: 0 })
    expect(summary!.guaranteeDaysLeft).toBe(PACKAGE_GUARANTEE_DAYS)
    expect(summary!.daysUntilExpiry).toBeGreaterThan(0)
  })
})

describe('membership access rules', () => {
  it('refuses memberships to an anonymous visitor outright', async () => {
    await expect(
      payload.find({ collection: 'memberships', overrideAccess: false }),
    ).rejects.toThrow(/not allowed/i)
    await expect(
      payload.find({ collection: 'entitlement-events', overrideAccess: false }),
    ).rejects.toThrow(/not allowed/i)
  })

  it('shows a member only their own memberships and events', async () => {
    const memberships = await payload.find({
      collection: 'memberships',
      overrideAccess: false,
      user: memberB,
      limit: 100,
    })
    expect(memberships.totalDocs).toBeGreaterThan(0)
    for (const membership of memberships.docs) {
      const owner = typeof membership.member === 'object' ? membership.member.id : membership.member
      expect(owner).toBe(memberB.id)
    }

    const events = await payload.find({
      collection: 'entitlement-events',
      overrideAccess: false,
      user: memberB,
      limit: 100,
    })
    expect(events.totalDocs).toBeGreaterThan(0)
    for (const event of events.docs) {
      const owner = typeof event.member === 'object' ? event.member.id : event.member
      expect(owner).toBe(memberB.id)
    }
  })

  it('hides staff notes on a membership from the member it belongs to', async () => {
    const active = await activeMembership(payload, memberB.id)
    await payload.update({
      collection: 'memberships',
      id: active!.id,
      data: { notes: 'Catatan internal soal pembayaran.' },
    })

    const asMember = await payload.find({
      collection: 'memberships',
      overrideAccess: false,
      user: memberB,
      where: { id: { equals: active!.id } },
    })
    expect(asMember.docs[0]).toBeDefined()
    expect(asMember.docs[0]).not.toHaveProperty('notes')
  })

  it('does not let a member create or alter their own entitlement', async () => {
    const active = await activeMembership(payload, memberB.id)

    await expect(
      payload.create({
        collection: 'entitlement-events',
        overrideAccess: false,
        user: memberB,
        data: {
          member: memberB.id,
          membership: active!.id,
          type: 'granted',
          delta: 99,
          reason: 'jatah tambahan untuk diri sendiri',
          occurredAt: new Date().toISOString(),
        },
      }),
    ).rejects.toThrow()

    await expect(
      payload.update({
        collection: 'memberships',
        overrideAccess: false,
        user: memberB,
        id: active!.id,
        data: { expiresAt: new Date('2030-01-01').toISOString() },
      }),
    ).rejects.toThrow()
  })
})
