import { sql } from 'drizzle-orm'
import { uniqueIndex } from 'drizzle-orm/pg-core'
import type { PostgresSchemaHook } from '@payloadcms/drizzle/postgres'

import { ACTIVE_STATUS } from '@/collections/Memberships'

/**
 * Database constraints Payload's collection config cannot express.
 *
 * WHY THIS FILE EXISTS RATHER THAN A LINE OF SQL IN A MIGRATION
 *
 * The partial unique index below was first hand-written into the migration. It worked on a
 * freshly migrated database and then vanished on every developer machine, because outside CI
 * the Postgres adapter pushes the schema derived from this config (`push` in payload.config.ts)
 * and drops anything that config does not describe. The guard was silently absent exactly
 * where it was most likely to be needed — a local database, with two browser tabs open.
 *
 * Declaring it here puts it inside the schema, so `push` creates it, `migrate:create`
 * generates it, and `db:check` notices if it goes missing. One definition, three consumers.
 */

/** Postgres identifier. Referenced by the test that proves the constraint, so it is exported. */
export const ONE_ACTIVE_MEMBERSHIP_INDEX = 'memberships_one_active_per_member_idx'

/**
 * ONE ACTIVE MEMBERSHIP PER MEMBER (ADR-0013).
 *
 * The `beforeChange` hook on the collection refuses a second activation and produces a
 * readable message in the admin panel. It cannot be the real guard: it runs a SELECT and then
 * an INSERT, so two staff activating at the same moment both pass the SELECT before either
 * insert lands. This index is what actually fails the second one.
 *
 * Partial, so it constrains only live rows. A member accumulates any number of expired,
 * cancelled and superseded memberships — that is the normal history of a renewing customer,
 * and a plain unique index would forbid it.
 */
export const oneActiveMembershipPerMember: PostgresSchemaHook = ({ schema, extendTable }) => {
  const table = schema.tables.memberships

  // Fail loudly rather than skip. A silent no-op here is precisely the failure this file was
  // written to stop — the constraint would be absent and nothing would say so.
  if (!table) {
    throw new Error(
      '[DB][ERROR] afterSchemaInit could not find the `memberships` table. The collection was ' +
        'renamed or removed; update src/db/schemaHooks.ts to match.',
    )
  }

  extendTable({
    table,
    extraConfig: (columns) => {
      const memberColumn = columns.member
      const statusColumn = columns.status

      if (!memberColumn || !statusColumn) {
        throw new Error(
          '[DB][ERROR] `memberships` is missing the `member` or `status` column, so the ' +
            'one-active-membership index cannot be built. A field was renamed; update ' +
            'src/db/schemaHooks.ts.',
        )
      }

      return {
        oneActivePerMember: uniqueIndex(ONE_ACTIVE_MEMBERSHIP_INDEX)
          .on(memberColumn)
          /*
           * `sql.raw` around the literal, not plain interpolation.
           *
           * Interpolating the value directly makes Drizzle bind it as a parameter, and the
           * generated migration then reads `WHERE "status" = $1` — valid as a query, invalid
           * as the DDL a migration executes, so the migration fails on a real deploy while
           * everything looks fine locally under dev push. `ACTIVE_STATUS` is a constant in
           * this repository, not input, so writing it into the statement is safe.
           */
          .where(sql`${statusColumn} = ${sql.raw(`'${ACTIVE_STATUS}'`)}`),
      }
    },
  })

  return schema
}
