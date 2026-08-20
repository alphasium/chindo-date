import type { Access, CollectionConfig, FieldAccess } from 'payload'

import { adminOnly, isMember, isStaff } from '@/access'
import {
  CONSENT_FIELD,
  DECISION,
  ORIGIN,
  STATE,
  partyWhere,
  sideOf,
  type IntroductionData,
  type IntroductionState,
  type Party,
} from '@/lib/introduction'
import {
  assertDistinctParties,
  onCreate,
  onStateChanged,
  onUpdate,
} from '@/lib/introductionFlow'

/**
 * One introduction between two members, from first interest to follow-up. Designed in
 * ADR-0015.
 *
 * WHAT THIS RECORD IS FOR, BEYOND RUNNING THE WORKFLOW
 *
 * The client publishes a refund promise — "dana kembali 100% bila tak ada rekomendasi sesuai
 * kriteria dalam 90 hari" — and their admin dashboard counts the claims monthly. So this row
 * has to answer two questions long after the fact: was a recommendation actually made, and
 * did it match the criteria the member had stated AT THE TIME. Criteria change; that is why
 * `match` is a snapshot and not a live comparison.
 *
 * It also has to answer "were both consents in before contact moved", because the mockup
 * states "100% Kontak Ditukar Atas Persetujuan" as a headline figure.
 *
 * TWO PARTIES, NAMED BY ROLE
 *
 *   `member`    — the side this introduction is FOR. Their quota pays for it.
 *   `candidate` — the other side.
 *
 * `origin` records which of them set it moving. Both origins produce the same record, so a
 * matchmaker's recommendation and a member's own interest are one state machine, not two.
 *
 * CONTACT DETAILS ARE GRANTED BY THIS ROW, NOT LOOKED UP
 *
 * Neither party can read the other out of `members` — that collection is `selfOrStaff`. At
 * the exchange this row is written with two snapshots, each readable by exactly one party
 * and only once `sharedAt` is set. Before that, each side sees the other as the anonymised
 * catalogue card ADR-0014 already built.
 *
 * The field rules below all answer FALSE when there is no document, and that is load-bearing
 * rather than defensive. Payload calls field read access a second time, without a document,
 * to decide whether a field may appear in a `where` clause
 * (database/queryValidation/validateSearchParams.js:118-133, and see
 * utilities/getEntityPermissions/getEntityPermissions.js:21-25 for the missing `doc`). A rule
 * that said "true" there would keep the value out of the response body while leaving
 * `?where[contactForMember][whatsapp][like]=0812` open as a way to guess at it.
 *
 * STATE IS ONLY EVER SET BY A LEGAL TRANSITION
 *
 * Staff move the state — from the admin panel, the API, or our own code, all through the
 * same `beforeChange` hook, which refuses an illegal jump and runs the side effects that
 * belong to the move. Members never set it. Two moves are derived rather than clicked:
 * both sides agreeing produces `disetujui`, and either side refusing produces `ditolak`,
 * because those are functions of the consents rather than decisions anybody makes twice.
 */

/**
 * A field only this side of the introduction may read.
 *
 * No document means no. See the header — this rule is asked twice, and the second time is
 * about whether the field may be used to filter a query.
 */
function partyFieldRead(side: Party): FieldAccess {
  return ({ req, doc }) => {
    if (isStaff(req.user)) return true
    if (!doc) return false
    return sideOf(doc, req.user?.id) === side
  }
}

/** Contact details: the right party, and only after the exchange actually happened. */
function contactFieldRead(side: Party): FieldAccess {
  return ({ req, doc }) => {
    if (isStaff(req.user)) return true
    if (!doc) return false
    const row = doc as IntroductionData
    if (!row.sharedAt) return false
    return sideOf(doc, req.user?.id) === side
  }
}

/**
 * Who may see which rows.
 *
 * A `where` rather than `true`, so a member listing introductions receives their own and
 * nothing else — the same reason `memberScopedOrStaff` returns one.
 */
const introductionRead: Access = ({ req }) => {
  if (isStaff(req.user)) return true
  const user = req.user
  if (isMember(user) && user?.id != null) return partyWhere(user.id)
  return false
}

/** A member may create their own interest; staff create recommendations. */
const introductionCreate: Access = ({ req }) => {
  if (isStaff(req.user)) return true
  return isMember(req.user) && req.user?.id != null
}

