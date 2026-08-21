import type { CollectionConfig } from 'payload'

import { matchmakingStaff, selfOrStaff, staffFieldOnly } from '@/access'
import { syncCatalogCard } from '@/lib/catalogCard'
import {
  CLOSED_STATES,
  INTRODUCTION_ERASURE_CONTEXT,
  STATE,
  type IntroductionState,
} from '@/lib/introduction'

/**
 * The people using the service. Designed in ADR-0011; fields traced there to the client's
 * own portal, admin and catalogue screens.
 *
 * FOUR THINGS KEPT APART
 *
 *   Account   — email and password, from `auth: true`
 *   Identity  — real name, WhatsApp, birthday, verification state
 *   Profile   — what this member IS. Feeds the public catalogue card
 *   Criteria  — what this member WANTS. The matchmaker's raw material
 *
 * The public catalogue card is NOT here. It is a `catalog-profiles` record, published only
 * with recorded consent, and this collection never carries the public fields itself — so
 * "what is public" is answered by reading one collection.
 *
 * Read access is self-or-staff and returns a `where`, so a member querying the collection
 * receives exactly their own record rather than a filtered page of everyone else's.
 *
 * NO KTP FIELD EXISTS, AND NONE MAY BE ADDED. Verification records that it happened, never
 * the document — the client's own published commitment, "KTP ditunjukkan tidak disimpan".
 * See docs/compliance/data-protection.md.
 *
 * NO PHOTO FIELD, deliberately. Matchmakers see faces over WhatsApp as they do today and
 * the public card is a silhouette by design, so there is nothing to store, secure, retain
 * or delete.
 *
 * NO MEMBERSHIP FIELDS. Package, expiry, remaining introductions and the guarantee
 * countdown all live on the membership record. Two copies of one fact disagree within a
 * month.
 */

/** Public member code, e.g. CD-0842. Four digits is the format the client's mockups use. */
const CODE_PREFIX = 'CD-'
const CODE_DIGITS = 4

