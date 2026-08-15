import type { MetadataRoute } from 'next'

import { chindo } from '@/brands/chindo'

/**
 * NOTE ON LOCATION: this file must live at the app root, NOT inside the (chindo)
 * route group. Next 16 silently skips robots.ts placed in a route group — it never
 * appears in the build output and /robots.txt 404s. sitemap.ts does work inside a
 * group, which is why the two sit in different places. Verified by moving this file
 * and diffing the build manifest; do not "tidy" it back into the group.
 *
 * Indexing is OPT-IN via NEXT_PUBLIC_ALLOW_INDEXING=true.
 *
 * Defaulting to "disallow everything" means a staging or preview deploy can never
 * quietly get indexed, outrank the real site, or surface draft content in search.
 * A forgotten env var costs one deploy; an indexed staging site costs weeks.
 *
 * This is a flag rather than a hostname comparison because the production domain has
 * not been chosen yet (see the open questions in the plan).
 *
 * /admin and /api are already access controlled, so disallowing them is not a
 * security measure — it keeps them out of search results and stops crawlers burning
 * requests on authenticated endpoints.
 */
/**
 * Required by `output: 'export'`, which refuses to build a metadata route that has
 * not declared it is statically generable. This route reads no request data, so
 * forcing static changes nothing about the server build either.
 */
export const dynamic = 'force-static'

export default function robots(): MetadataRoute.Robots {
  const allowIndexing = process.env.NEXT_PUBLIC_ALLOW_INDEXING === 'true'

  if (!allowIndexing) {
    return { rules: { userAgent: '*', disallow: '/' } }
  }

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api'],
    },
    sitemap: `${chindo.siteUrl}/sitemap.xml`,
  }
}
