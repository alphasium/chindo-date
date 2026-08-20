import type { Access, CollectionConfig } from 'payload'

import { isMember, isStaff, never } from '@/access'
import { STATE, partyWhere } from '@/lib/introduction'

/**
 * Every move an introduction made, as an append-only log. Designed in ADR-0015.
 *
 * WHY A SECOND LOG RATHER THAN MORE ROWS IN `entitlement-events`
 *
 * Every row of the entitlement ledger carries a signed `delta` whose sum IS the member's
 * remaining quota. A transition worth nothing would be noise inside the only number that
 * table exists to produce. These two logs answer different questions: that one answers
 * "how many introductions has this member paid for and used", this one answers "who moved
 * this introduction, when, and from what".
 *
 * `update` and `delete` are refused for EVERYBODY, admins included, for the same reason
 * they are on `entitlement-events`: an audit log its own custodian can edit is not one. A
 * wrong row is corrected by the next row, and both stay on the record.
 *
 * WHY THE TWO MEMBERS ARE COPIED ONTO EVERY ROW
 *
 * So that a member's whole introduction history reads in one query, and so that the read
 * rule below is a comparison rather than a subquery. Same reason `entitlement-events`
 * copies `member` off the membership.
 *
 * ERASURE IS UNRESOLVED, and this is now the third append-only table. A deletion request
 * under UU No. 27/2022 meets three tables nobody can delete from. That is design item 5 in
 * docs/product/phase-2-plan.md, and it got more urgent with this collection.
 */

/** A party to the introduction, or staff. Nobody else sees a transition happened at all. */
const introductionEventRead: Access = ({ req }) => {
  if (isStaff(req.user)) return true

  const user = req.user
  if (isMember(user) && user?.id != null) return partyWhere(user.id)
  return false
}

const STATE_OPTIONS = [
  { label: 'Diajukan', value: STATE.raised },
  { label: 'Menunggu persetujuan', value: STATE.awaitingConsent },
  { label: 'Disetujui', value: STATE.approved },
  { label: 'Berjalan', value: STATE.running },
  { label: 'Selesai', value: STATE.closed },
  { label: 'Ditolak', value: STATE.declined },
  { label: 'Dibatalkan', value: STATE.cancelled },
]

export const IntroductionEvents: CollectionConfig = {
  slug: 'introduction-events',
  labels: { singular: 'Riwayat Perkenalan', plural: 'Riwayat Perkenalan' },
  access: {
    read: introductionEventRead,
    /*
     * Written by the `afterChange` hook on `introductions`, which passes `req` and therefore
     * runs as whoever made the change. `create: never` would refuse its own hook, so this is
     * the one operation left open — and the hook is the only thing that calls it, because
     * nothing else has a reason to claim a transition happened.
     */
    create: ({ req }) => isStaff(req.user) || isMember(req.user),
    update: never,
    delete: never,
  },
  defaultSort: '-occurredAt',
  admin: {
    useAsTitle: 'toState',
    defaultColumns: ['introduction', 'fromState', 'toState', 'occurredAt', 'staffActor'],
    group: 'Perkenalan',
    description:
      'Catatan permanen setiap perpindahan status. Tidak dapat diubah atau dihapus oleh ' +
      'siapa pun, termasuk admin.',
  },
  fields: [
    {
      name: 'introduction',
      label: 'Perkenalan',
      type: 'relationship',
      relationTo: 'introductions',
      index: true,
      maxDepth: 0,
      /*
       * None of the three relationships below is `required`, for the reason given on
       * `Introductions.member`: a NOT NULL column with an `ON DELETE SET NULL` foreign key
       * makes the cascade fail, so marking them required would mean no member could ever be
       * deleted once they had a history. A history row that outlives its subject, holding
       * only the fact that a transition happened and when, is the correct end state of an
       * erasure — and the hook that writes them refuses to write one with either party
       * missing, so they are never null on the way in.
       */
    },
    {
      type: 'row',
      fields: [
        {
          name: 'member',
          label: 'Untuk Member',
          type: 'relationship',
          relationTo: 'members',
          index: true,
          maxDepth: 0,
          admin: { width: '50%' },
        },
        {
          name: 'candidate',
          label: 'Kandidat',
          type: 'relationship',
          relationTo: 'members',
          index: true,
          maxDepth: 0,
          admin: { width: '50%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'fromState',
          label: 'Dari',
          type: 'select',
          options: STATE_OPTIONS,
          admin: { width: '50%', description: 'Kosong pada baris pertama — perkenalan baru.' },
        },
        {
          name: 'toState',
          label: 'Menjadi',
          type: 'select',
          required: true,
          index: true,
          options: STATE_OPTIONS,
          admin: { width: '50%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'staffActor',
          label: 'Oleh staf',
          type: 'relationship',
          relationTo: 'users',
          maxDepth: 0,
          admin: { width: '50%', description: 'Kosong bila member sendiri yang menjawab.' },
        },
        {
          name: 'memberActor',
          label: 'Oleh member',
          type: 'relationship',
          relationTo: 'members',
          maxDepth: 0,
          /*
           * Two actor fields rather than one polymorphic pair, because "which staff member"
           * and "which member" are asked separately: the first is an accountability question
           * for the team, the second is evidence that a consent came from the person.
           */
          admin: { width: '50%' },
        },
      ],
    },
    {
      name: 'occurredAt',
      label: 'Terjadi pada',
      type: 'date',
      required: true,
      index: true,
      defaultValue: () => new Date().toISOString(),
      admin: { date: { pickerAppearance: 'dayAndTime' } },
    },
  ],
}