export const Members: CollectionConfig = {
  slug: 'members',
  labels: { singular: 'Member', plural: 'Member' },
  auth: {
    // Set explicitly rather than inherited — see the same block in Users.ts for why.
    tokenExpiration: 60 * 60 * 24 * 7,
    maxLoginAttempts: 5,
    lockTime: 1000 * 60 * 10,
    forgotPassword: { expiration: 1000 * 60 * 60 * 24 },
    cookies: {
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'Lax',
    },
  },
  access: {
    // Members never open the admin panel. `admin.user` already makes that structural;
    // this is the explicit second lock, so the intent is visible in the file.
    admin: () => false,
    read: selfOrStaff,
    // Accounts are created by matchmakers after the screening interview, which is how the
    // business already works. Self-serve signup would add a route, not change this file.
    create: matchmakingStaff,
    update: matchmakingStaff,
    delete: matchmakingStaff,
  },
  admin: {
    useAsTitle: 'code',
    defaultColumns: ['code', 'displayName', 'city', 'verification', 'accountStatus'],
    group: 'Member',
    description:
      'Data pribadi member. Kartu katalog publik ada di koleksi Katalog Jodoh, ' +
      'terpisah dan hanya tayang dengan persetujuan tertulis.',
  },
  hooks: {
    beforeValidate: [
      async ({ data, operation, req }) => {
        if (operation !== 'create' || !data || data.code) return data

        /*
         * Assign the next member code.
         *
         * Sorting by `code` descending and reading the first row is enough while codes
         * share one fixed-width format — CD-0999 sorts before CD-1000 only because both
         * are zero-padded to the same width. If the format ever changes, this breaks
         * quietly, hence the padding constant above.
         *
         * Two simultaneous creates can compute the same number. The unique index on
         * `code` is the real guard: the second insert fails rather than duplicating a
         * public identifier. Staff create members one at a time from a panel, so a retry
         * is a rare manual action, not a hot path.
         */
        const latest = await req.payload.find({
          collection: 'members',
          sort: '-code',
          limit: 1,
          depth: 0,
          overrideAccess: true,
          select: { code: true },
        })

        const previous = latest.docs[0]?.code
        const parsed = typeof previous === 'string' ? Number(previous.slice(CODE_PREFIX.length)) : 0
        const next = (Number.isFinite(parsed) ? parsed : 0) + 1

        data.code = `${CODE_PREFIX}${String(next).padStart(CODE_DIGITS, '0')}`
        req.payload.logger.info(`[MEMBERS] Assigned code=${data.code}`)
        return data
      },
    ],
    afterChange: [
      /*
       * Keep the catalogue card in step with the member (ADR-0014).
       *
       * `req` is passed through so this shares the member's transaction: a failure here
       * rolls the member save back rather than leaving a card that describes a person who
       * has just withdrawn their consent. The sync is idempotent and writes nothing when
       * nothing relevant changed, which is what most saves do.
       */
      async ({ doc, req }) => {
        await syncCatalogCard(req.payload, doc.id, { req })
        return doc
      },
    ],
    beforeDelete: [
      /*
       * What survives a deletion, and why.
       *
       * A deletion request under UU No. 27/2022 has to remove the person. It does not have
       * to destroy the record that money changed hands, and destroying it would leave the
       * business unable to answer a chargeback or a refund claim. So the rule applied here
       * is: **personal data goes, accounting and audit rows survive de-identified.**
       *
       *   Catalogue card        deleted outright — it exists only to describe them
       *   Introductions         contact snapshots cleared, live ones cancelled, row kept
       *                         because the other party's consent happened to THEM
       *   Memberships           kept, `member` nulled by the foreign key. Holds a package,
       *                         dates and a status — no personal data of its own
       *   Entitlement events    kept, `member` nulled. Holds a signed delta and a reason
       *   Introduction events   kept, both parties nulled. Holds a state change and a time
       *
       * Nulling is done by the foreign keys, which are all `ON DELETE SET NULL`. That only
       * works because none of those columns is NOT NULL any more — a `required` relationship
       * makes Postgres refuse the cascade outright, which is exactly why deleting a member
       * used to fail with a not-null violation instead of doing any of this. Verified
       * 2026-08-21; see docs/compliance/data-protection.md.
       *
       * THIS IS NOT THE WHOLE ERASURE STORY. `reason` on a ledger row is free text a
       * matchmaker typed, and nothing stops somebody having written a name in it. Scanning
       * or structuring those is design item 5. What is fixed here is that a deletion now
       * happens at all.
       */
      async ({ id, req }) => {
        const [memberships, events, introductionEvents] = await Promise.all([
          req.payload.count({
            collection: 'memberships',
            where: { member: { equals: id } },
            overrideAccess: true,
            req,
          }),
          req.payload.count({
            collection: 'entitlement-events',
            where: { member: { equals: id } },
            overrideAccess: true,
            req,
          }),
          req.payload.count({
            collection: 'introduction-events',
            where: { or: [{ member: { equals: id } }, { candidate: { equals: id } }] },
            overrideAccess: true,
            req,
          }),
        ])

        // One line, before the deletion, naming what is about to be de-identified. Without
        // it an erasure leaves no trace that it happened — which is its own audit problem.
        req.payload.logger.info(
          `[MEMBERS] Deleting member=${id}: ${memberships.totalDocs} membership(s), ` +
            `${events.totalDocs} entitlement event(s) and ${introductionEvents.totalDocs} ` +
            `introduction event(s) will be kept and de-identified.`,
        )
      },
      /*
       * A deleted member takes their contact details out of every introduction with them.
       *
       * ADR-0015 copies a name and a WhatsApp number onto the introduction row at the
       * exchange, so contact details now live in two tables and erasure has two places to
       * reach. The introduction itself stays — the other party's consent and the quota they
       * spent are records of things that happened — but the personal data on it goes, and
       * anything still in flight is cancelled rather than left waiting for an answer from
       * somebody who no longer exists.
       *
       * `beforeDelete`, and BEFORE the card hook below: deleting the card first nulls the
       * `memberCard` link the foreign key points at, and the update here would then be
       * writing to a row mid-cascade. Order in this array is the order they run.
       */
      async ({ id, req }) => {
        const affected = await req.payload.find({
          collection: 'introductions',
          where: { or: [{ member: { equals: id } }, { candidate: { equals: id } }] },
          limit: 200,
          depth: 0,
          overrideAccess: true,
          req,
        })

        if (affected.docs.length === 0) return

        let cancelled = 0
        for (const introduction of affected.docs) {
          const isOpen = !CLOSED_STATES.includes(introduction.state as IntroductionState)

          await req.payload.update({
            collection: 'introductions',
            id: introduction.id,
            data: {
              ...(isOpen ? { state: STATE.cancelled, closedAt: new Date().toISOString() } : {}),
              contactForMember: { name: null, whatsapp: null },
              contactForCandidate: { name: null, whatsapp: null },
            },
            overrideAccess: true,
            // The transition hooks refuse hand-written `state` and `closedAt`; this is the
            // system erasing a member, which is the one caller entitled to write both.
            context: { [INTRODUCTION_ERASURE_CONTEXT]: true },
            req,
          })

          if (isOpen) cancelled += 1
        }

        req.payload.logger.info(
          `[INTRO] member=${id} deleted: cleared contact on ${affected.docs.length} ` +
            `introduction(s), cancelled ${cancelled} still open.`,
        )
      },
      /*
       * A deleted member takes their catalogue card with them.
       *
       * The foreign key is ON DELETE SET NULL, so without this the card outlives the person:
       * still `tayang`, still carrying their city, profession and birth date, and no longer
       * linked to anybody who could ask for it to go. Deleting a member is a data subject
       * right, and a right that leaves the public copy behind is not one.
       *
       * `beforeDelete`, not `afterDelete`: afterwards the link is already null and there is
       * nothing left to find the card by.
       */
      async ({ id, req }) => {
        const cards = await req.payload.find({
          collection: 'catalog-profiles',
          where: { member: { equals: id } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
          req,
        })

        const card = cards.docs[0]
        if (!card) return

        req.payload.logger.info(`[CATALOG] Deleting card=${card.id} along with member=${id}.`)
        await req.payload.delete({
          collection: 'catalog-profiles',
          id: card.id,
          overrideAccess: true,
          req,
        })
      },
    ],
  },
  fields: [
    // --- Identity -----------------------------------------------------------
    {
      type: 'row',
      fields: [
        {
          name: 'code',
          label: 'Kode Member',
          type: 'text',
          unique: true,
          index: true,
          admin: {
            width: '50%',
            readOnly: true,
            description: 'Dibuat otomatis. Identitas publik member — tidak pernah diubah.',
          },
        },
        {
          name: 'honorific',
          label: 'Sapaan',
          type: 'select',
          required: true,
          options: [
            { label: 'Ko (pria)', value: 'Ko' },
            { label: 'Ci (wanita)', value: 'Ci' },
          ],
          admin: { width: '50%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'fullName',
          label: 'Nama Lengkap',
          type: 'text',
          required: true,
          admin: {
            width: '50%',
            description: 'Tidak pernah ditampilkan kepada member lain.',
          },
        },
        {
          name: 'displayName',
          label: 'Nama Tampilan',
          type: 'text',
          required: true,
          admin: {
            width: '50%',
            placeholder: 'Amelia W.',
            description: 'Yang tampil di portal member dan daftar staf.',
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'birthDate',
          label: 'Tanggal Lahir',
          type: 'date',
          required: true,
          admin: {
            width: '33%',
            date: { pickerAppearance: 'dayOnly', displayFormat: 'd MMM yyyy' },
            description: 'Usia dihitung dari tanggal ini, tidak pernah disimpan terpisah.',
          },
        },
        {
          name: 'whatsapp',
          label: 'WhatsApp',
          type: 'text',
          required: true,
          unique: true,
          admin: {
            width: '33%',
            placeholder: '628123456789',
            description:
              'Format E.164 tanpa tanda +. Unik: satu orang dengan beberapa akun juga ' +
              'memiliki beberapa jatah perkenalan.',
          },
        },
        {
          name: 'city',
          label: 'Domisili',
          type: 'text',
          required: true,
          admin: { width: '33%', placeholder: 'Yogyakarta' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'accountStatus',
          label: 'Status Akun',
          type: 'select',
          required: true,
          defaultValue: 'active',
          index: true,
          options: [
            { label: 'Aktif', value: 'active' },
            { label: 'Ditangguhkan', value: 'suspended' },
            { label: 'Ditutup', value: 'closed' },
          ],
          admin: {
            width: '50%',
            description:
              'Bukan status keanggotaan. Akun ditangguhkan kehilangan akses meski masa ' +
              'paket masih berjalan.',
          },
        },
        {
          name: 'verification',
          label: 'Verifikasi',
          type: 'select',
          required: true,
          defaultValue: 'belum',
          index: true,
          options: [
            { label: 'Belum', value: 'belum' },
            { label: 'Menunggu Wawancara', value: 'menunggu_wawancara' },
            { label: 'Terverifikasi', value: 'terverifikasi' },
          ],
          admin: { width: '50%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'verifiedBy',
          label: 'Diverifikasi Oleh',
          type: 'relationship',
          relationTo: 'users',
          access: { read: staffFieldOnly },
          admin: { width: '50%' },
        },
        {
          name: 'verifiedAt',
          label: 'Tanggal Verifikasi',
          type: 'date',
          access: { read: staffFieldOnly },
          admin: { width: '50%' },
        },
      ],
    },
    {
      name: 'interviewNotes',
      label: 'Catatan Wawancara',
      type: 'textarea',
      // The one field a member must not read on their own record: staff notes about a
      // person are written to be candid, and are not a document the subject is shown.
      access: { read: staffFieldOnly },
      admin: {
        description:
          'Hanya staf. Jangan pernah mencatat nomor atau foto KTP di sini — ' +
          'verifikasi mencatat bahwa wawancara terjadi, bukan dokumennya.',
      },
    },

    // --- Profile: what this member IS ---------------------------------------
    {
      name: 'profile',
      label: 'Profil',
      type: 'group',
      admin: {
        description:
          'Atribut member sendiri. Inilah yang nantinya mengisi kartu Katalog Jodoh.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'occupation',
              label: 'Profesi',
              type: 'text',
              admin: { width: '50%', placeholder: 'Business Owner' },
            },
            {
              // Free text, not a select: the option list belongs to the client's own
              // biodata template, which has been requested (open question 10). Guessing
              // the list here would make it look decided.
              name: 'education',
              label: 'Pendidikan',
              type: 'text',
              admin: { width: '50%' },
            },
          ],
        },
        {
          name: 'relationshipGoal',
          label: 'Tujuan Hubungan',
          type: 'select',
          // Matches catalog-profiles, so the card can be built from this without a mapping.
          options: [
            { label: 'Marriage', value: 'marriage' },
            { label: 'Serious Relationship', value: 'serious' },
          ],
        },
        {
          name: 'familyValues',
          label: 'Nilai Keluarga',
          type: 'textarea',
        },
        {
          name: 'marriageReadiness',
          label: 'Kesiapan Menikah',
          type: 'text',
          admin: { description: 'Menjadi pilihan tetap setelah template biodata klien diterima.' },
        },
      ],
    },

    // --- Criteria: what this member WANTS -----------------------------------
    {
      name: 'criteria',
      label: 'Kriteria Pasangan',
      type: 'group',
      admin: {
        description:
          'Yang dicari member. Dasar kerja matchmaker, dan tolok ukur jaminan 90 hari ' +
          '("rekomendasi sesuai kriteria").',
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'ageMin',
              label: 'Usia Minimum',
              type: 'number',
              min: 17,
              max: 99,
              admin: { width: '50%' },
            },
            {
              name: 'ageMax',
              label: 'Usia Maksimum',
              type: 'number',
              min: 17,
              max: 99,
              admin: { width: '50%' },
            },
          ],
        },
        {
          name: 'cities',
          label: 'Domisili yang Dicari',
          type: 'array',
          fields: [{ name: 'city', label: 'Kota', type: 'text', required: true }],
        },
        {
          name: 'relationshipGoal',
          label: 'Tujuan Hubungan yang Dicari',
          type: 'select',
          options: [
            { label: 'Marriage', value: 'marriage' },
            { label: 'Serious Relationship', value: 'serious' },
          ],
        },
        {
          name: 'notes',
          label: 'Catatan Kriteria',
          type: 'textarea',
        },
      ],
    },

    // --- The public catalogue card: consent, and a link the system maintains -
    {
      name: 'catalogConsent',
      label: 'Persetujuan Katalog',
      type: 'group',
      admin: {
        description:
          'Persetujuan tampil di Katalog Jodoh. Tanpa ini, kartu katalog member tidak ' +
          'pernah dibuat. Menarik persetujuan menghapus data di kartu, bukan sekadar ' +
          'menyembunyikannya.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'granted',
              label: 'Setuju Tampil di Katalog',
              type: 'checkbox',
              defaultValue: false,
              admin: { width: '50%' },
            },
            {
              name: 'grantedAt',
              label: 'Tanggal Persetujuan',
              type: 'date',
              admin: {
                width: '50%',
                date: { pickerAppearance: 'dayOnly', displayFormat: 'd MMM yyyy' },
              },
            },
          ],
        },
        {
          type: 'row',
          fields: [
            {
              name: 'recordedBy',
              label: 'Dicatat Oleh',
              type: 'relationship',
              relationTo: 'users',
              access: { read: staffFieldOnly },
              admin: { width: '50%' },
            },
            {
              name: 'withdrawnAt',
              label: 'Tanggal Penarikan',
              type: 'date',
              admin: {
                width: '50%',
                date: { pickerAppearance: 'dayOnly', displayFormat: 'd MMM yyyy' },
                description: 'Diisi berarti member menarik persetujuannya.',
              },
            },
          ],
        },
      ],
    },
    {
      name: 'catalogProfile',
      label: 'Kartu Katalog',
      type: 'join',
      collection: 'catalog-profiles',
      on: 'member',
      /*
       * A join, not a relationship. The edge already exists on the card; storing it here
       * too would be a second copy of one fact, free to disagree with the first (ADR-0014).
       * This field has no column and is read-only everywhere.
       */
      admin: {
        description:
          'Dibuat dan diperbarui otomatis dari data member. Jangan diketik manual.',
      },
    },
  ],
}
