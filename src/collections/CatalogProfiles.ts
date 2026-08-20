import { APIError, type Access, type CollectionConfig, type PayloadRequest, type Where } from 'payload'

import { isMember, isStaff, staff, staffFieldOnly } from '@/access'
import {
  CATALOG_SYNC_CONTEXT,
  CATALOG_VISIBILITY,
  DEFAULT_CATALOG_VISIBILITY,
  PUBLICATION,
  SNAPSHOT_FIELDS,
  type CatalogVisibility,
} from '@/lib/catalog'
import { ageFrom } from '@/lib/member'
import { activeMembership } from '@/lib/membership'

/**
 * The anonymised "Katalog Jodoh" cards. Designed in ADR-0014.
 *
 * TWO KINDS OF ROW, NEVER MIXED
 *
 *   Demo card    — `isDemo: true`, no member. Marketing content, typed by hand.
 *   Member card  — `isDemo: false`, `member` set. A projection of a member record.
 *
 * A MEMBER CARD IS NOT TYPED BY ANYBODY. `syncCatalogCard()` writes it from the member
 * record, because three of the six fields on a card — city, profession, verification —
 * change over time, and a card somebody typed once is a stale statement about a real
 * person. Hand edits to those fields are refused below; edit the member instead.
 *
 * PRIVACY GUARD — read this before adding real members.
 *
 * Age, city and profession together are personal data under UU No. 27/2022 even without a
 * name, and the client's own mockup cites that law. Two rules keep that safe:
 *
 *   1. `isDemo` defaults to true, and only staff or a member with a live membership can
 *      read anything that is not a demo card.
 *   2. A card only reaches `tayang` through the sync routine, which requires recorded
 *      consent, an active account, a completed verification and a live membership.
 *
 * Publishing real profiles is Stage 5 and is blocked on the Privacy Policy. When that
 * exists, relax these rules deliberately in their own ADR — do not quietly widen them.
 *
 * THE MEMBER LINK IS NOT PUBLIC. `member` is staff-only at field level and `maxDepth: 0`,
 * so no request from a member or an anonymous visitor carries the populated record — or
 * even its id. Knowing which card belongs to which account is a staff fact.
 *
 * AGE IS DERIVED, NOT STORED (ADR-0011, ADR-0014). The row holds a birth date that only
 * staff can read; `age` is virtual and is filled in by the `beforeRead` hook below. A
 * stored age is wrong the day after a birthday, and this is the screen that shows it.
 */

/** Read once, so a stale card and a live one cannot disagree about what "now" is. */
type ReadContext = { now: Date }

/** Fields a live card must have. A tombstone has none of them, which is the point. */
const REQUIRED_ON_A_VISIBLE_CARD = [
  'code',
  'honorific',
  'birthDate',
  'city',
  'profession',
  'relationshipGoal',
] as const

/**
 * What an anonymous visitor may read, from the site setting.
 *
 * Fails closed. If the global cannot be read — a half-applied migration, a database blip —
 * the answer is "nothing", not "everything". An access rule that throws would 500 the
 * landing page; one that returns false renders an empty catalogue section, which is the
 * safe direction to be wrong in.
 */
async function anonymousWhere(req: PayloadRequest): Promise<Where | false> {
  let visibility: CatalogVisibility = DEFAULT_CATALOG_VISIBILITY

  try {
    const settings = await req.payload.findGlobal({
      slug: 'site-settings',
      depth: 0,
      overrideAccess: true,
      req,
    })
    if (settings?.catalogVisibility) visibility = settings.catalogVisibility as CatalogVisibility
  } catch (error) {
    req.payload.logger.error(
      `[CATALOG][ERROR] Could not read site-settings for catalogVisibility, refusing all ` +
        `public reads. ${error instanceof Error ? error.message : String(error)}`,
    )
    return false
  }

  if (visibility !== CATALOG_VISIBILITY.publicDemo) return false

  return {
    and: [{ isDemo: { equals: true } }, { publication: { equals: PUBLICATION.live } }],
  }
}

/**
 * What a member with a live membership may read.
 *
 * Demo cards stay visible: until Stage 5 there are no real ones, and hiding them would ship
 * an empty page. They carry the "Data Contoh" label the landing block already requires.
 *
 * `not_equals` on a relationship compiles to `member_id IS NULL OR member_id <> $1`
 * (@payloadcms/drizzle/dist/queries/parseParams.js:226), so excluding the member's own card
 * does not also exclude every demo card.
 */
