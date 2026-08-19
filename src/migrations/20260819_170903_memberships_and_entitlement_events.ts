import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_memberships_status" AS ENUM('menunggu_bayar', 'aktif', 'dibatalkan', 'digantikan');
  CREATE TYPE "public"."enum_memberships_grant_reason" AS ENUM('pembayaran', 'upgrade', 'manual', 'migrasi');
  CREATE TYPE "public"."enum_entitlement_events_type" AS ENUM('granted', 'carried_over', 'consumed', 'returned', 'forfeited', 'revoked');
  CREATE TABLE "memberships" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"member_id" integer NOT NULL,
  	"package_id" integer NOT NULL,
  	"status" "enum_memberships_status" DEFAULT 'menunggu_bayar' NOT NULL,
  	"grant_reason" "enum_memberships_grant_reason" DEFAULT 'pembayaran' NOT NULL,
  	"started_at" timestamp(3) with time zone,
  	"expires_at" timestamp(3) with time zone,
  	"guarantee_days" numeric,
  	"guarantee_started_at" timestamp(3) with time zone,
  	"granted_by_id" integer,
  	"supersedes_id" integer,
  	"notes" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "entitlement_events" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"member_id" integer NOT NULL,
  	"membership_id" integer NOT NULL,
  	"type" "enum_entitlement_events_type" NOT NULL,
  	"delta" numeric NOT NULL,
  	"reason" varchar NOT NULL,
  	"actor_id" integer,
  	"occurred_at" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "memberships_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "entitlement_events_id" integer;
  ALTER TABLE "memberships" ADD CONSTRAINT "memberships_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "memberships" ADD CONSTRAINT "memberships_package_id_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."packages"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "memberships" ADD CONSTRAINT "memberships_granted_by_id_users_id_fk" FOREIGN KEY ("granted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "memberships" ADD CONSTRAINT "memberships_supersedes_id_memberships_id_fk" FOREIGN KEY ("supersedes_id") REFERENCES "public"."memberships"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "entitlement_events" ADD CONSTRAINT "entitlement_events_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "entitlement_events" ADD CONSTRAINT "entitlement_events_membership_id_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "entitlement_events" ADD CONSTRAINT "entitlement_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "memberships_member_idx" ON "memberships" USING btree ("member_id");
  CREATE INDEX "memberships_package_idx" ON "memberships" USING btree ("package_id");
  CREATE INDEX "memberships_status_idx" ON "memberships" USING btree ("status");
  CREATE INDEX "memberships_expires_at_idx" ON "memberships" USING btree ("expires_at");
  CREATE INDEX "memberships_granted_by_idx" ON "memberships" USING btree ("granted_by_id");
  CREATE INDEX "memberships_supersedes_idx" ON "memberships" USING btree ("supersedes_id");
  CREATE INDEX "memberships_updated_at_idx" ON "memberships" USING btree ("updated_at");
  CREATE INDEX "memberships_created_at_idx" ON "memberships" USING btree ("created_at");
  CREATE UNIQUE INDEX "memberships_one_active_per_member_idx" ON "memberships" USING btree ("member_id") WHERE "memberships"."status" = 'aktif';
  CREATE INDEX "entitlement_events_member_idx" ON "entitlement_events" USING btree ("member_id");
  CREATE INDEX "entitlement_events_membership_idx" ON "entitlement_events" USING btree ("membership_id");
  CREATE INDEX "entitlement_events_type_idx" ON "entitlement_events" USING btree ("type");
  CREATE INDEX "entitlement_events_actor_idx" ON "entitlement_events" USING btree ("actor_id");
  CREATE INDEX "entitlement_events_updated_at_idx" ON "entitlement_events" USING btree ("updated_at");
  CREATE INDEX "entitlement_events_created_at_idx" ON "entitlement_events" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_memberships_fk" FOREIGN KEY ("memberships_id") REFERENCES "public"."memberships"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_entitlement_events_fk" FOREIGN KEY ("entitlement_events_id") REFERENCES "public"."entitlement_events"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_memberships_id_idx" ON "payload_locked_documents_rels" USING btree ("memberships_id");
  CREATE INDEX "payload_locked_documents_rels_entitlement_events_id_idx" ON "payload_locked_documents_rels" USING btree ("entitlement_events_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "memberships" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "entitlement_events" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "memberships" CASCADE;
  DROP TABLE "entitlement_events" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_memberships_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_entitlement_events_fk";
  
  DROP INDEX "payload_locked_documents_rels_memberships_id_idx";
  DROP INDEX "payload_locked_documents_rels_entitlement_events_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "memberships_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "entitlement_events_id";
  DROP TYPE "public"."enum_memberships_status";
  DROP TYPE "public"."enum_memberships_grant_reason";
  DROP TYPE "public"."enum_entitlement_events_type";`)
}
