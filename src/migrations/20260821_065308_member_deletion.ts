import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "bundles" ALTER COLUMN "package_id" DROP NOT NULL;
  ALTER TABLE "memberships" ALTER COLUMN "member_id" DROP NOT NULL;
  ALTER TABLE "memberships" ALTER COLUMN "package_id" DROP NOT NULL;
  ALTER TABLE "entitlement_events" ALTER COLUMN "member_id" DROP NOT NULL;
  ALTER TABLE "entitlement_events" ALTER COLUMN "membership_id" DROP NOT NULL;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "bundles" ALTER COLUMN "package_id" SET NOT NULL;
  ALTER TABLE "memberships" ALTER COLUMN "member_id" SET NOT NULL;
  ALTER TABLE "memberships" ALTER COLUMN "package_id" SET NOT NULL;
  ALTER TABLE "entitlement_events" ALTER COLUMN "member_id" SET NOT NULL;
  ALTER TABLE "entitlement_events" ALTER COLUMN "membership_id" SET NOT NULL;`)
}
