import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_members_honorific" AS ENUM('Ko', 'Ci');
  CREATE TYPE "public"."enum_members_account_status" AS ENUM('active', 'suspended', 'closed');
  CREATE TYPE "public"."enum_members_verification" AS ENUM('belum', 'menunggu_wawancara', 'terverifikasi');
  CREATE TYPE "public"."enum_members_profile_relationship_goal" AS ENUM('marriage', 'serious');
  CREATE TYPE "public"."enum_members_criteria_relationship_goal" AS ENUM('marriage', 'serious');
  CREATE TYPE "public"."enum_users_roles" AS ENUM('admin', 'matchmaker');
  CREATE TABLE "members_criteria_cities" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"city" varchar NOT NULL
  );
  
  CREATE TABLE "members_sessions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"created_at" timestamp(3) with time zone,
  	"expires_at" timestamp(3) with time zone NOT NULL
  );
  
  CREATE TABLE "members" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"code" varchar,
  	"honorific" "enum_members_honorific" NOT NULL,
  	"full_name" varchar NOT NULL,
  	"display_name" varchar NOT NULL,
  	"birth_date" timestamp(3) with time zone NOT NULL,
  	"whatsapp" varchar NOT NULL,
  	"city" varchar NOT NULL,
  	"account_status" "enum_members_account_status" DEFAULT 'active' NOT NULL,
  	"verification" "enum_members_verification" DEFAULT 'belum' NOT NULL,
  	"verified_by_id" integer,
  	"verified_at" timestamp(3) with time zone,
  	"interview_notes" varchar,
  	"profile_occupation" varchar,
  	"profile_education" varchar,
  	"profile_relationship_goal" "enum_members_profile_relationship_goal",
  	"profile_family_values" varchar,
  	"profile_marriage_readiness" varchar,
  	"criteria_age_min" numeric,
  	"criteria_age_max" numeric,
  	"criteria_relationship_goal" "enum_members_criteria_relationship_goal",
  	"criteria_notes" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"email" varchar NOT NULL,
  	"reset_password_token" varchar,
  	"reset_password_expiration" timestamp(3) with time zone,
  	"salt" varchar,
  	"hash" varchar,
  	"login_attempts" numeric DEFAULT 0,
  	"lock_until" timestamp(3) with time zone
  );
  
  CREATE TABLE "users_roles" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_users_roles",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  ALTER TABLE "users" ADD COLUMN "name" varchar;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "members_id" integer;
  ALTER TABLE "payload_preferences_rels" ADD COLUMN "members_id" integer;
  ALTER TABLE "members_criteria_cities" ADD CONSTRAINT "members_criteria_cities_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "members_sessions" ADD CONSTRAINT "members_sessions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "members" ADD CONSTRAINT "members_verified_by_id_users_id_fk" FOREIGN KEY ("verified_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "users_roles" ADD CONSTRAINT "users_roles_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "members_criteria_cities_order_idx" ON "members_criteria_cities" USING btree ("_order");
  CREATE INDEX "members_criteria_cities_parent_id_idx" ON "members_criteria_cities" USING btree ("_parent_id");
  CREATE INDEX "members_sessions_order_idx" ON "members_sessions" USING btree ("_order");
  CREATE INDEX "members_sessions_parent_id_idx" ON "members_sessions" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "members_code_idx" ON "members" USING btree ("code");
  CREATE UNIQUE INDEX "members_whatsapp_idx" ON "members" USING btree ("whatsapp");
  CREATE INDEX "members_account_status_idx" ON "members" USING btree ("account_status");
  CREATE INDEX "members_verification_idx" ON "members" USING btree ("verification");
  CREATE INDEX "members_verified_by_idx" ON "members" USING btree ("verified_by_id");
  CREATE INDEX "members_updated_at_idx" ON "members" USING btree ("updated_at");
  CREATE INDEX "members_created_at_idx" ON "members" USING btree ("created_at");
  CREATE UNIQUE INDEX "members_email_idx" ON "members" USING btree ("email");
  CREATE INDEX "users_roles_order_idx" ON "users_roles" USING btree ("order");
  CREATE INDEX "users_roles_parent_idx" ON "users_roles" USING btree ("parent_id");
  CREATE INDEX "users_roles_value_idx" ON "users_roles" USING btree ("value");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_members_fk" FOREIGN KEY ("members_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_members_fk" FOREIGN KEY ("members_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_members_id_idx" ON "payload_locked_documents_rels" USING btree ("members_id");
  CREATE INDEX "payload_preferences_rels_members_id_idx" ON "payload_preferences_rels" USING btree ("members_id");`)

  /*
   * Backfill: give every pre-existing staff account the admin role.
   *
   * `roles` is required and defaults to ['admin'], but a default only applies to rows
   * created after it exists. Accounts created before this migration have no role at all,
   * and src/access refuses the admin panel to a staff user with an empty role list — so
   * without this, applying the migration locks the existing administrator out of their own
   * CMS. Deliberately not "every user is an admin from now on": it is a one-off repair of
   * rows that predate the concept of a role.
   */
  await db.execute(sql`
  INSERT INTO "users_roles" ("order", "parent_id", "value")
  SELECT 1, "users"."id", 'admin'::"public"."enum_users_roles"
  FROM "users"
  WHERE NOT EXISTS (
    SELECT 1 FROM "users_roles" WHERE "users_roles"."parent_id" = "users"."id"
  );`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "members_criteria_cities" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "members_sessions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "members" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "users_roles" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "members_criteria_cities" CASCADE;
  DROP TABLE "members_sessions" CASCADE;
  DROP TABLE "members" CASCADE;
  DROP TABLE "users_roles" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_members_fk";
  
  ALTER TABLE "payload_preferences_rels" DROP CONSTRAINT "payload_preferences_rels_members_fk";
  
  DROP INDEX "payload_locked_documents_rels_members_id_idx";
  DROP INDEX "payload_preferences_rels_members_id_idx";
  ALTER TABLE "users" DROP COLUMN "name";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "members_id";
  ALTER TABLE "payload_preferences_rels" DROP COLUMN "members_id";
  DROP TYPE "public"."enum_members_honorific";
  DROP TYPE "public"."enum_members_account_status";
  DROP TYPE "public"."enum_members_verification";
  DROP TYPE "public"."enum_members_profile_relationship_goal";
  DROP TYPE "public"."enum_members_criteria_relationship_goal";
  DROP TYPE "public"."enum_users_roles";`)
}