/**
 * A member may update a row they are party to — and the `beforeChange` hook then refuses
 * everything except their own consent decision.
 *
 * Splitting it this way is deliberate: the access rule decides WHICH ROWS, and the hook
 * decides WHICH FIELDS with a message saying why. An access rule that returned false would
 * give a member a bare 403 for touching a field they were never told about.
 */
const introductionUpdate: Access = ({ req }) => {
  if (isStaff(req.user)) return true
  const user = req.user
  if (isMember(user) && user?.id != null) return partyWhere(user.id)
  return false
}

export const Introductions: CollectionConfig = {
  slug: 'introductions',
  labels: { singular: 'Perkenalan', plural: 'Perkenalan' },
  access: {
    read: introductionRead,
    create: introductionCreate,
    update: introductionUpdate,
    // Consents and a contact disclosure are recorded here. Cancelling sets `dibatalkan`;
    // deletion is an admin act for genuine mistakes, as with memberships.
    delete: adminOnly,
  },
  defaultSort: 'raisedAt',
  admin: {
    useAsTitle: 'id',
    // Queue order: the oldest untouched one first, and the state column is the filter a
    // matchmaker works from. A bespoke queue screen would be a second UI to keep in step
    // with the state machine below.
    defaultColumns: ['state', 'member', 'candidate', 'origin', 'raisedAt', 'matchmaker'],
    group: 'Perkenalan',
    description:
      'Satu baris per pasangan. Kontak hanya tertulis di sini setelah kedua pihak setuju, ' +
      'dan setiap pihak hanya bisa membaca kontak lawannya.',
  },
  hooks: {
    beforeValidate: [
      ({ data, originalDoc }) => {
        if (!data) return data
        assertDistinctParties(data as IntroductionData, originalDoc as IntroductionData)
        return data
      },
    ],
    beforeChange: [
      async ({ data, originalDoc, req, operation }) => {
        return operation === 'create'
          ? await onCreate(data as IntroductionData, req)
          : await onUpdate(data as IntroductionData, originalDoc as IntroductionData, req)
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req, operation }) => {
        const from =
          operation === 'create' ? null : ((previousDoc?.state ?? null) as IntroductionState | null)
        await onStateChanged(doc, from, req)
        return doc
      },
    ],
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'member',
          label: 'Untuk Member',
          type: 'relationship',
          relationTo: 'members',
          /*
           * NOT `required`, and that is not laxness. Payload gives every relationship an
           * `ON DELETE SET NULL` foreign key, so a NOT NULL column here would make Postgres
           * refuse the cascade and deleting a member would fail outright — which is exactly
           * what `memberships.member_id` does today (see design item 5). A row that has
           * outlived one of its parties is the correct end state of an erasure. Both parties
           * are still mandatory to CREATE one — `onCreate` refuses otherwise, naming the
           * missing side, so the admin panel and the API both say so.
           */
          index: true,
          /*
           * The id is readable by the two parties — they are already in an introduction with
           * each other — but the record behind it never is. `maxDepth: 0` stops the member
           * row being fetched to fill this in, so a party holds an opaque number and nothing
           * else: `members` is `selfOrStaff`, and `catalog-profiles.member` is staff-only, so
           * there is nothing to join that number against.
           */
          maxDepth: 0,
          admin: { width: '50%', description: 'Pihak yang jatah perkenalannya terpakai.' },
        },
        {
          name: 'candidate',
          label: 'Kandidat',
          type: 'relationship',
          relationTo: 'members',
          // Not `required`, for the reason given on `member`.
          index: true,
          maxDepth: 0,
          admin: {
            width: '50%',
            description: 'Diisi otomatis dari kartu katalog saat member mengajukan minat.',
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'memberCard',
          label: 'Kartu Member',
          type: 'relationship',
          relationTo: 'catalog-profiles',
          /*
           * What each side is shown of the other. Stored rather than looked up because
           * `catalog-profiles.member` is staff-only, so a member cannot query "the card
           * belonging to member 42" — and should not be able to.
           *
           * NOT `required`, though `onCreate` refuses a row without one. Deleting a member
           * deletes their card, and the foreign key nulls this — marking it required would
           * mean every later write to that row failed validation over a card whose absence
           * is the correct outcome of an erasure.
           *
           * `maxDepth: 0`, so neither card is ever populated in place. ADR-0014's catalogue
           * rule deliberately hides a member's OWN card from them, and populating this one
           * for the member it belongs to makes the whole request fail rather than the field
           * come back empty. The pages fetch the counterpart's card in its own query, which
           * is the only one they need and the one that rule allows.
           */
          maxDepth: 0,
          admin: { width: '50%', readOnly: true },
        },
        {
          name: 'candidateCard',
          label: 'Kartu Kandidat',
          type: 'relationship',
          relationTo: 'catalog-profiles',
          // Not `required`, and never populated — both for the reasons given on `memberCard`.
          maxDepth: 0,
          admin: {
            width: '50%',
            description: 'Kartu yang diklik member. Dari sinilah kandidat ditentukan.',
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'state',
          label: 'Status',
          type: 'select',
          required: true,
          index: true,
          defaultValue: STATE.raised,
          options: [
            { label: 'Diajukan', value: STATE.raised },
            { label: 'Menunggu persetujuan', value: STATE.awaitingConsent },
            { label: 'Disetujui — kontak belum ditukar', value: STATE.approved },
            { label: 'Berjalan', value: STATE.running },
            { label: 'Selesai', value: STATE.closed },
            { label: 'Ditolak', value: STATE.declined },
            { label: 'Dibatalkan', value: STATE.cancelled },
          ],
          admin: {
            width: '50%',
            description:
              'Hanya bisa berpindah mengikuti alur. "Disetujui" berarti kedua pihak sudah ' +
              'setuju tetapi kontak BELUM ditukar — menukar kontak adalah langkah terpisah.',
          },
        },
        {
          name: 'origin',
          label: 'Asal',
          type: 'select',
          required: true,
          index: true,
          defaultValue: ORIGIN.matchmakerRecommendation,
          options: [
            { label: 'Minat member', value: ORIGIN.memberInterest },
            { label: 'Rekomendasi matchmaker', value: ORIGIN.matchmakerRecommendation },
          ],
          admin: { width: '50%' },
        },
      ],
    },
    consentGroup('member', 'Persetujuan Member'),
    consentGroup('candidate', 'Persetujuan Kandidat'),
    {
      name: 'match',
      label: 'Kesesuaian Kriteria',
      type: 'group',
      /*
       * The member's own stated criteria, so the member may read it and the candidate may
       * not. It is snapshotted when the introduction is put to the parties, because a refund
       * argument months later cannot be settled against criteria as they read today.
       */
      access: { read: partyFieldRead('member') },
      admin: {
        description:
          'Disalin saat perkenalan diajukan ke kedua pihak. Inilah bukti "rekomendasi ' +
          'sesuai kriteria" untuk Jaminan 90 Hari.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'ageMin', label: 'Usia min.', type: 'number', admin: { width: '25%' } },
            { name: 'ageMax', label: 'Usia maks.', type: 'number', admin: { width: '25%' } },
            {
              name: 'relationshipGoal',
              label: 'Tujuan hubungan',
              type: 'text',
              admin: { width: '50%' },
            },
          ],
        },
        { name: 'cities', label: 'Domisili diminta', type: 'text' },
        {
          type: 'row',
          fields: [
            { name: 'ageMet', label: 'Usia sesuai', type: 'checkbox', admin: { width: '25%' } },
            { name: 'cityMet', label: 'Domisili sesuai', type: 'checkbox', admin: { width: '25%' } },
            { name: 'goalMet', label: 'Tujuan sesuai', type: 'checkbox', admin: { width: '25%' } },
            {
              name: 'meetsStatedCriteria',
              label: 'Sesuai seluruh kriteria',
              type: 'checkbox',
              admin: { width: '25%' },
            },
          ],
        },
        {
          name: 'rationale',
          label: 'Alasan matchmaker',
          type: 'textarea',
          admin: {
            description:
              'Wajib saat perkenalan diajukan ke kedua pihak. Tanpa ini tidak ada yang bisa ' +
              'dijawab saat klaim jaminan masuk.',
          },
        },
        { name: 'assessedAt', label: 'Dinilai pada', type: 'date', admin: { readOnly: true } },
      ],
    },
    contactGroup('member', 'Kontak untuk Member'),
    contactGroup('candidate', 'Kontak untuk Kandidat'),
    {
      type: 'row',
      fields: [
        {
          name: 'raisedAt',
          label: 'Diajukan pada',
          type: 'date',
          required: true,
          defaultValue: () => new Date().toISOString(),
          admin: { width: '33%', date: { pickerAppearance: 'dayAndTime' } },
        },
        {
          name: 'sharedAt',
          label: 'Kontak ditukar pada',
          type: 'date',
          index: true,
          admin: {
            width: '33%',
            readOnly: true,
            date: { pickerAppearance: 'dayAndTime' },
            description: 'Ditulis sistem saat status berpindah ke Berjalan.',
          },
        },
        {
          name: 'closedAt',
          label: 'Ditutup pada',
          type: 'date',
          admin: {
            width: '33%',
            readOnly: true,
            date: { pickerAppearance: 'dayAndTime' },
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'outcome',
          label: 'Hasil',
          type: 'select',
          access: { read: ({ req }) => isStaff(req.user) },
          options: [
            { label: 'Berlanjut', value: 'berlanjut' },
            { label: 'Tidak berlanjut', value: 'tidak_berlanjut' },
            { label: 'Tidak ada kabar', value: 'tidak_ada_kabar' },
          ],
          admin: { width: '50%', description: 'Hanya staf. Diisi saat perkenalan ditutup.' },
        },
        {
          name: 'matchmaker',
          label: 'Ditangani oleh',
          type: 'relationship',
          relationTo: 'users',
          access: { read: ({ req }) => isStaff(req.user) },
          admin: { width: '50%' },
        },
      ],
    },
    {
      name: 'notes',
      label: 'Catatan Internal',
      type: 'textarea',
      access: { read: ({ req }) => isStaff(req.user) },
      admin: { description: 'Hanya staf. Tidak pernah terbaca oleh member mana pun.' },
    },
  ],
}

