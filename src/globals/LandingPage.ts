import type { GlobalConfig } from 'payload'

import { anyone, authenticated } from '@/access'
import { landingBlocks } from '@/blocks/config'

/**
 * The Chindo Date landing page, composed of reorderable blocks.
 *
 * A global rather than a collection: there is exactly one landing page per brand,
 * and a global gives it a stable, singular editing surface. When KCI and SMI are
 * added, each brand gets its own global (or this gains a brand field) — the block
 * components are already brand-agnostic.
 */
export const LandingPage: GlobalConfig = {
  slug: 'landing-page',
  label: 'Halaman Depan',
  access: { read: anyone, update: authenticated },
  admin: {
    description:
      'Susunan halaman depan. Blok dapat diurutkan ulang dan disembunyikan tanpa deploy.',
  },
  fields: [
    {
      name: 'blocks',
      label: 'Bagian Halaman',
      type: 'blocks',
      blocks: landingBlocks,
      admin: {
        initCollapsed: true,
      },
    },
  ],
}
