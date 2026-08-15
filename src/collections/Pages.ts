import type { CollectionConfig } from 'payload'

import { authenticated, publishedOrAuthenticated } from '@/access'

/**
 * Standalone content pages — in Phase 1 this means the legal pages the footer of
 * reference/chindo-date-visual.html links to but which do not exist yet:
 * Terms & Conditions, Privacy Policy, Community Guidelines.
 *
 * Legal text is not drafted here. Each page is created unpublished, and the footer
 * renders a link only for pages that are actually published — so a link never
 * points at an empty or placeholder legal document. The Privacy Policy in
 * particular is a real deliverable before Phase 2 collects KTP data.
 */
export const Pages: CollectionConfig = {
  slug: 'pages',
  labels: { singular: 'Halaman', plural: 'Halaman' },
  access: {
    read: publishedOrAuthenticated,
    create: authenticated,
    update: authenticated,
    delete: authenticated,
  },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'published'],
    description:
      'Halaman statis seperti Syarat & Ketentuan dan Kebijakan Privasi. Tautan di footer ' +
      'hanya muncul untuk halaman yang sudah ditayangkan.',
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'title',
          label: 'Judul',
          type: 'text',
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'slug',
          type: 'text',
          required: true,
          unique: true,
          index: true,
          admin: { width: '50%', placeholder: 'kebijakan-privasi' },
        },
      ],
    },
    {
      name: 'content',
      label: 'Isi',
      type: 'richText',
      required: true,
    },
    {
      name: 'published',
      label: 'Tayangkan',
      type: 'checkbox',
      defaultValue: false,
      index: true,
      admin: {
        description:
          'Biarkan tidak dicentang sampai teks hukum final diterima dari klien.',
      },
    },
  ],
}