function memberWhere(memberId: number | string, { now }: ReadContext): Where {
  return {
    and: [
      { publication: { equals: PUBLICATION.live } },
      {
        or: [
          { isDemo: { equals: true } },
          { visibleUntil: { greater_than: now.toISOString() } },
        ],
      },
      { member: { not_equals: memberId } },
    ],
  }
}

/**
 * Who sees what.
 *
 * A member whose membership has lapsed falls back to the anonymous rule rather than to a
 * third state nobody specified: catalogue access is a membership benefit, and ADR-0013
 * already made "is this membership live" a comparison evaluated per request.
 */
const catalogRead: Access = async ({ req }) => {
  if (isStaff(req.user)) return true

  const user = req.user
  if (isMember(user) && user?.id != null) {
    const membership = await activeMembership(req.payload, user.id, { req })
    if (membership) return memberWhere(user.id, { now: new Date() })

    req.payload.logger.info(
      `[CATALOG] member=${user.id} has no active membership; catalogue falls back to the ` +
        `public rule.`,
    )
  }

  return anonymousWhere(req)
}

export const CatalogProfiles: CollectionConfig = {
  slug: 'catalog-profiles',
  labels: { singular: 'Profil Katalog', plural: 'Katalog Jodoh' },
  access: {
    read: catalogRead,
    create: staff,
    update: staff,
    delete: staff,
  },
  defaultSort: 'order',
  admin: {
    useAsTitle: 'code',
    defaultColumns: ['code', 'honorific', 'city', 'profession', 'publication', 'isDemo'],
    group: 'Member',
    description:
      'Kartu katalog anonim. Kartu member dibuat otomatis dari data member dan tidak ' +
      'boleh diketik manual — ubah data member-nya. Kartu contoh diketik manual.',
  },
  hooks: {
    /*
     * Fill the virtual `age` before the fields are read.
     *
     * Deliberately a collection `beforeRead` and not a field `afterRead` hook. Field hooks
     * all start together (payload/dist/fields/hooks/afterRead/traverseFields.js:3) and each
     * field's read access deletes its own value once it has run, so a field hook reading
     * `birthDate` would be racing the rule that hides it. `beforeRead` runs to completion
     * before any of that begins (payload/dist/collections/operations/find.js:212).
     */
    beforeRead: [
      ({ doc }) => {
        doc.age = ageFrom(doc.birthDate)
        return doc
      },
    ],
    beforeValidate: [
      ({ data, originalDoc }) => {
        if (!data) return data

        const merged = { ...originalDoc, ...data }
        const isDemo = merged.isDemo === true
        const hasMember = merged.member != null

        // A row describes a real person or nobody. Both at once means a demo card that is
        // publicly readable is carrying a real member's details.
        if (isDemo && hasMember) {
          throw new APIError(
            '[CATALOG] A card cannot be both a demo card and a member card. Untick "Data ' +
              'Contoh", or clear the member link.',
            400,
          )
        }
        if (!isDemo && !hasMember) {
          throw new APIError(
            '[CATALOG] A card must either be a demo card or be linked to a member. A card ' +
              'belonging to nobody has no source of truth and would never update.',
            400,
          )
        }

        // A visible card must be complete. A tombstone must not be, which is why these are
        // checked by state rather than declared `required` on the fields themselves.
        if (merged.publication === PUBLICATION.live) {
          const missing = REQUIRED_ON_A_VISIBLE_CARD.filter(
            (field) => merged[field] == null || merged[field] === '',
          )
          if (missing.length > 0) {
            throw new APIError(
              `[CATALOG] Cannot show a card that is missing ${missing.join(', ')}.`,
              400,
            )
          }
        }

        return data
      },
    ],
    beforeChange: [
      ({ data, originalDoc, req, operation }) => {
        // The sync routine is the one legitimate writer of a member card's snapshot.
        if (req.context?.[CATALOG_SYNC_CONTEXT]) return data

        const linkedMember = data.member ?? originalDoc?.member
        if (linkedMember == null) return data

        const edited = SNAPSHOT_FIELDS.filter(
          (field) => field in data && data[field] !== originalDoc?.[field],
        )
        if (edited.length === 0) return data

        /*
         * Refuse rather than silently overwrite. Overwriting would make a staff member's
         * correction vanish with no explanation, and they would try again.
         */
        throw new APIError(
          `[CATALOG] ${edited.join(', ')} on a member's card ${operation === 'update' ? 'is' : 'are'} ` +
            `copied from the member record and cannot be edited here. Change the member, and ` +
            `the card follows.`,
          400,
        )
      },
    ],
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'code',
          label: 'Kode Member',
          type: 'text',
          required: true,
          unique: true,
          index: true,
          admin: { width: '50%', placeholder: 'CD-0142' },
        },
        {
          name: 'honorific',
          label: 'Sapaan',
          type: 'select',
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
          name: 'age',
          label: 'Usia',
          type: 'number',
          /*
           * No column. Computed from `birthDate` on every read, so nobody's age is ever
           * wrong and there is no scheduled job keeping it right (ADR-0011, ADR-0013).
           * The cost is that the catalogue cannot be sorted or filtered by age.
           */
          virtual: true,
          admin: {
            width: '33%',
            description: 'Dihitung dari tanggal lahir setiap kali dibaca. Tidak disimpan.',
          },
        },
        {
          name: 'city',
          label: 'Domisili',
          type: 'text',
          admin: { width: '33%', placeholder: 'Yogyakarta' },
        },
        {
          name: 'profession',
          label: 'Profesi',
          type: 'text',
          admin: { width: '33%', placeholder: 'Business Owner' },
        },
      ],
    },
    {
      name: 'birthDate',
      label: 'Tanggal Lahir',
      type: 'date',
      /*
       * Staff-only, and this is the reason the card can show an age at all. A date of birth
       * identifies a person far more precisely than the age it produces, so it is stored
       * here and never serialised to anyone outside the team.
       */
      access: { read: staffFieldOnly },
      admin: {
        date: { pickerAppearance: 'dayOnly', displayFormat: 'd MMM yyyy' },
        description: 'Hanya staf. Usia pada kartu dihitung dari tanggal ini.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'relationshipGoal',
          label: 'Tujuan Hubungan',
          type: 'select',
          options: [
            { label: 'Marriage', value: 'marriage' },
            { label: 'Serious Relationship', value: 'serious' },
          ],
          admin: { width: '50%' },
        },
        {
          name: 'verified',
          label: 'Terverifikasi',
          type: 'checkbox',
          defaultValue: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'isDemo',
          label: 'Data Contoh',
          type: 'checkbox',
          required: true,
          defaultValue: true,
          index: true,
          admin: {
            width: '50%',
            description:
              'Kartu contoh, bukan orang sungguhan. Kartu member tidak boleh dicentang ' +
              'ini, dan sebaliknya.',
          },
        },
        {
          name: 'order',
          label: 'Urutan Tampil',
          type: 'number',
          required: true,
          defaultValue: 0,
          admin: { width: '50%' },
        },
      ],
    },
    {
      name: 'member',
      label: 'Member',
      type: 'relationship',
      relationTo: 'members',
      /*
       * One card per member. Postgres allows any number of NULLs in a unique index, so
       * every demo card coexists with this.
       */
      unique: true,
      index: true,
      // Never populated for anyone outside the team: the field rule stops the id being
      // serialised at all, and `maxDepth: 0` stops the record being fetched to fill it.
      maxDepth: 0,
      access: { read: staffFieldOnly },
      admin: {
        position: 'sidebar',
        description: 'Kosong untuk kartu contoh. Kartu member diisi otomatis oleh sistem.',
      },
    },
    {
      name: 'publication',
      label: 'Status Tayang',
      type: 'select',
      required: true,
      defaultValue: PUBLICATION.draft,
      index: true,
      options: [
        { label: 'Draf', value: PUBLICATION.draft },
        { label: 'Tayang', value: PUBLICATION.live },
        { label: 'Ditarik', value: PUBLICATION.withdrawn },
      ],
      admin: {
        position: 'sidebar',
        description:
          'Kartu member hanya bisa tayang lewat sistem, setelah persetujuan tercatat, ' +
          'verifikasi selesai, dan keanggotaan aktif.',
      },
    },
    {
      name: 'visibleUntil',
      label: 'Tayang Sampai',
      type: 'date',
      index: true,
      admin: {
        position: 'sidebar',
        date: { pickerAppearance: 'dayOnly', displayFormat: 'd MMM yyyy' },
        description:
          'Disalin dari tanggal berakhir keanggotaan. Kosong pada kartu contoh, yang ' +
          'tidak pernah kedaluwarsa.',
      },
    },
  ],
}
