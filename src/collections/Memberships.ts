import { APIError, type CollectionConfig } from 'payload'

import { adminOnly, matchmakingStaff, memberScopedOrStaff, staffFieldOnly } from '@/access'
import { syncCatalogCard } from '@/lib/catalogCard'
import { addMonths, relationId } from '@/lib/membership'

/**
 * What a member bought. One row per purchase. Designed in ADR-0013.
 *
 * The member record deliberately holds none of this (ADR-0011): a member who renews three
 * times has three agreements, and a field on the member holds one.
 *
 * THREE VALUES ARE SNAPSHOTTED HERE, AND THAT BREAKS THE PROJECT'S OWN RULE ON PURPOSE.
 *
 * `expiresAt`, `guaranteeDays` and `guaranteeStartedAt` are copied off the package at
 * activation instead of being read from it live. Everywhere else this codebase derives —
 * `formatPerMonth()` in money.ts, `ageFrom()` in member.ts — because a value that follows
 * from another value should not be able to disagree with it. These three are different in
 * kind: they are terms of an agreement made on a particular day. A `packages` row is CMS
 * content an editor can change at any time, and changing `durationMonths` from 6 to 12 must
 * not silently extend everyone who already paid for six.
 *
 * `expiresAt` being a stored, editable date has a second use a derived one could not serve:
 * staff extend a single member's term by hand for goodwill, a late start, or a botched
 * interview.
 *
 * NOTHING ABOUT "NOW" IS STORED. There is no `kedaluwarsa` status, because expiry is
 * `now >= expiresAt` — already true the instant it becomes true, with no scheduled job to
 * run, forget, or silently stop. See src/lib/membership.ts.
 *
 * ONE ACTIVE MEMBERSHIP AT A TIME. The client's portal shows exactly one "Paket Aktif" box
 * with exactly one end date, so the system must be able to answer "which package" with one
 * row. The hook below refuses the second one; the partial unique index in the migration
 * (`WHERE status = 'aktif'`) is the guard that actually holds when two writes race.
 */

/** Kept in one place: the hook, the index and the tests must all mean the same string. */
export const ACTIVE_STATUS = 'aktif'

