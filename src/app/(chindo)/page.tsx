import { getPayload } from 'payload'

import config from '@/payload.config'
import { RenderBlocks, type BlockData } from '@/blocks/RenderBlocks'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteNav } from '@/components/SiteNav'
import { FaqStructuredData, OrganizationStructuredData } from '@/components/StructuredData'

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

  const [landing, packages, bundles, catalogProfiles, successStories, faqItems, settings, pages] =
    await Promise.all([
      payload.findGlobal({ slug: 'landing-page', depth: 1 }),
      payload.find({ collection: 'packages', sort: 'order', limit: 20, overrideAccess: false }),
      payload.find({ collection: 'bundles', sort: 'order', limit: 20, depth: 1, overrideAccess: false }),
      payload.find({
        collection: 'catalog-profiles',
        sort: 'order',
        limit: 12,
        overrideAccess: false,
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
    ])

  const data: BlockData = {
    packages: packages.docs,
    bundles: bundles.docs,
    catalogProfiles: catalogProfiles.docs,
    successStories: successStories.docs,
    faqItems: faqItems.docs,
    kciLifetimePrice:
      typeof settings?.kciLifetimePrice === 'number' ? settings.kciLifetimePrice : null,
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
