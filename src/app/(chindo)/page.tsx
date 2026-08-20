import { getPayload } from 'payload'

import config from '@/payload.config'
import { RenderBlocks, type BlockData } from '@/blocks/RenderBlocks'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteNav } from '@/components/SiteNav'
import { FaqStructuredData, OrganizationStructuredData } from '@/components/StructuredData'
import { DEFAULT_CATALOG_VISIBILITY, PUBLICATION, type CatalogVisibility } from '@/lib/catalog'

/**
 * Landing page.
 *
 * All content comes from Payload. Collection queries run once here and are passed
 * into the block renderer, so adding sections in the admin panel does not add
 * queries. `overrideAccess: false` is deliberate: it makes these run under the same
 * public access rules as the REST API, so the demo-only catalog filter and the
 * published-only story/FAQ filters are enforced by one rule rather than two.
 */
export const revalidate = 60

export default async function HomePage() {
  const payload = await getPayload({ config: await config })

  const [
    landing,
    packages,
    bundles,
    catalogProfiles,
    successStories,
    faqItems,
    settings,
    pages,
    catalogMembers,
  ] = await Promise.all([
      payload.findGlobal({ slug: 'landing-page', depth: 1 }),
      payload.find({ collection: 'packages', sort: 'order', limit: 20, overrideAccess: false }),
      payload.find({ collection: 'bundles', sort: 'order', limit: 20, depth: 1, overrideAccess: false }),
      payload.find({
        collection: 'catalog-profiles',
        sort: 'order',
        limit: 12,
        overrideAccess: false,
        /*
         * The catalogue read rule can refuse anonymous visitors outright, and a refusal
         * throws Forbidden rather than returning nothing
         * (payload/dist/auth/executeAccess.js). On a public marketing page that would be a
         * 500 caused by a setting, so ask for an empty result instead.
         */
        disableErrors: true,
      }),
      payload.find({
        collection: 'success-stories',
        sort: 'order',
        limit: 12,
        overrideAccess: false,
      }),
      payload.find({ collection: 'faq-items', sort: 'order', limit: 50, overrideAccess: false }),
      payload.findGlobal({ slug: 'site-settings', depth: 0 }),
      payload.find({
        collection: 'pages',
        limit: 20,
        depth: 0,
        overrideAccess: false,
        select: { title: true, slug: true },
      }),
      /*
       * Real member cards on show right now, for the teaser count. Demo cards are excluded
       * on purpose: a count that includes them states a number of members the business does
       * not have, on the same page that promises every profile is verified.
       */
      payload.count({
        collection: 'catalog-profiles',
        where: {
          and: [
            { isDemo: { equals: false } },
            { publication: { equals: PUBLICATION.live } },
            { visibleUntil: { greater_than: new Date().toISOString() } },
          ],
        },
        overrideAccess: true,
      }),
    ])

  const data: BlockData = {
    packages: packages.docs,
    bundles: bundles.docs,
    catalogProfiles: catalogProfiles.docs,
    successStories: successStories.docs,
    faqItems: faqItems.docs,
    kciLifetimePrice:
      typeof settings?.kciLifetimePrice === 'number' ? settings.kciLifetimePrice : null,
    catalogVisibility: (settings?.catalogVisibility ??
      DEFAULT_CATALOG_VISIBILITY) as CatalogVisibility,
    catalogMemberCount: catalogMembers.totalDocs,
  }

  return (
    <>
      <OrganizationStructuredData />
      <FaqStructuredData items={data.faqItems} />
      <SiteNav />
      <main>
        <RenderBlocks blocks={landing.blocks ?? []} data={data} />
      </main>
      <SiteFooter legalPages={pages.docs} />
    </>
  )
}
