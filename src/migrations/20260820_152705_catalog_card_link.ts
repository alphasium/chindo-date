import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_catalog_profiles_publication" AS ENUM('draf', 'tayang', 'ditarik');
  CREATE TYPE "public"."enum_site_settings_catalog_visibility" AS ENUM('public-demo', 'teaser', 'members-only');
  ALTER TABLE "catalog_profiles" ALTER COLUMN "honorific" DROP NOT NULL;
  ALTER TABLE "catalog_profiles" ALTER COLUMN "age" DROP NOT NULL;
  ALTER TABLE "catalog_profiles" ALTER COLUMN "city" DROP NOT NULL;
  ALTER TABLE "catalog_profiles" ALTER COLUMN "profession" DROP NOT NULL;
  ALTER TABLE "catalog_profiles" ALTER COLUMN "relationship_goal" DROP NOT NULL;
  ALTER TABLE "catalog_profiles" ADD COLUMN "birth_date" timestamp(3) with time zone;
  ALTER TABLE "catalog_profiles" ADD COLUMN "member_id" integer;
  ALTER TABLE "catalog_profiles" ADD COLUMN "publication" "enum_catalog_profiles_publication" DEFAULT 'draf' NOT NULL;
  ALTER TABLE "catalog_profiles" ADD COLUMN "visible_until" timestamp(3) with time zone;
  ALTER TABLE "members" ADD COLUMN "catalog_consent_granted" boolean DEFAULT false;
  ALTER TABLE "members" ADD COLUMN "catalog_consent_granted_at" timestamp(3) with time zone;
  ALTER TABLE "members" ADD COLUMN "catalog_consent_recorded_by_id" integer;
  ALTER TABLE "members" ADD COLUMN "catalog_consent_withdrawn_at" timestamp(3) with time zone;
  ALTER TABLE "site_settings" ADD COLUMN "catalog_visibility" "enum_site_settings_catalog_visibility" DEFAULT 'public-demo' NOT NULL;
  ALTER TABLE "catalog_profiles" ADD CONSTRAINT "catalog_profiles_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "members" ADD CONSTRAINT "members_catalog_consent_recorded_by_id_users_id_fk" FOREIGN KEY ("catalog_consent_recorded_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "catalog_profiles_member_idx" ON "catalog_profiles" USING btree ("member_id");
  CREATE INDEX "catalog_profiles_publication_idx" ON "catalog_profiles" USING btree ("publication");
  CREATE INDEX "catalog_profiles_visible_until_idx" ON "catalog_profiles" USING btree ("visible_until");
  CREATE INDEX "members_catalog_consent_catalog_consent_recorded_by_idx" ON "members" USING btree ("catalog_consent_recorded_by_id");`)

  /*
   * The demo cards ARE the public catalogue today, so they must survive this migration on
   * show. `publication` defaults to 'draf' — correct for a member's card, which may only
   * go live through syncCatalogCard() — and that default would otherwise empty the landing
   * page's Katalog Jodoh section the moment this runs.
   */
  const published = await db.execute(sql`
    UPDATE "catalog_profiles" SET "publication" = 'tayang' WHERE "is_demo" = true;`)

  payload.logger.info(
    `[MIGRATION] catalog_card_link: put ${published.rowCount ?? 0} demo cards back on show.`,
  )
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "catalog_profiles" DROP CONSTRAINT "catalog_profiles_member_id_members_id_fk";
  
  ALTER TABLE "members" DROP CONSTRAINT "members_catalog_consent_recorded_by_id_users_id_fk";
  
  DROP INDEX "catalog_profiles_member_idx";
  DROP INDEX "catalog_profiles_publication_idx";
  DROP INDEX "catalog_profiles_visible_until_idx";
  DROP INDEX "members_catalog_consent_catalog_consent_recorded_by_idx";
  ALTER TABLE "catalog_profiles" ALTER COLUMN "honorific" SET NOT NULL;
  ALTER TABLE "catalog_profiles" ALTER COLUMN "age" SET NOT NULL;
  ALTER TABLE "catalog_profiles" ALTER COLUMN "city" SET NOT NULL;
  ALTER TABLE "catalog_profiles" ALTER COLUMN "profession" SET NOT NULL;
  ALTER TABLE "catalog_profiles" ALTER COLUMN "relationship_goal" SET NOT NULL;
  ALTER TABLE "catalog_profiles" DROP COLUMN "birth_date";
  ALTER TABLE "catalog_profiles" DROP COLUMN "member_id";
  ALTER TABLE "catalog_profiles" DROP COLUMN "publication";
  ALTER TABLE "catalog_profiles" DROP COLUMN "visible_until";
  ALTER TABLE "members" DROP COLUMN "catalog_consent_granted";
  ALTER TABLE "members" DROP COLUMN "catalog_consent_granted_at";
  ALTER TABLE "members" DROP COLUMN "catalog_consent_recorded_by_id";
  ALTER TABLE "members" DROP COLUMN "catalog_consent_withdrawn_at";
  ALTER TABLE "site_settings" DROP COLUMN "catalog_visibility";
  DROP TYPE "public"."enum_catalog_profiles_publication";
  DROP TYPE "public"."enum_site_settings_catalog_visibility";`)
}
