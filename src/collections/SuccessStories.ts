import type { CollectionConfig } from 'payload'

import { isStaff, staff } from '@/access'

/**
 * Testimonials shown in the "Success Stories" section.
 *
 * Source: reference/chindo-date-visual.html #stories (labelled "Demo Data")
 *
 * CONSENT GUARD.
 *
 * The seeded stories come from the design reference, where they are labelled
 * "Demo Data". Publishing placeholder copy as a real testimonial is a consumer-trust
 * and advertising problem, and publishing a real couple's story — even behind member
 * codes — without their agreement is a privacy one.
 *
 * So `published` is false by default and public read is gated on it, and
 * `consentOnFile` must be ticked before a story can be published. Demo content can
 * still be stored and previewed by admins; it just cannot go live by accident.
 */
export const SuccessStories: CollectionConfig = {
  slug: 'success-stories',
  labels: { singular: 'Success Story', plural: 'Success Stories' },
  access: {
    read: ({ req }) => {
      // `isStaff`, not `req.user`: members are signed in too, and an unapproved
      // testimonial is not theirs to read either.
      if (isStaff(req.user)) return true
      return { published: { equals: true } }
    },
    create: staff,
    update: staff,
    delete: staff,
  },
  defaultSort: 'order',
  admin: {
    useAsTitle: 'memberCodes',
    defaultColumns: ['memberCodes', 'city', 'consentOnFile', 'published', 'order'],
    description:
      'Kisah member. Hanya boleh ditayangkan bila persetujuan tertulis sudah ada.',
  },
  fields: [
    {
      name: 'quote',
      label: 'Kutipan',
      type: 'textarea',
      required: true,
      admin: {
        placeholder:
          'Bertemu lewat 3x perkenalan terkurasi di paket Hóngxiàn, kini bersiap menikah.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'memberCodes',
          label: 'Kode Member',
          type: 'text',
          required: true,
          admin: { width: '50%', placeholder: 'CD-0021 & CD-0088' },
        },
        {
          name: 'city',
          label: 'Kota',
          type: 'text',
          required: true,
          admin: { width: '50%', placeholder: 'Yogyakarta' },
        },
      ],
    },
    {
      name: 'consentOnFile',
      label: 'Persetujuan tertulis sudah ada',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description:
          'Centang hanya bila kedua member telah menyetujui kisah ini dipublikasikan.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'published',
          label: 'Tayangkan',
          type: 'checkbox',
          defaultValue: false,
          index: true,
          admin: { width: '50%' },
          validate: (value: unknown, { siblingData }: { siblingData: Record<string, unknown> }) => {
            if (value === true && siblingData?.consentOnFile !== true) {
              return 'Tidak bisa ditayangkan sebelum "Persetujuan tertulis sudah ada" dicentang.'
            }
            return true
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
