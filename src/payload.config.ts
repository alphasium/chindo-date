import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Bundles } from './collections/Bundles'
import { CatalogProfiles } from './collections/CatalogProfiles'
import { EntitlementEvents } from './collections/EntitlementEvents'
import { FaqItems } from './collections/FaqItems'
import { IntroductionEvents } from './collections/IntroductionEvents'
import { Introductions } from './collections/Introductions'
import { Media } from './collections/Media'
import { Members } from './collections/Members'
import { Memberships } from './collections/Memberships'
import { Packages } from './collections/Packages'
import { Pages } from './collections/Pages'
import { SuccessStories } from './collections/SuccessStories'
import { Users } from './collections/Users'
import { oneActiveMembershipPerMember } from './db/schemaHooks'
import { buildEmailAdapter } from './email'
import { LandingPage } from './globals/LandingPage'
import { SiteSettings } from './globals/SiteSettings'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

if (!process.env.PAYLOAD_SECRET) {
  // Fail at boot rather than silently signing sessions with an empty secret.
  throw new Error('[CONFIG][ERROR] PAYLOAD_SECRET is not set. Copy .env.example to .env.')
}

if (!process.env.DATABASE_URL) {
  throw new Error('[CONFIG][ERROR] DATABASE_URL is not set. Copy .env.example to .env.')
}

/**
 * The origin this instance is served from.
 *
 * Payload needs it for session cookies, CSRF checks and admin redirects, none of which
 * can be inferred once the site is not on localhost. It comes from the same variable the
 * public site already uses for canonical URLs, so there is one origin, not two that can
 * disagree. The localhost fallback matches src/brands/chindo.ts.
 */
const serverURL = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') || 'http://localhost:3000'

export default buildConfig({
  serverURL,
  /*
   * Allowlists, not wildcards. Admin and public site share one origin today; a split
   * (an app subdomain, a custom domain in front of the CMS) adds entries here rather
   * than opening this up. `csrf` is what stops another site posting to Payload with a
   * member's cookie once member auth exists.
   */
  cors: [serverURL],
  csrf: [serverURL],
  /*
   * Transport chosen in src/email — the file sink in development, SMTP in production,
   * and a hard boot failure if a production deploy forgets to configure one. Payload's
   * default is to log mail to the console, which sends nothing and looks fine.
   */
  email: await buildEmailAdapter(),
  admin: {
    /*
     * Exactly one collection may log into the admin panel. Keeping it `users` is what
     * closes the CMS to members — not a role check, but the shape of the config. See
     * ADR-0010.
     */
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [
    // Content shown on the public site
    Packages,
    Bundles,
    CatalogProfiles,
    SuccessStories,
    FaqItems,
    Pages,
    // People
    Members,
    // What a member bought, and every change to their quota (ADR-0013)
    Memberships,
    EntitlementEvents,
    // How two members meet, and every move that got them there (ADR-0015)
    Introductions,
    IntroductionEvents,
    // Infrastructure
    Media,
    Users,
  ],
  globals: [LandingPage, SiteSettings],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URL,
    },
    /*
     * Dev schema push stays on locally and is off on CI.
     *
     * Outside NODE_ENV=production the adapter pushes the schema directly and writes
     * a `payload_migrations` row with batch = -1. `payload migrate` reads that row as
     * an unresolved dev state and stops on an interactive stdin prompt, which on a CI
     * runner is an unanswerable question — the job hangs rather than failing. On CI
     * the migrations are the only source of schema, so pushing is wrong there anyway.
     */
    push: process.env.CI !== 'true',
    /*
     * Constraints the collection config cannot express, declared as part of the schema so
     * that dev push, migration generation and the drift check all see the same thing. A
     * constraint written only into a migration is dropped by the next dev push and nothing
     * reports it. See src/db/schemaHooks.ts.
     */
    afterSchemaInit: [oneActiveMembershipPerMember],
  }),
  graphQL: {
    // This is Payload's default. Pinned explicitly because the playground template
    // loads fonts from Google and exposes a schema browser — neither belongs on a
    // production host, and a silent upstream default change should not enable it.
    disablePlaygroundInProduction: true,
  },
  sharp,
  plugins: [],
})
