import 'dotenv/config'
import { getPayload } from 'payload'

import config from '../payload.config'
import * as seed from './data'
import { PUBLICATION } from '@/lib/catalog'

/**
 * Idempotent seed.
 *
 * Re-running updates existing documents rather than duplicating them, so it is safe
 * to run against a database an editor has already touched — with the caveat that it
 * overwrites edits to the seeded documents. That is the intended behaviour: the seed
 * is the mockup's content, and re-seeding means "reset to the mockup".
 *
 * Run with: npm run seed
 */

/**
 * Returns the document's raw ID, NOT a string. The Postgres adapter uses integer
 * IDs, and a relationship field rejects the stringified form ("1" vs 1) with an
 * opaque "field is invalid" error. Pass the ID through untouched.
 */
/**
 * A birth date that reads as exactly `age` today.
 *
 * The mockup's cards show 31, 27, 29 and 33, and the catalogue derives every age from a
 * birth date rather than storing one (ADR-0014). Six months back from the birthday keeps
 * the seeded card showing the mockup's number for the next six months, and reseeding moves
 * it along. Demo data only — a real member's birth date is a fact, not a construction.
 */
function birthDateForAge(age: number): string {
  const date = new Date()
  date.setFullYear(date.getFullYear() - age)
  date.setDate(date.getDate() - 183)
  return date.toISOString()
}

async function upsertBySlug(
  payload: Awaited<ReturnType<typeof getPayload>>,
  collection: 'packages' | 'bundles' | 'pages',
  slug: string,
  data: Record<string, unknown>,
): Promise<number | string> {
  const existing = await payload.find({
    collection,
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 0,
  })

  if (existing.docs.length > 0) {
    const id = existing.docs[0].id
    await payload.update({ collection, id, data: data as never })
    return id
  }

  const created = await payload.create({ collection, data: data as never })
  return created.id
}

async function upsertByField(
  payload: Awaited<ReturnType<typeof getPayload>>,
  collection: 'catalog-profiles' | 'success-stories' | 'faq-items',
  field: string,
  value: string,
  data: Record<string, unknown>,
): Promise<void> {
  const existing = await payload.find({
    collection,
    where: { [field]: { equals: value } },
    limit: 1,
    depth: 0,
  })

  if (existing.docs.length > 0) {
    await payload.update({ collection, id: existing.docs[0].id, data: data as never })
    return
  }

  await payload.create({ collection, data: data as never })
}

async function run() {
  const payload = await getPayload({ config: await config })
  const log = payload.logger

  log.info('[SEED] Starting')

  // --- Admin user -----------------------------------------------------------
  // Credentials come from the environment. Never hardcode a default admin
  // password: a seeded well-known credential is a live account on every deploy.
  const adminEmail = process.env.SEED_ADMIN_EMAIL
  const adminPassword = process.env.SEED_ADMIN_PASSWORD

  if (!adminEmail || !adminPassword) {
    log.warn(
      '[SEED][WARN] SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set — skipping admin user. ' +
        'Create one at /admin on first visit, or set both and re-run.',
    )
  } else {
    const existing = await payload.find({
      collection: 'users',
      where: { email: { equals: adminEmail } },
      limit: 1,
      depth: 0,
    })
    if (existing.docs.length === 0) {
      await payload.create({
        collection: 'users',
        // `roles` is explicit: the seeded account is the first admin, and a staff user
        // with no role cannot open the panel (see src/access).
        data: { email: adminEmail, password: adminPassword, roles: ['admin'] },
      })
      log.info(`[SEED] Created admin user email=${adminEmail}`)
    } else {
      log.info(`[SEED] Admin user already exists email=${adminEmail} — left unchanged`)
    }
  }

  // --- Site settings --------------------------------------------------------
  // Seeded before bundles: the bundle pricing check reads kciLifetimePrice.
  await payload.updateGlobal({
    slug: 'site-settings',
    data: { kciLifetimePrice: 250_000 },
  })
  log.info('[SEED] Site settings updated kciLifetimePrice=250000')

  // --- Packages -------------------------------------------------------------
  const packageIdBySlug = new Map<string, number | string>()
  for (const pkg of seed.packages) {
    const { features, ...rest } = pkg
    const id = await upsertBySlug(payload, 'packages', pkg.slug, {
      ...rest,
      features: features.map((text) => ({ text })),
    })
    packageIdBySlug.set(pkg.slug, id)
  }
  log.info(`[SEED] Packages upserted count=${seed.packages.length}`)

  // --- Bundles --------------------------------------------------------------
  // The beforeChange hook on this collection emits [BUNDLES][WARN] for any bundle
  // that is not actually cheaper than buying separately. Expect three warnings
  // here — that is the mockup's pricing problem surfacing, not a seed failure.
  for (const bundle of seed.bundles) {
    const packageId = packageIdBySlug.get(bundle.packageSlug)
    if (!packageId) {
      throw new Error(
        `[SEED][ERROR] Bundle "${bundle.slug}" references unknown package ` +
          `"${bundle.packageSlug}". Known: ${[...packageIdBySlug.keys()].join(', ')}`,
      )
    }
    const { packageSlug: _packageSlug, ...rest } = bundle
    await upsertBySlug(payload, 'bundles', bundle.slug, { ...rest, package: packageId })
  }
  log.info(`[SEED] Bundles upserted count=${seed.bundles.length}`)

  // --- Catalog profiles (demo only) ----------------------------------------
  for (const profile of seed.catalogProfiles) {
    const { displayAge, ...rest } = profile
    await upsertByField(payload, 'catalog-profiles', 'code', profile.code, {
      ...rest,
      birthDate: birthDateForAge(displayAge),
      // Demo cards are the public catalogue in Phase 1, so they are seeded on show. A
      // member's card can only reach this state through syncCatalogCard().
      publication: PUBLICATION.live,
    })
  }
  log.info(
    `[SEED] Catalog profiles upserted count=${seed.catalogProfiles.length} (all isDemo=true)`,
  )

  // --- Success stories (unpublished, no consent) ---------------------------
  for (const story of seed.successStories) {
    await upsertByField(payload, 'success-stories', 'memberCodes', story.memberCodes, story)
  }
  log.info(
    `[SEED] Success stories upserted count=${seed.successStories.length} ` +
      '(published=false — mockup labels these as demo data)',
  )

  // --- FAQ ------------------------------------------------------------------
  for (const item of seed.faqItems) {
    await upsertByField(payload, 'faq-items', 'question', item.question, {
      ...item,
      published: true,
    })
  }
  log.info(`[SEED] FAQ items upserted count=${seed.faqItems.length}`)

  // --- Legal pages (unpublished placeholders) ------------------------------
  for (const page of seed.pages) {
    await upsertBySlug(payload, 'pages', page.slug, page)
  }
  log.info(
    `[SEED] Legal pages upserted count=${seed.pages.length} ` +
      '(published=false — awaiting client legal text)',
  )

  // --- Landing page ---------------------------------------------------------
  await payload.updateGlobal({
    slug: 'landing-page',
    data: { blocks: seed.landingBlocks as never },
  })
  log.info(`[SEED] Landing page updated blocks=${seed.landingBlocks.length}`)

  log.info('[SEED] Done')
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[SEED][ERROR] Seed failed:', err)
    process.exit(1)
  })
