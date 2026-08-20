import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_introductions_state" AS ENUM('diajukan', 'menunggu_persetujuan', 'disetujui', 'berjalan', 'selesai', 'ditolak', 'dibatalkan');
  CREATE TYPE "public"."enum_introductions_origin" AS ENUM('minat_member', 'rekomendasi_matchmaker');
  CREATE TYPE "public"."enum_introductions_member_consent_decision" AS ENUM('menunggu', 'setuju', 'tolak');
  CREATE TYPE "public"."enum_introductions_candidate_consent_decision" AS ENUM('menunggu', 'setuju', 'tolak');
  CREATE TYPE "public"."enum_introductions_outcome" AS ENUM('berlanjut', 'tidak_berlanjut', 'tidak_ada_kabar');
  CREATE TYPE "public"."enum_introduction_events_from_state" AS ENUM('diajukan', 'menunggu_persetujuan', 'disetujui', 'berjalan', 'selesai', 'ditolak', 'dibatalkan');
  CREATE TYPE "public"."enum_introduction_events_to_state" AS ENUM('diajukan', 'menunggu_persetujuan', 'disetujui', 'berjalan', 'selesai', 'ditolak', 'dibatalkan');
  CREATE TABLE "introductions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"member_id" integer,
  	"candidate_id" integer,
  	"member_card_id" integer,
  	"candidate_card_id" integer,
  	"state" "enum_introductions_state" DEFAULT 'diajukan' NOT NULL,
  	"origin" "enum_introductions_origin" DEFAULT 'rekomendasi_matchmaker' NOT NULL,
  	"member_consent_decision" "enum_introductions_member_consent_decision" DEFAULT 'menunggu' NOT NULL,
  	"member_consent_decided_at" timestamp(3) with time zone,
  	"member_consent_recorded_by_id" integer,
  	"candidate_consent_decision" "enum_introductions_candidate_consent_decision" DEFAULT 'menunggu' NOT NULL,
  	"candidate_consent_decided_at" timestamp(3) with time zone,
  	"candidate_consent_recorded_by_id" integer,
  	"match_age_min" numeric,
  	"match_age_max" numeric,
  	"match_relationship_goal" varchar,
  	"match_cities" varchar,
  	"match_age_met" boolean,
  	"match_city_met" boolean,
  	"match_goal_met" boolean,
  	"match_meets_stated_criteria" boolean,
  	"match_rationale" varchar,
  	"match_assessed_at" timestamp(3) with time zone,
  	"contact_for_member_name" varchar,
  	"contact_for_member_whatsapp" varchar,
  	"contact_for_candidate_name" varchar,
  	"contact_for_candidate_whatsapp" varchar,
  	"raised_at" timestamp(3) with time zone NOT NULL,
  	"shared_at" timestamp(3) with time zone,
  	"closed_at" timestamp(3) with time zone,
  	"outcome" "enum_introductions_outcome",
  	"matchmaker_id" integer,
  	"notes" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "introduction_events" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"introduction_id" integer,
  	"member_id" integer,
  	"candidate_id" integer,
  	"from_state" "enum_introduction_events_from_state",
  	"to_state" "enum_introduction_events_to_state" NOT NULL,
  	"staff_actor_id" integer,
  	"member_actor_id" integer,
  	"occurred_at" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "entitlement_events" ADD COLUMN "introduction_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "introductions_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "introduction_events_id" integer;
  ALTER TABLE "introductions" ADD CONSTRAINT "introductions_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "introductions" ADD CONSTRAINT "introductions_candidate_id_members_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "introductions" ADD CONSTRAINT "introductions_member_card_id_catalog_profiles_id_fk" FOREIGN KEY ("member_card_id") REFERENCES "public"."catalog_profiles"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "introductions" ADD CONSTRAINT "introductions_candidate_card_id_catalog_profiles_id_fk" FOREIGN KEY ("candidate_card_id") REFERENCES "public"."catalog_profiles"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "introductions" ADD CONSTRAINT "introductions_member_consent_recorded_by_id_users_id_fk" FOREIGN KEY ("member_consent_recorded_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "introductions" ADD CONSTRAINT "introductions_candidate_consent_recorded_by_id_users_id_fk" FOREIGN KEY ("candidate_consent_recorded_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "introductions" ADD CONSTRAINT "introductions_matchmaker_id_users_id_fk" FOREIGN KEY ("matchmaker_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "introduction_events" ADD CONSTRAINT "introduction_events_introduction_id_introductions_id_fk" FOREIGN KEY ("introduction_id") REFERENCES "public"."introductions"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "introduction_events" ADD CONSTRAINT "introduction_events_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "introduction_events" ADD CONSTRAINT "introduction_events_candidate_id_members_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "introduction_events" ADD CONSTRAINT "introduction_events_staff_actor_id_users_id_fk" FOREIGN KEY ("staff_actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "introduction_events" ADD CONSTRAINT "introduction_events_member_actor_id_members_id_fk" FOREIGN KEY ("member_actor_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "introductions_member_idx" ON "introductions" USING btree ("member_id");
  CREATE INDEX "introductions_candidate_idx" ON "introductions" USING btree ("candidate_id");
  CREATE INDEX "introductions_member_card_idx" ON "introductions" USING btree ("member_card_id");
  CREATE INDEX "introductions_candidate_card_idx" ON "introductions" USING btree ("candidate_card_id");
  CREATE INDEX "introductions_state_idx" ON "introductions" USING btree ("state");
  CREATE INDEX "introductions_origin_idx" ON "introductions" USING btree ("origin");
  CREATE INDEX "introductions_member_consent_member_consent_recorded_by_idx" ON "introductions" USING btree ("member_consent_recorded_by_id");
  CREATE INDEX "introductions_candidate_consent_candidate_consent_record_idx" ON "introductions" USING btree ("candidate_consent_recorded_by_id");
  CREATE INDEX "introductions_shared_at_idx" ON "introductions" USING btree ("shared_at");
  CREATE INDEX "introductions_matchmaker_idx" ON "introductions" USING btree ("matchmaker_id");
  CREATE INDEX "introductions_updated_at_idx" ON "introductions" USING btree ("updated_at");
  CREATE INDEX "introductions_created_at_idx" ON "introductions" USING btree ("created_at");
  CREATE INDEX "introduction_events_introduction_idx" ON "introduction_events" USING btree ("introduction_id");
  CREATE INDEX "introduction_events_member_idx" ON "introduction_events" USING btree ("member_id");
  CREATE INDEX "introduction_events_candidate_idx" ON "introduction_events" USING btree ("candidate_id");
  CREATE INDEX "introduction_events_to_state_idx" ON "introduction_events" USING btree ("to_state");
  CREATE INDEX "introduction_events_staff_actor_idx" ON "introduction_events" USING btree ("staff_actor_id");
  CREATE INDEX "introduction_events_member_actor_idx" ON "introduction_events" USING btree ("member_actor_id");
  CREATE INDEX "introduction_events_occurred_at_idx" ON "introduction_events" USING btree ("occurred_at");
  CREATE INDEX "introduction_events_updated_at_idx" ON "introduction_events" USING btree ("updated_at");
  CREATE INDEX "introduction_events_created_at_idx" ON "introduction_events" USING btree ("created_at");
  ALTER TABLE "entitlement_events" ADD CONSTRAINT "entitlement_events_introduction_id_introductions_id_fk" FOREIGN KEY ("introduction_id") REFERENCES "public"."introductions"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_introductions_fk" FOREIGN KEY ("introductions_id") REFERENCES "public"."introductions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_introduction_events_fk" FOREIGN KEY ("introduction_events_id") REFERENCES "public"."introduction_events"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "entitlement_events_introduction_idx" ON "entitlement_events" USING btree ("introduction_id");
  CREATE INDEX "payload_locked_documents_rels_introductions_id_idx" ON "payload_locked_documents_rels" USING btree ("introductions_id");
  CREATE INDEX "payload_locked_documents_rels_introduction_events_id_idx" ON "payload_locked_documents_rels" USING btree ("introduction_events_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "introductions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "introduction_events" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "introductions" CASCADE;
  DROP TABLE "introduction_events" CASCADE;
  ALTER TABLE "entitlement_events" DROP CONSTRAINT "entitlement_events_introduction_id_introductions_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_introductions_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_introduction_events_fk";
  
  DROP INDEX "entitlement_events_introduction_idx";
  DROP INDEX "payload_locked_documents_rels_introductions_id_idx";
  DROP INDEX "payload_locked_documents_rels_introduction_events_id_idx";
  ALTER TABLE "entitlement_events" DROP COLUMN "introduction_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "introductions_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "introduction_events_id";
  DROP TYPE "public"."enum_introductions_state";
  DROP TYPE "public"."enum_introductions_origin";
  DROP TYPE "public"."enum_introductions_member_consent_decision";
  DROP TYPE "public"."enum_introductions_candidate_consent_decision";
  DROP TYPE "public"."enum_introductions_outcome";
  DROP TYPE "public"."enum_introduction_events_from_state";
  DROP TYPE "public"."enum_introduction_events_to_state";`)
}
