import type { CollectionConfig } from 'payload'

import { isStaff, staff } from '@/access'

/**
 * Anonymised "Katalog Jodoh" cards shown on the public landing page.
 *
 * Source: reference/chindo-date-visual.html #discover (labelled "Demo Data")
 *         reference/Chindo_Date_Prototype.html #katalog (JS-generated cards)
 *
 * PRIVACY GUARD — read this before adding real members.
 *
 * Age, city and profession together are personal data under UU No. 27/2022 even
 * without a name, and the client's own mockup cites that law. Phase 1 therefore
 * ships demo profiles ONLY:
 *
 *   1. `isDemo` defaults to true and is required.
 *   2. Public read access is restricted to `isDemo: true` — a real profile added by
 *      an admin cannot appear on the public site or leak through the REST/GraphQL
 *      API, even by mistake.
 *
 * Publishing real profiles is a Phase 2 decision that needs an explicit, recorded
 * consent flow. When that exists, relax this access rule deliberately — do not
 * quietly widen it.
 */
export const CatalogProfiles: CollectionConfig = {
  slug: 'catalog-profiles',
  labels: { singular: 'Profil Katalog', plural: 'Katalog Jodoh' },
  access: {
    read: ({ req }) => {
      // `isStaff`, not `req.user`. Members are signed in as well, and widening this to
      // "any logged-in user" would publish every real profile to every member the moment
      // member accounts exist — the precise failure the isDemo guard was written against.
      // Member access to the full catalogue is Stage 2 and is a deliberate change here.
      if (isStaff(req.user)) return true
      return { isDemo: { equals: true } }
    },
    create: staff,
    update: staff,
    delete: staff,
  },
  defaultSort: 'order',
  admin: {
    useAsTitle: 'code',
    defaultColumns: ['code', 'honorific', 'age', 'city', 'profession', 'isDemo'],
    description:
      'Kartu katalog anonim untuk halaman publik. Fase 1: HANYA data contoh. ' +
      'Profil nyata memerlukan persetujuan tertulis member (UU 27/2022).',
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
          name: 'age',
          label: 'Usia',
          type: 'number',
          required: true,
          min: 17,
          max: 99,
          admin: { width: '33%' },
        },
        {
          name: 'city',
          label: 'Domisili',
          type: 'text',
          required: true,
          admin: { width: '33%', placeholder: 'Yogyakarta' },
        },
        {
          name: 'profession',
          label: 'Profesi',
          type: 'text',
          required: true,
          admin: { width: '33%', placeholder: 'Business Owner' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'relationshipGoal',
          label: 'Tujuan Hubungan',
          type: 'select',
          required: true,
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
              'Wajib dicentang selama Fase 1. Profil tanpa centang ini TIDAK akan ' +
              'pernah tampil di halaman publik.',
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
  ],
}
