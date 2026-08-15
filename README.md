# Chindo Date — Phase 1

Marketing site for Chindo Date, a curated matchmaking service for the Chinese-Indonesian
community operating under Komunitas Chinese Indonesia (KCI), Yogyakarta.

**Phase 1 scope:** public marketing site, editable through a CMS, converting to WhatsApp —
which is how the business operates today. No accounts, no payments, no personal data.
Phase 2 (auth, KYC, catalog, member dashboards, admin) builds on the same codebase and
database.

Stack: Next.js 16 (App Router) · Payload CMS 3 · PostgreSQL · Tailwind CSS v4 · TypeScript.

> Project documentation, design references and client material are maintained outside this
> repository and are not published here.

---

## Setup

```bash
cp .env.example .env          # then fill PAYLOAD_SECRET (openssl rand -hex 32)
npm install
npm run db:up                 # Postgres in Docker on the port set in .env
npm run payload -- migrate    # create the schema
npm run seed                  # load site content
npm run dev
```

- Site: http://localhost:3000
- Admin: http://localhost:3000/admin

`npm run seed` creates an admin account from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.
If those are unset it skips that step and you create the first user at `/admin`.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run db:up` / `db:down` / `db:psql` | Local Postgres container |
| `npm run payload -- migrate` | Apply migrations |
| `npm run payload -- migrate:create <name>` | New migration after a schema change |
| `npm run generate:types` | Regenerate `src/payload-types.ts` |
| `npm run seed` | Reset content to the seed set (idempotent) |
| `npm run verify` | lint + typecheck + unit + e2e + accessibility |
| `npm run build:static` | Build the GitHub Pages artifact into `out/` |
| `npm run verify:static` | Check that artifact before it is published |
| `npm run verify:static:negative` | Prove those checks can fail (mutates a copy) |
| `npm run a11y` | axe-core WCAG 2.1 AA audit |

Note: `docker compose` is not required — `scripts/db.sh` uses plain `docker run`.
`docker-compose.yml` is the equivalent for hosts that do have the Compose plugin;
keep the two in sync.

---

## Architecture

```
src/
  app/(chindo)/       Public site. Route group so sibling brands can be added later
                      as further groups selected by hostname.
  app/(payload)/      Payload admin panel and API. Server-only.
  app/robots.ts       Must stay at app root — see the note in the file.
  brands/chindo.ts    Non-visual brand data (contact, wordmark, org). No colours here.
  blocks/             Landing page block schema + renderers.
  collections/        Payload collections.
  globals/            LandingPage (block composition) and SiteSettings.
  lib/cta.ts          The ONLY place that decides where a "buy" action goes.
  lib/money.ts        Rupiah formatting.
  seed/               Site content, transcribed from the design reference.
```

Three decisions worth knowing before changing anything:

1. **Colours live in `@theme` in `src/app/(chindo)/styles.css`, not in TypeScript.**
   Tailwind v4 is CSS-first; duplicating the palette into a TS file creates two
   sources that drift. Components use token classes (`bg-maroon`, `text-gold`).

2. **Commercial entities are collections; narrative is blocks.** `Packages`,
   `CatalogProfiles`, `FaqItems` and `SuccessStories` are real records with real
   fields (`durationMonths`, `introductionQuota`, `guaranteeDays`) because Phase 2
   computes membership expiry and quotas from exactly those. Headings, feature grids
   and steps are reorderable CMS blocks.

3. **`src/lib/cta.ts` is the payment seam.** Every buy button routes through it and
   currently returns a WhatsApp deep link. When a gateway is chosen, that one file
   returns `/checkout/<slug>` instead and no component changes.

### Content gating

Four rules are enforced in code rather than by convention, so that nothing reaches the
public site before it has been confirmed. Each has an e2e test that has been verified to
fail when the guard is removed.

- **Catalog profiles** — public reads are restricted to `isDemo: true`. A member profile
  cannot reach the public page or the REST/GraphQL API. Publishing real profiles is a
  Phase 2 decision requiring recorded consent (UU No. 27/2022).
- **Success stories** — `published` defaults to false and cannot be set true until
  `consentOnFile` is ticked.
- **Headline statistics** — the stats block does not render until the figures are marked
  confirmed in the admin panel.
- **Legal pages** — unpublished pages 404 and are absent from the footer and sitemap, so
  no link points at placeholder text.

A non-blocking check also runs when a bundle is saved: if its price is not below the sum
of its parts, the discrepancy is written to the log with the arithmetic, so pricing is
reviewed rather than assumed.

---

## Deploying

### GitHub Pages (proof of concept)

`.github/workflows/deploy-pages.yml` builds a static snapshot on every push to `master`
and publishes it. The workflow starts a throwaway PostgreSQL container, migrates, seeds,
exports, and verifies the artifact before publishing.

What that costs: **the CMS is not deployed.** A static host cannot run the Payload admin
panel, the API, or a database, so content changes require a rebuild. This is acceptable
for a proof of concept and is not the production architecture.

Locally, the same build is:

```bash
npm run db:up
NEXT_PUBLIC_BASE_PATH=/chindo-date npm run build:static
EXPECTED_BASE_PATH=/chindo-date npm run verify:static
npx serve out          # or any static file server
```

### Server deployment

Needs a Node runtime and PostgreSQL. Set `DATABASE_URL`, `PAYLOAD_SECRET`,
`NEXT_PUBLIC_SITE_URL`, and `NEXT_PUBLIC_ALLOW_INDEXING=true` **only** on production —
indexing is opt-in so a staging deploy can never be indexed. Run
`npm run payload -- migrate` on deploy.

Not yet configured: an email adapter. Payload currently writes mail to the console, so
admin password resets will not send. Needed before the panel is handed over.
