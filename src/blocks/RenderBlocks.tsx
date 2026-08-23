import type {
  Bundle,
  CatalogProfile,
  FaqItem,
  LandingPage,
  Package,
  SuccessStory,
} from '@/payload-types'

import { ButtonLink } from '@/components/Button'
import { CatalogCard } from '@/components/CatalogCard'
import { FaqAccordion } from '@/components/FaqAccordion'
import { BundleCard, PackageCard } from '@/components/PackageCard'
import { Section, SectionHead, type SectionTone } from '@/components/Section'
import { CATALOG_VISIBILITY, type CatalogVisibility } from '@/lib/catalog'
import { getCatalogAccessCta, getConsultationCta } from '@/lib/cta'

type Block = NonNullable<LandingPage['blocks']>[number]

/**
 * Collection data the blocks render. Fetched once by the page and passed down, so
 * a page with N blocks still issues a fixed number of queries.
 */
export type BlockData = {
  packages: Package[]
  bundles: Bundle[]
  catalogProfiles: CatalogProfile[]
  successStories: SuccessStory[]
  faqItems: FaqItem[]
  kciLifetimePrice: number | null
  /** What an anonymous visitor may see of the catalogue (ADR-0014). */
  catalogVisibility: CatalogVisibility
  /** Real member cards currently on show. Demo cards are deliberately not counted. */
  catalogMemberCount: number
}

/** Stable anchor per section type, so nav and footer links keep working if blocks move. */
const ANCHORS: Partial<Record<Block['blockType'], string>> = {
  steps: 'cara-kerja',
  packages: 'paket',
  catalog: 'katalog',
  stories: 'stories',
  faq: 'faq',
  matchmaking: 'matchmaking',
}

/**
 * The background every section sits on.
 *
 * `gold` means "paint nothing and let the page-wide gold field show through" — see
 * `src/app/(chindo)/styles.css`. It is the majority here on purpose: the client asked for
 * gold to carry the surface (docs/client/feedback-log.md, 2026-08-18 "Background emas"),
 * and cream is what breaks a long run of it.
 *
 * This is a map, not a rule. It replaced an every-other-section parity counter, which had
 * two problems the client's request made intolerable: the tone of a section depended on
 * how many sections happened to render before it, so gating one block silently re-banded
 * every block after it; and it could only ever alternate two tones, which cannot express
 * "gold, gold, cream" at all.
 *
 * Editing this is a commit, deliberately — decided with Alvin on 2026-08-23. Each tone
 * carries a text-contrast consequence (see the comment on SectionTone), so it is not a
 * choice that belongs in the CMS next to the copy.
 */
const TONES: Record<Block['blockType'], SectionTone> = {
  hero: 'gold',
  stats: 'cream',
  featureGrid: 'gold',
  steps: 'cream',
  catalog: 'gold',
  matchmaking: 'maroon',
  packages: 'cream',
  stories: 'gold',
  cities: 'maroonDark',
  faq: 'gold',
  cta: 'cream',
}

export function RenderBlocks({ blocks, data }: { blocks: Block[]; data: BlockData }) {
  return (
    <>
      {blocks.map((block, index) => (
        <RenderBlock
          key={block.id ?? index}
          block={block}
          data={data}
          tone={TONES[block.blockType]}
        />
      ))}
    </>
  )
}

