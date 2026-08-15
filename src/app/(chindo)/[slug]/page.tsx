import { RichText } from '@payloadcms/richtext-lexical/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'

import config from '@/payload.config'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteNav } from '@/components/SiteNav'

/**
 * Standalone content pages — in Phase 1, the legal documents.
 *
 * `overrideAccess: false` applies the collection's public read rule, so an
 * unpublished page 404s for visitors rather than being readable by anyone who
 * guesses the slug. Draft legal text must not be publicly reachable.
 */
export const revalidate = 60

/**
 * Only published pages exist as routes. Unknown slugs 404 rather than being
 * rendered on demand — which also makes this route valid under `output: 'export'`,
 * where a dynamic segment must enumerate its params at build time.
 */
export const dynamicParams = false

export async function generateStaticParams() {
  const payload = await getPayload({ config: await config })
  const pages = await payload.find({
    collection: 'pages',
    limit: 100,
    depth: 0,
    overrideAccess: false,
    select: { slug: true },
  })
  return pages.docs.map((page) => ({ slug: page.slug }))
}

type Params = { params: Promise<{ slug: string }> }

async function findPage(slug: string) {
  const payload = await getPayload({ config: await config })
  const result = await payload.find({
    collection: 'pages',
    where: { slug: { equals: slug } },
    limit: 1,
    overrideAccess: false,
  })
  return result.docs[0] ?? null
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params
  const page = await findPage(slug)
  if (!page) return {}
  return {
    title: page.title,
    alternates: { canonical: `/${page.slug}` },
    // `robots` is deliberately NOT set here. Metadata returned by a route overrides
    // the layout's, so setting index:true would silently defeat the site-wide
    // noindex in ../layout.tsx on every environment where indexing is off — and on
    // a subpath deploy that meta tag is the only control that applies at all.
  }
}

export default async function ContentPage({ params }: Params) {
  const { slug } = await params
  const page = await findPage(slug)
  if (!page) notFound()

  const payload = await getPayload({ config: await config })
  const legalPages = await payload.find({
    collection: 'pages',
    limit: 20,
    depth: 0,
    overrideAccess: false,
    select: { title: true, slug: true },
  })

  return (
    <>
      <SiteNav />
      <main className="mx-auto max-w-3xl px-6 py-20 md:px-10">
        <h1 className="text-3xl md:text-4xl">{page.title}</h1>
        <div className="mt-8 space-y-4 text-sm leading-relaxed text-ink-soft [&_a]:text-maroon [&_a]:underline [&_h2]:mt-10 [&_h2]:text-2xl [&_h3]:mt-8 [&_h3]:text-xl [&_li]:ml-5 [&_ol]:list-decimal [&_ul]:list-disc">
          <RichText data={page.content} />
        </div>
      </main>
      <SiteFooter legalPages={legalPages.docs} />
    </>
  )
}
