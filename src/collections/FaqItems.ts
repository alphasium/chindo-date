import type { CollectionConfig } from 'payload'

import { publishedOrStaff, staff } from '@/access'

/**
 * FAQ entries.
 *
 * Source: reference/chindo-date-visual.html #faq and
 *         reference/Chindo_Date_Prototype.html #faq
 *
 * Kept as its own collection rather than a landing-page block: the same entries are
 * reused in structured data (FAQPage schema) and will be reused in the Phase 2 help
 * centre, so they need stable IDs.
 */
export const FaqItems: CollectionConfig = {
  slug: 'faq-items',
  labels: { singular: 'FAQ', plural: 'FAQ' },
  access: {
    read: publishedOrStaff,
    create: staff,
    update: staff,
    delete: staff,
  },
  defaultSort: 'order',
  admin: {
    useAsTitle: 'question',
    defaultColumns: ['question', 'published', 'order'],
  },
  fields: [
    {
      name: 'question',
      label: 'Pertanyaan',
      type: 'text',
      required: true,
    },
    {
      name: 'answer',
      label: 'Jawaban',
      type: 'textarea',
      required: true,
    },
    {
      type: 'row',
      fields: [
        {
          name: 'published',
          label: 'Tayangkan',
          type: 'checkbox',
          defaultValue: true,
          index: true,
          admin: { width: '50%' },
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