function RenderBlock({
  block,
  data,
  tone,
}: {
  block: Block
  data: BlockData
  tone: SectionTone
}) {
  switch (block.blockType) {
    case 'hero':
      return <HeroSection block={block} />

    case 'stats':
      // Guarded twice on purpose: willRender keeps it out of the background rhythm,
      // and StatsSection refuses to render unverified figures on its own so the
      // guard survives being called from anywhere else.
      return <StatsSection block={block} />

    case 'featureGrid':
      return (
        <Section id={block.style === 'card' ? 'keamanan' : 'kenapa'} tone={tone}>
          <SectionHead kicker={block.kicker} heading={block.heading} intro={block.intro} />
          <div
            className={`mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 ${
              block.style === 'card' ? 'gap-6' : ''
            }`}
          >
            {/*
              Panels on a gold section are `cream`, not `cream-alt`. cream-alt is 1.03:1
              from the field and vanishes into it; cream is 1.13:1 and reads as lifted off
              it. cream-alt is still correct for a panel sitting on a cream section.
            */}
            {(block.cards ?? []).map((card, i) => (
              <div
                key={card.id ?? i}
                className={
                  block.style === 'card'
                    ? 'rounded-sm border border-line bg-cream p-6'
                    : 'border-t border-gold/40 pt-5'
                }
              >
                <h3 className="font-display text-lg text-maroon">{card.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{card.body}</p>
              </div>
            ))}
          </div>
        </Section>
      )

    case 'steps':
      return (
        <Section id={ANCHORS.steps} tone={tone}>
          <SectionHead kicker={block.kicker} heading={block.heading} />
          <ol className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {(block.steps ?? []).map((step, i) => (
              <li key={step.id ?? i}>
                {/*
                  `gold-dark`, not `gold`. These numerals are content — they carry the step
                  order — so 1.4.3 applies. At 30px they are large text and need 3:1;
                  --color-gold on cream reaches 2.89:1 and fails. gold-dark reaches 6.68:1.
                */}
                <span className="font-display text-3xl text-gold-dark">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-3 font-display text-base text-maroon">{step.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">{step.body}</p>
              </li>
            ))}
          </ol>
        </Section>
      )

    case 'matchmaking':
      return (
        <Section id={ANCHORS.matchmaking} tone={tone}>
          <SectionHead
            kicker={block.kicker}
            heading={block.heading}
            intro={block.body}
            onDark
          />
          <div className="mt-10 flex flex-wrap gap-3">
            {(block.criteria ?? []).map((c, i) => (
              <span
                key={c.id ?? i}
                className="rounded-full border border-gold/40 px-4 py-1.5 text-[13px] text-cream-alt/90"
              >
                {c.text}
              </span>
            ))}
          </div>
          {block.exampleScore ? (
            <div className="mt-12 max-w-md rounded-sm border border-gold/40 bg-white/5 p-6">
              <p className="text-sm text-gold-light">Contoh Compatibility Score</p>
              <p className="mt-2 font-display text-4xl text-cream">{block.exampleScore}</p>
              {block.exampleBody ? (
                <p className="mt-3 text-[13px] leading-relaxed text-cream-alt/75">
                  {block.exampleBody}
                </p>
              ) : null}
            </div>
          ) : null}
        </Section>
      )

    case 'packages':
      return <PackagesSection block={block} data={data} tone={tone} />

    case 'catalog':
      return (
        <Section id={ANCHORS.catalog} tone={tone}>
          <SectionHead kicker={block.kicker} heading={block.heading} intro={block.note} />
          {data.catalogProfiles.length > 0 ? (
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {data.catalogProfiles.map((profile) => (
                <CatalogCard key={profile.id} profile={profile} />
              ))}
            </div>
          ) : null}
          <CatalogGate
            visibility={data.catalogVisibility}
            memberCount={data.catalogMemberCount}
            shownCards={data.catalogProfiles.length}
          />
        </Section>
      )

    case 'stories':
      // Nothing published means nothing consented. Render no heading either, rather
      // than an empty section implying stories are coming.
      if (data.successStories.length === 0) return null
      return (
        <Section id={ANCHORS.stories} tone={tone}>
          <SectionHead kicker={block.kicker} heading={block.heading} intro={block.intro} />
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {data.successStories.map((story) => (
              <blockquote
                key={story.id}
                className="rounded-sm border border-line bg-cream p-6"
              >
                <p aria-hidden="true" className="font-display text-3xl text-gold">
                  &ldquo;
                </p>
                <p className="text-sm leading-relaxed text-ink">{story.quote}</p>
                <footer className="mt-4 text-[13px] text-ink-soft">
                  {story.memberCodes} · {story.city}
                </footer>
              </blockquote>
            ))}
          </div>
        </Section>
      )

    case 'cities':
      return (
        <Section tone={tone}>
          <div className="text-center">
            <SectionHead
              kicker={block.kicker}
              heading={block.heading}
              align="center"
              onDark
            />
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              {(block.cities ?? []).map((c, i) => (
                <span
                  key={c.id ?? i}
                  className="rounded-full border border-gold/40 px-5 py-2 text-sm text-cream-alt/90"
                >
                  {c.name}
                </span>
              ))}
            </div>
          </div>
        </Section>
      )

    case 'faq':
      if (data.faqItems.length === 0) return null
      return (
        <Section id={ANCHORS.faq} tone={tone}>
          <SectionHead kicker={block.kicker} heading={block.heading} />
          <FaqAccordion items={data.faqItems} />
        </Section>
      )

    case 'cta':
      return (
        <Section tone={tone}>
          <div className="text-center">
            <h2 className="text-3xl md:text-4xl">{block.heading}</h2>
            {block.body ? (
              <p className="mx-auto mt-4 max-w-md text-sm text-ink-soft">{block.body}</p>
            ) : null}
            <div className="mt-8 flex flex-wrap justify-center gap-4">
              <ButtonLink cta={getConsultationCta(block.primaryCtaLabel)} />
              {block.secondaryCtaLabel ? (
                <ButtonLink
                  cta={getConsultationCta(block.secondaryCtaLabel)}
                  variant="ghost"
                />
              ) : null}
            </div>
          </div>
        </Section>
      )

    default: {
      // Exhaustiveness guard: adding a block type without a renderer is a compile error.
      const _never: never = block
      return null
    }
  }
}

function HeroSection({ block }: { block: Extract<Block, { blockType: 'hero' }> }) {
  return (
    /*
      No background of its own any more. This gradient used to live here, hero-only, and it
      is the exact effect the client picked out on 2026-08-23 — so it was promoted to the
      page surface in `(chindo)/styles.css` rather than duplicated per section. Painting
      anything here would now occlude the field it came from.
    */
    <section id="top" className="overflow-hidden px-6 pt-16 pb-20 md:px-10 md:pt-24">
      <div className="mx-auto grid max-w-content items-center gap-14 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          {block.eyebrowZh || block.eyebrowId ? (
            <p className="text-[13px] font-semibold tracking-[0.18em] uppercase text-gold-dark">
              {[block.eyebrowZh, block.eyebrowId].filter(Boolean).join(' · ')}
            </p>
          ) : null}
          <h1 className="mt-4 text-4xl leading-[1.15] md:text-5xl">{block.heading}</h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-ink-soft">{block.lede}</p>

          <div className="mt-9 flex flex-wrap gap-4">
            <ButtonLink cta={getConsultationCta(block.primaryCtaLabel)} />
            {block.secondaryCtaLabel ? (
              <a
                href="#katalog"
                className="inline-flex items-center justify-center rounded-sm border border-maroon px-6 py-3 font-body text-sm tracking-[0.02em] text-maroon transition-colors duration-200 hover:bg-maroon hover:text-cream"
              >
                {block.secondaryCtaLabel}
              </a>
            ) : null}
          </div>

          {block.trustBadges?.length ? (
            <ul className="mt-12 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-8 sm:grid-cols-4">
              {block.trustBadges.map((b, i) => (
                <li key={b.id ?? i} className="text-[13px] leading-snug text-ink-soft">
                  <span aria-hidden="true" className="mr-1.5 text-gold">
                    ✦
                  </span>
                  {b.text}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div
          className="relative mx-auto aspect-[4/5] w-full max-w-sm rounded-sm border border-gold/40 bg-cream md:max-w-md"
          style={{
            boxShadow:
              '0 0 0 1px rgba(176,141,87,.35), 0 20px 45px -25px rgba(176,141,87,.45)',
          }}
        >
          <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
            <div className="h-24 w-24 rounded-full border-2 border-gold/60" />
            <p className="font-display text-lg text-maroon">CD-0001 · Ci</p>
            <p className="text-sm text-ink-soft">
              Yogyakarta · 28 · Terverifikasi
              <br />
              Profil anonim — siluet menjaga privasi member
            </p>
            <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-gold/50 bg-cream px-3 py-1 text-xs text-gold-dark">
              <span aria-hidden="true">✓</span> Verified Member
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}

function StatsSection({ block }: { block: Extract<Block, { blockType: 'stats' }> }) {
  // Gated on client confirmation — see the StatsBlock field description. Publishing
  // unverified headline figures is the risk this guard exists to prevent.
  if (!block.verified) return null
  if (!block.items?.length) return null

  return (
    /* Opaque cream, matching TONES.stats: a band that separates the hero from the run
       of gold below it. Not `cream-alt`, which is only 1.03:1 from the field and would
       read as a seam rather than a band. */
    <section className="border-y border-line bg-cream">
      <div className="mx-auto grid max-w-content gap-8 px-6 py-12 sm:grid-cols-2 md:px-10 lg:grid-cols-4">
        {block.items.map((item, i) => (
          <div key={item.id ?? i}>
            <p className="font-display text-3xl text-maroon">{item.value}</p>
            <p className="mt-1 text-[13px] text-ink-soft">{item.label}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

function PackagesSection({
  block,
  data,
  tone,
}: {
  block: Extract<Block, { blockType: 'packages' }>
  data: BlockData
  tone: SectionTone
}) {
  return (
    <Section id={ANCHORS.packages} tone={tone}>
      <SectionHead kicker={block.kicker} heading={block.heading} intro={block.intro} />

      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {data.packages.map((pkg) => (
          <PackageCard key={pkg.id} pkg={pkg} />
        ))}
      </div>

      {data.bundles.length > 0 ? (
        <div className="mt-12 rounded-sm border border-dashed border-gold bg-white/50 p-6 md:p-8">
          {block.bundleHeading ? (
            <h3 className="font-display text-xl text-maroon">{block.bundleHeading}</h3>
          ) : null}
          {block.bundleBody ? (
            <p className="mt-2 max-w-2xl text-sm text-ink-soft">{block.bundleBody}</p>
          ) : null}

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.bundles.map((bundle) => (
              <BundleCard
                key={bundle.id}
                bundle={bundle}
                separateTotal={separateTotalFor(bundle, data)}
              />
            ))}
          </div>
        </div>
      ) : null}
    </Section>
  )
}

/**
 * What the same thing costs bought separately: KCI lifetime + the package's member
 * price. Returns null when either input is unknown, so the card simply omits the
 * comparison rather than showing a wrong one.
 */
function separateTotalFor(bundle: Bundle, data: BlockData): number | null {
  if (data.kciLifetimePrice === null) return null
  const pkg =
    typeof bundle.package === 'object'
      ? bundle.package
      : data.packages.find((p) => p.id === bundle.package)
  if (!pkg || typeof pkg.priceMember !== 'number') return null
  return data.kciLifetimePrice + pkg.priceMember
}

/**
 * What an anonymous visitor is told about the rest of the catalogue (ADR-0014).
 *
 * Three states, because what non-members should see is the client's decision and has not
 * been made — it is a setting so the answer is a toggle rather than a rebuild.
 *
 * The count is of real member cards only. Counting demo cards would state a number of
 * members the business does not have, on the page that also promises every profile is
 * verified.
 */
function CatalogGate({
  visibility,
  memberCount,
  shownCards,
}: {
  visibility: CatalogVisibility
  memberCount: number
  shownCards: number
}) {
  const teaser = visibility === CATALOG_VISIBILITY.teaser

  return (
    <div className="border-line mt-10 border-t pt-8 text-center">
      {teaser && memberCount > 0 ? (
        <p className="text-ink-soft text-sm">
          Ada {memberCount} profil member terverifikasi di Katalog Jodoh saat ini.
        </p>
      ) : null}

      <p className="text-ink-soft mt-1 text-sm">
        {shownCards > 0
          ? 'Katalog lengkap terbuka untuk member yang keanggotaannya aktif.'
          : 'Katalog Jodoh hanya terbuka untuk member yang keanggotaannya aktif.'}
      </p>

      <ButtonLink cta={getCatalogAccessCta()} variant="ghost" className="mt-5" />
    </div>
  )
}
