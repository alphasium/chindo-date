import type { MetadataRoute } from 'next'
import { getPayload } from 'payload'

import config from '@/payload.config'
import { chindo } from '@/brands/chindo'

/**
 * Only published pages are listed. `overrideAccess: false` reuses the collection's
 * public read rule, so an unpublished legal page cannot be advertised to crawlers
 * through the sitemap while 404ing to anyone who follows the link.
 */
/** See the note in src/app/robots.ts — required by `output: 'export'`. */
export const dynamic = 'force-static'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const payload = await getPayload({ config: await config })

  const pages = await payload.find({
    collection: 'pages',
    limit: 100,
    depth: 0,
    overrideAccess: false,
    select: { slug: true, updatedAt: true },
  })

  return [
    {
      url: `${chindo.siteUrl}/`,
      changeFrequency: 'weekly',
      priority: 1,
    },
    ...pages.docs.map((page) => ({
      url: `${chindo.siteUrl}/${page.slug}`,
      lastModified: page.updatedAt ? new Date(page.updatedAt) : undefined,
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    })),
  ]
}