/** Each side's answer, with who recorded it — because most answers arrive by phone. */
function consentGroup(side: Party, label: string) {
  return {
    name: CONSENT_FIELD[side],
    label,
    type: 'group' as const,
    admin: {
      description:
        'Dicatat oleh staf bila jawabannya masuk lewat WhatsApp, atau oleh member sendiri ' +
        'dari portal.',
    },
    fields: [
      {
        type: 'row' as const,
        fields: [
          {
            name: 'decision',
            label: 'Jawaban',
            type: 'select' as const,
            required: true,
            defaultValue: DECISION.pending,
            options: [
              { label: 'Menunggu', value: DECISION.pending },
              { label: 'Setuju', value: DECISION.agreed },
              { label: 'Tolak', value: DECISION.declined },
            ],
            admin: { width: '50%' },
          },
          {
            name: 'decidedAt',
            label: 'Dijawab pada',
            type: 'date' as const,
            admin: {
              width: '50%',
              readOnly: true,
              date: { pickerAppearance: 'dayAndTime' as const },
            },
          },
        ],
      },
      {
        name: 'recordedBy',
        label: 'Dicatat oleh',
        type: 'relationship' as const,
        relationTo: 'users' as const,
        access: { read: ({ req }: { req: Parameters<Access>[0]['req'] }) => isStaff(req.user) },
        admin: { description: 'Kosong bila member menjawab sendiri dari portal.' },
      },
    ],
  }
}

/**
 * What one party receives at the exchange: the OTHER side's name and WhatsApp number.
 *
 * Written once, by the transition to `berjalan`, and readable by one member only.
 */
function contactGroup(side: Party, label: string) {
  return {
    name: side === 'member' ? 'contactForMember' : 'contactForCandidate',
    label,
    type: 'group' as const,
    access: { read: contactFieldRead(side) },
    admin: {
      readOnly: true,
      description:
        'Ditulis sistem saat kontak ditukar. Hanya terbaca oleh satu pihak, dan hanya ' +
        'setelah kedua pihak setuju.',
    },
    fields: [
      {
        type: 'row' as const,
        fields: [
          { name: 'name', label: 'Nama', type: 'text' as const, admin: { width: '50%' } },
          { name: 'whatsapp', label: 'WhatsApp', type: 'text' as const, admin: { width: '50%' } },
        ],
      },
    ],
  }
}

