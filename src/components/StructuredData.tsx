import type { FaqItem } from '@/payload-types'

import { chindo, instagramUrl } from '@/brands/chindo'

/**
 * JSON-LD.
 *
 * Rendered as script tags rather than through next/script so they are present in the
 * server-rendered HTML — crawlers should not have to execute JavaScript to see them.
 *
 * Only facts that are actually true are emitted. Deliberately absent: aggregate
 * ratings, review counts and member totals, since those numbers are not confirmed
 * yet and misrepresenting them in structured data is worse than in body copy,
 * because search engines surface it as a claim.
 */

function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      // Content is built from our own data, not user input. `JSON.stringify` escapes
      // quotes; the `<` replacement blocks a `</script>` breakout if any CMS string
      // ever contains one.
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, '\\u003c'),
      }}
    />
  )
}

export function OrganizationStructuredData() {
  return (
    <JsonLd
      data={{
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: chindo.name,
        url: chindo.siteUrl,
        description:
          'Layanan perjodohan terkurasi untuk komunitas Tionghoa-Indonesia, di bawah ' +
          `naungan ${chindo.parentOrg.name} (${chindo.parentOrg.short}).`,
        parentOrganization: {
          '@type': 'Organization',
          name: chindo.parentOrg.name,
          alternateName: chindo.parentOrg.short,
        },
        address: {
          '@type': 'PostalAddress',
          addressLocality: chindo.parentOrg.city,
          addressCountry: 'ID',
        },
        contactPoint: {
          '@type': 'ContactPoint',
          contactType: 'customer service',
          telephone: `+${chindo.contact.whatsappE164}`,
          email: chindo.contact.email,
          availableLanguage: ['id', 'en'],
        },
        sameAs: [instagramUrl()],
      }}
    />
  )
}

export function FaqStructuredData({ items }: { items: FaqItem[] }) {
  if (items.length === 0) return null

  return (
    <JsonLd
      data={{
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: items.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: { '@type': 'Answer', text: item.answer },
        })),
      }}
    />
  )
}