export const Memberships: CollectionConfig = {
  slug: 'memberships',
  labels: { singular: 'Keanggotaan', plural: 'Keanggotaan' },
  access: {
    read: memberScopedOrStaff,
    create: matchmakingStaff,
    update: matchmakingStaff,
    // Deleting a membership orphans its entitlement events, which cannot be deleted with it.
    // Cancelling sets `dibatalkan`; deletion is an admin act for genuine mistakes.
    delete: adminOnly,
  },
  defaultSort: '-startedAt',
  admin: {
    useAsTitle: 'id',
    defaultColumns: ['member', 'package', 'status', 'expiresAt'],
    group: 'Keanggotaan',
    description:
      'Satu baris per pembelian. Jatah perkenalan tidak disimpan di sini — lihat ' +
      'Catatan Jatah Perkenalan.',
  },
  hooks: {
    beforeChange: [
      ({ data, operation }) => {
        /*
         * Both relationships are mandatory to CREATE a membership, and neither is `required`
         * on the field — see the comments there. Checked here so the admin panel and the API
         * both refuse a membership that belongs to nobody, while the columns stay nullable so
         * a member can still be deleted.
         */
        if (operation !== 'create') return data

        const missing = (['member', 'package'] as const).filter((field) => data[field] == null)
        if (missing.length > 0) {
          throw new APIError(
            `[MEMBERSHIP] A membership needs ${missing.join(' and ')}.`,
            400,
          )
        }

        return data
      },
      async ({ data, req, originalDoc, operation }) => {
        const wasActive = originalDoc?.status === ACTIVE_STATUS
        const becomingActive = data.status === ACTIVE_STATUS && !wasActive
        if (!becomingActive) return data

        const memberId = relationId(data.member ?? originalDoc?.member)
        const packageId = relationId(data.package ?? originalDoc?.package)

        if (memberId == null) {
          throw new APIError('[MEMBERSHIP] Cannot activate a membership with no member.', 400)
        }
        if (packageId == null) {
          throw new APIError('[MEMBERSHIP] Cannot activate a membership with no package.', 400)
        }

        /*
         * Refuse a second live membership.
         *
         * This is the friendly guard — it produces a readable message in the admin panel.
         * The partial unique index is the real one, because two staff activating at the same
         * moment both pass this check before either insert lands.
         */
        const existing = await req.payload.find({
          collection: 'memberships',
          where: {
            and: [{ member: { equals: memberId } }, { status: { equals: ACTIVE_STATUS } }],
          },
          limit: 5,
          depth: 0,
          overrideAccess: true,
          req,
        })

        const conflicting = existing.docs.filter((doc) => doc.id !== originalDoc?.id)
        if (conflicting.length > 0) {
          throw new APIError(
            `[MEMBERSHIP] member=${memberId} already has an active membership ` +
              `(id=${conflicting[0].id}, expires ${conflicting[0].expiresAt ?? 'unset'}). ` +
              `End or supersede it before activating another.`,
            400,
          )
        }

        const pkg = await req.payload.findByID({
          collection: 'packages',
          id: packageId,
          depth: 0,
          overrideAccess: true,
          req,
        })

        // Snapshot the terms. Each is only filled when absent, so a staff member who typed an
        // end date by hand keeps it — the whole point of these being editable dates.
        const startedAt = data.startedAt ?? originalDoc?.startedAt ?? new Date().toISOString()
        data.startedAt = startedAt

        if (!data.expiresAt && !originalDoc?.expiresAt) {
          data.expiresAt = addMonths(new Date(startedAt), pkg.durationMonths).toISOString()
        }

        if (data.guaranteeDays == null && originalDoc?.guaranteeDays == null) {
          data.guaranteeDays = pkg.guaranteeDays ?? 0
        }

        const guaranteeDays = data.guaranteeDays ?? originalDoc?.guaranteeDays ?? 0
        if (guaranteeDays > 0 && !data.guaranteeStartedAt && !originalDoc?.guaranteeStartedAt) {
          // Defaulted to the start of the paid term. Whether the clock should instead start
          // when the profile goes live after verification is open question 6 with the client,
          // which is why this is its own field and not an alias for `startedAt`.
          data.guaranteeStartedAt = startedAt
        }

        if (!data.grantedBy && !originalDoc?.grantedBy && req.user?.collection === 'users') {
          data.grantedBy = req.user.id
        }

        req.payload.logger.info(
          `[MEMBERSHIP] Activating ${operation} member=${memberId} package=${packageId} ` +
            `startedAt=${startedAt} expiresAt=${data.expiresAt ?? originalDoc?.expiresAt} ` +
            `guaranteeDays=${guaranteeDays} quota=${pkg.introductionQuota ?? 0}`,
        )

        return data
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req, operation }) => {
        const becameActive = doc.status === ACTIVE_STATUS && previousDoc?.status !== ACTIVE_STATUS
        if (!becameActive) return doc

        /*
         * Activation grants the quota. Written here rather than left to whoever clicks Save,
         * because an active membership with no `granted` event has a remaining quota of zero
         * and looks, on every screen, exactly like a member who has used everything up.
         *
         * `req` is passed through, so this insert shares the membership's transaction: either
         * both land or neither does. Without it, a failure here would leave a live membership
         * carrying no entitlement.
         */
        const alreadyGranted = await req.payload.count({
          collection: 'entitlement-events',
          where: {
            and: [{ membership: { equals: doc.id } }, { type: { equals: 'granted' } }],
          },
          overrideAccess: true,
          req,
        })

        if (alreadyGranted.totalDocs > 0) {
          // Reactivating a membership that was cancelled and restored must not grant twice.
          req.payload.logger.info(
            `[MEMBERSHIP] membership=${doc.id} re-activated; quota already granted, no new event.`,
          )
          return doc
        }

        const memberId = relationId(doc.member)
        const packageId = relationId(doc.package)
        if (memberId == null || packageId == null) {
          // Both are `required` fields, so reaching this means the row is malformed. Throwing
          // rolls back the transaction rather than writing an event that points at nothing.
          throw new APIError(
            `[MEMBERSHIP] membership=${doc.id} activated with member=${memberId} ` +
              `package=${packageId}. Both are required; refusing to grant quota.`,
            500,
          )
        }

        const pkg = await req.payload.findByID({
          collection: 'packages',
          id: packageId,
          depth: 0,
          overrideAccess: true,
          req,
        })

        const quota = pkg.introductionQuota ?? 0

        await req.payload.create({
          collection: 'entitlement-events',
          data: {
            member: memberId,
            membership: doc.id,
            type: 'granted',
            // A zero-quota package still gets an event. It records that the grant happened,
            // and it is what stops this hook granting again on the next save.
            delta: quota,
            reason: `Paket ${pkg.namePinyin} diaktifkan (${pkg.durationMonths} bulan)`,
            actor: req.user?.collection === 'users' ? req.user.id : undefined,
            occurredAt: doc.startedAt ?? new Date().toISOString(),
          },
          // The event is a system consequence of a write that was already authorised. Routing
          // it through access control again would make quota depend on which staff role
          // happened to click Save, and a denial here would leave a live membership with none.
          overrideAccess: true,
          req,
        })

        req.payload.logger.info(
          `[MEMBERSHIP] Granted quota=${quota} membership=${doc.id} member=${memberId} ` +
            `via ${operation}`,
        )

        return doc
      },
      /*
       * A membership change moves the catalogue card (ADR-0014).
       *
       * Its own hook rather than a line in the one above, because that one returns early on
       * anything but an activation — and cancelling, superseding or shortening a membership
       * is exactly when a card has to come down.
       *
       * Expiry is not a change and fires nothing. That is by design: the card carries
       * `visibleUntil` and the read rule compares it to now, so nobody needs a scheduled job
       * to take a lapsed member off the catalogue.
       */
      async ({ doc, req }) => {
        const memberId = relationId(doc.member)
        if (memberId == null) return doc

        await syncCatalogCard(req.payload, memberId, { req })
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
          label: 'Member',
          type: 'relationship',
          relationTo: 'members',
          /*
           * NOT `required`, and this is the fix for a real defect rather than a relaxation.
           *
           * Payload gives every relationship an `ON DELETE SET NULL` foreign key. `required`
           * makes the column NOT NULL. The two together mean Postgres cannot perform the
           * cascade at all, so deleting the parent **fails** with a not-null violation
           * instead of leaving a de-identified row — which is how a data subject deletion
           * request became impossible to honour (verified 2026-08-21). Presence is enforced
           * at create time in the hook instead, which is where it actually matters.
           */
          index: true,
          admin: { width: '50%' },
        },
        {
          name: 'package',
          label: 'Paket',
          type: 'relationship',
          relationTo: 'packages',
          // Not `required`, for the reason given on `member`. The agreement's terms are
          // snapshotted onto this row anyway, so losing the link loses a name, not a term.
          admin: {
            width: '50%',
            description:
              'Dibaca untuk namanya. Ketentuannya (durasi, jatah, jaminan) disalin ke ' +
              'baris ini saat diaktifkan, bukan dibaca ulang setiap saat.',
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'status',
          label: 'Status',
          type: 'select',
          required: true,
          defaultValue: 'menunggu_bayar',
          index: true,
          admin: {
            width: '50%',
            description:
              'Tidak ada status "kedaluwarsa": berakhir dihitung dari tanggal berakhir, ' +
              'bukan disetel seseorang.',
          },
          options: [
            { label: 'Menunggu Bayar', value: 'menunggu_bayar' },
            { label: 'Aktif', value: ACTIVE_STATUS },
            { label: 'Dibatalkan', value: 'dibatalkan' },
            { label: 'Digantikan (upgrade)', value: 'digantikan' },
          ],
        },
        {
          name: 'grantReason',
          label: 'Dasar Pemberian',
          type: 'select',
          required: true,
          defaultValue: 'pembayaran',
          admin: { width: '50%' },
          options: [
            { label: 'Pembayaran', value: 'pembayaran' },
            { label: 'Upgrade', value: 'upgrade' },
            { label: 'Manual (kebijakan)', value: 'manual' },
            { label: 'Migrasi data lama', value: 'migrasi' },
          ],
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'startedAt',
          label: 'Mulai',
          type: 'date',
          admin: {
            width: '50%',
            date: { pickerAppearance: 'dayOnly' },
            description: 'Diisi otomatis saat status menjadi Aktif bila dikosongkan.',
          },
        },
        {
          name: 'expiresAt',
          label: 'Berakhir',
          type: 'date',
          index: true,
          admin: {
            width: '50%',
            date: { pickerAppearance: 'dayOnly' },
            description:
              'Disalin dari durasi paket saat diaktifkan. Boleh diubah manual untuk ' +
              'memperpanjang satu member — perubahan pada paket tidak akan mengubahnya.',
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'guaranteeDays',
          label: 'Jaminan (hari)',
          type: 'number',
          min: 0,
          admin: {
            width: '50%',
            description: 'Disalin dari paket saat diaktifkan. 0 = tanpa jaminan.',
          },
        },
        {
          name: 'guaranteeStartedAt',
          label: 'Jaminan Mulai',
          type: 'date',
          admin: {
            width: '50%',
            date: { pickerAppearance: 'dayOnly' },
            description:
              'Titik awal hitungan mundur jaminan. Terpisah dari tanggal mulai karena ' +
              '"90 hari sejak kapan" masih menunggu jawaban klien.',
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'grantedBy',
          label: 'Diberikan oleh',
          type: 'relationship',
          relationTo: 'users',
          admin: { width: '50%', description: 'Terisi otomatis dari staf yang mengaktifkan.' },
        },
        {
          name: 'supersedes',
          label: 'Menggantikan',
          type: 'relationship',
          relationTo: 'memberships',
          admin: {
            width: '50%',
            description:
              'Diisi saat upgrade, menunjuk ke keanggotaan yang digantikan, agar rantai ' +
              'upgrade dapat ditelusuri.',
          },
        },
      ],
    },
    {
      name: 'notes',
      label: 'Catatan Internal',
      type: 'textarea',
      access: {
        // Staff notes about a person are written candidly and are not shown to the subject.
        // Same rule as `interviewNotes` on the member record.
        read: staffFieldOnly,
        update: staffFieldOnly,
      },
    },
  ],
}
