/**
 * Prints the number of published `pages` rows.
 *
 * Used by scripts/build-static.sh to decide whether the /[slug] route can be part of
 * a static export. `output: 'export'` fails the build when a dynamic route's
 * generateStaticParams() returns an empty array, and it legitimately returns empty
 * while every legal page is still unpublished — which is the correct state until the
 * client supplies real legal text.
 *
 * Queries directly rather than booting Payload: this runs on every export build and
 * only needs one integer.
 */
import pg from 'pg'

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  console.error('[PAGES][ERROR] DATABASE_URL is not set')
  process.exit(1)
}

const client = new pg.Client({ connectionString })

try {
  await client.connect()
  const { rows } = await client.query('SELECT COUNT(*)::int AS n FROM pages WHERE published = true')
  process.stdout.write(String(rows[0]?.n ?? 0))
} catch (err) {
  // Fail loudly. Guessing zero here would silently drop content pages from a deploy
  // that should have included them.
  console.error(
    `[PAGES][ERROR] Could not count published pages: ${err instanceof Error ? err.message : err}`,
  )
  process.exit(1)
} finally {
  await client.end()
}
