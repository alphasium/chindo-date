import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  /*
   * Backfill before dropping, not after — there is no after.
   *
   * Age stops being a column and becomes a value derived from a birth date on every read
   * (ADR-0014), so every existing row needs a birth date that reproduces the age it was
   * showing. Six months before the birthday keeps the displayed number unchanged for the
   * next six months and then moves it on by one, which is what a real birth date does.
   *
   * Rows that already carry a birth date are left alone: this migration runs after
   * catalog_card_link, and anything written in between is more accurate than this estimate.
   */
  const backfilled = await db.execute(sql`
    UPDATE "catalog_profiles"
    SET "birth_date" = now() - make_interval(years => "age"::int) - interval '183 days'
    WHERE "birth_date" IS NULL AND "age" IS NOT NULL;`)

  payload.logger.info(
    `[MIGRATION] catalog_drop_stored_age: derived a birth date for ${backfilled.rowCount ?? 0} ` +
      `cards before dropping the age column.`,
  )

  await db.execute(sql`
   ALTER TABLE "catalog_profiles" DROP COLUMN "age";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "catalog_profiles" ADD COLUMN "age" numeric;`)
}
