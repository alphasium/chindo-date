import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_catalog_profiles_honorific" AS ENUM('Ko', 'Ci');
  CREATE TYPE "public"."enum_catalog_profiles_relationship_goal" AS ENUM('marriage', 'serious');
  CREATE TYPE "public"."enum_landing_page_blocks_feature_grid_style" AS ENUM('rule', 'card');
  CREATE TABLE "packages_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"text" varchar NOT NULL
  );
  
  CREATE TABLE "packages" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name_zh" varchar NOT NULL,
  	"name_pinyin" varchar NOT NULL,
  	"tier" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"tagline" varchar,
  	"duration_months" numeric NOT NULL,
  	"price_member" numeric NOT NULL,
  	"price_non_member" numeric NOT NULL,
  	"savings_label" varchar,
  	"introduction_quota" numeric DEFAULT 0 NOT NULL,
  	"guarantee_days" numeric DEFAULT 0 NOT NULL,
  	"recommended" boolean DEFAULT false,
  	"order" numeric DEFAULT 0 NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "bundles" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"package_id" integer NOT NULL,
  	"price" numeric NOT NULL,
  	"order" numeric DEFAULT 0 NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "catalog_profiles" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"code" varchar NOT NULL,
  	"honorific" "enum_catalog_profiles_honorific" NOT NULL,
  	"age" numeric NOT NULL,
  	"city" varchar NOT NULL,
  	"profession" varchar NOT NULL,
  	"relationship_goal" "enum_catalog_profiles_relationship_goal" NOT NULL,
  	"verified" boolean DEFAULT true,
  	"is_demo" boolean DEFAULT true NOT NULL,
  	"order" numeric DEFAULT 0 NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "success_stories" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"quote" varchar NOT NULL,
  	"member_codes" varchar NOT NULL,
  	"city" varchar NOT NULL,
  	"consent_on_file" boolean DEFAULT false,
  	"published" boolean DEFAULT false,
  	"order" numeric DEFAULT 0 NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "faq_items" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"question" varchar NOT NULL,
  	"answer" varchar NOT NULL,
  	"published" boolean DEFAULT true,
  	"order" numeric DEFAULT 0 NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "pages" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"content" jsonb NOT NULL,
  	"published" boolean DEFAULT false,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "media" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"alt" varchar NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"url" varchar,
  	"thumbnail_u_r_l" varchar,
  	"filename" varchar,
  	"mime_type" varchar,
  	"filesize" numeric,
  	"width" numeric,
  	"height" numeric,
  	"focal_x" numeric,
  	"focal_y" numeric
  );
  
  CREATE TABLE "users_sessions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"created_at" timestamp(3) with time zone,
  	"expires_at" timestamp(3) with time zone NOT NULL
  );
  
  CREATE TABLE "users" (
  	"id" serial PRIMARY KEY NOT NULL,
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
  
  CREATE TABLE "payload_kv" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"data" jsonb NOT NULL
  );
  
  CREATE TABLE "payload_locked_documents" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"global_slug" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_locked_documents_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"packages_id" integer,
  	"bundles_id" integer,
  	"catalog_profiles_id" integer,
  	"success_stories_id" integer,
  	"faq_items_id" integer,
  	"pages_id" integer,
  	"media_id" integer,
  	"users_id" integer
  );
  
  CREATE TABLE "payload_preferences" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar,
  	"value" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_preferences_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"users_id" integer
  );
  
  CREATE TABLE "payload_migrations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"batch" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "landing_page_blocks_hero_trust_badges" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"text" varchar NOT NULL
  );
  
  CREATE TABLE "landing_page_blocks_hero" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"eyebrow_zh" varchar,
  	"eyebrow_id" varchar,
  	"heading" varchar NOT NULL,
  	"lede" varchar NOT NULL,
  	"primary_cta_label" varchar NOT NULL,
  	"secondary_cta_label" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "landing_page_blocks_stats_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar NOT NULL,
  	"label" varchar NOT NULL
  );
  
  CREATE TABLE "landing_page_blocks_stats" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"verified" boolean DEFAULT false,
  	"block_name" varchar
  );
  
  CREATE TABLE "landing_page_blocks_feature_grid_cards" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar NOT NULL,
  	"body" varchar NOT NULL
  );
  
  CREATE TABLE "landing_page_blocks_feature_grid" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"kicker" varchar,
  	"heading" varchar NOT NULL,
  	"intro" varchar,
  	"style" "enum_landing_page_blocks_feature_grid_style" DEFAULT 'rule' NOT NULL,
  	"block_name" varchar
  );
  
  CREATE TABLE "landing_page_blocks_steps_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar NOT NULL,
  	"body" varchar NOT NULL
  );
  
  CREATE TABLE "landing_page_blocks_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"kicker" varchar,
  	"heading" varchar NOT NULL,
  	"block_name" varchar
  );
  
  CREATE TABLE "landing_page_blocks_matchmaking_criteria" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"text" varchar NOT NULL
  );
  
  CREATE TABLE "landing_page_blocks_matchmaking" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"kicker" varchar,
  	"heading" varchar NOT NULL,
  	"body" varchar NOT NULL,
  	"example_score" varchar,
  	"example_body" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "landing_page_blocks_packages" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"kicker" varchar,
  	"heading" varchar NOT NULL,
  	"intro" varchar,
  	"bundle_heading" varchar,
  	"bundle_body" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "landing_page_blocks_catalog" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"kicker" varchar,
  	"heading" varchar NOT NULL,
  	"note" varchar DEFAULT 'Data contoh — profil ditampilkan anonim dengan kode member & siluet untuk menjaga privasi.' NOT NULL,
  	"block_name" varchar
  );
  
  CREATE TABLE "landing_page_blocks_stories" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"kicker" varchar,
  	"heading" varchar NOT NULL,
  	"intro" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "landing_page_blocks_cities_cities" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL
  );
  
  CREATE TABLE "landing_page_blocks_cities" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"kicker" varchar,
  	"heading" varchar NOT NULL,
  	"block_name" varchar
  );
  
  CREATE TABLE "landing_page_blocks_faq" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"kicker" varchar,
  	"heading" varchar NOT NULL,
  	"block_name" varchar
  );
  
  CREATE TABLE "landing_page_blocks_cta" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar NOT NULL,
  	"body" varchar,
  	"primary_cta_label" varchar NOT NULL,
  	"secondary_cta_label" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "landing_page" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "site_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"kci_lifetime_price" numeric DEFAULT 250000 NOT NULL,
  	"guarantee_terms_url" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "packages_features" ADD CONSTRAINT "packages_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."packages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bundles" ADD CONSTRAINT "bundles_package_id_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."packages"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "users_sessions" ADD CONSTRAINT "users_sessions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_locked_documents"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_packages_fk" FOREIGN KEY ("packages_id") REFERENCES "public"."packages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_bundles_fk" FOREIGN KEY ("bundles_id") REFERENCES "public"."bundles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_catalog_profiles_fk" FOREIGN KEY ("catalog_profiles_id") REFERENCES "public"."catalog_profiles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_success_stories_fk" FOREIGN KEY ("success_stories_id") REFERENCES "public"."success_stories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_faq_items_fk" FOREIGN KEY ("faq_items_id") REFERENCES "public"."faq_items"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_pages_fk" FOREIGN KEY ("pages_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_preferences"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_hero_trust_badges" ADD CONSTRAINT "landing_page_blocks_hero_trust_badges_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page_blocks_hero"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_hero" ADD CONSTRAINT "landing_page_blocks_hero_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_stats_items" ADD CONSTRAINT "landing_page_blocks_stats_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page_blocks_stats"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_stats" ADD CONSTRAINT "landing_page_blocks_stats_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_feature_grid_cards" ADD CONSTRAINT "landing_page_blocks_feature_grid_cards_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page_blocks_feature_grid"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_feature_grid" ADD CONSTRAINT "landing_page_blocks_feature_grid_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_steps_steps" ADD CONSTRAINT "landing_page_blocks_steps_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page_blocks_steps"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_steps" ADD CONSTRAINT "landing_page_blocks_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_matchmaking_criteria" ADD CONSTRAINT "landing_page_blocks_matchmaking_criteria_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page_blocks_matchmaking"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_matchmaking" ADD CONSTRAINT "landing_page_blocks_matchmaking_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_packages" ADD CONSTRAINT "landing_page_blocks_packages_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_catalog" ADD CONSTRAINT "landing_page_blocks_catalog_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_stories" ADD CONSTRAINT "landing_page_blocks_stories_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_cities_cities" ADD CONSTRAINT "landing_page_blocks_cities_cities_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page_blocks_cities"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_cities" ADD CONSTRAINT "landing_page_blocks_cities_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_faq" ADD CONSTRAINT "landing_page_blocks_faq_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "landing_page_blocks_cta" ADD CONSTRAINT "landing_page_blocks_cta_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."landing_page"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "packages_features_order_idx" ON "packages_features" USING btree ("_order");
  CREATE INDEX "packages_features_parent_id_idx" ON "packages_features" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "packages_slug_idx" ON "packages" USING btree ("slug");
  CREATE INDEX "packages_updated_at_idx" ON "packages" USING btree ("updated_at");
  CREATE INDEX "packages_created_at_idx" ON "packages" USING btree ("created_at");
  CREATE UNIQUE INDEX "bundles_slug_idx" ON "bundles" USING btree ("slug");
  CREATE INDEX "bundles_package_idx" ON "bundles" USING btree ("package_id");
  CREATE INDEX "bundles_updated_at_idx" ON "bundles" USING btree ("updated_at");
  CREATE INDEX "bundles_created_at_idx" ON "bundles" USING btree ("created_at");
  CREATE UNIQUE INDEX "catalog_profiles_code_idx" ON "catalog_profiles" USING btree ("code");
  CREATE INDEX "catalog_profiles_is_demo_idx" ON "catalog_profiles" USING btree ("is_demo");
  CREATE INDEX "catalog_profiles_updated_at_idx" ON "catalog_profiles" USING btree ("updated_at");
  CREATE INDEX "catalog_profiles_created_at_idx" ON "catalog_profiles" USING btree ("created_at");
  CREATE INDEX "success_stories_published_idx" ON "success_stories" USING btree ("published");
  CREATE INDEX "success_stories_updated_at_idx" ON "success_stories" USING btree ("updated_at");
  CREATE INDEX "success_stories_created_at_idx" ON "success_stories" USING btree ("created_at");
  CREATE INDEX "faq_items_published_idx" ON "faq_items" USING btree ("published");
  CREATE INDEX "faq_items_updated_at_idx" ON "faq_items" USING btree ("updated_at");
  CREATE INDEX "faq_items_created_at_idx" ON "faq_items" USING btree ("created_at");
  CREATE UNIQUE INDEX "pages_slug_idx" ON "pages" USING btree ("slug");
  CREATE INDEX "pages_published_idx" ON "pages" USING btree ("published");
  CREATE INDEX "pages_updated_at_idx" ON "pages" USING btree ("updated_at");
  CREATE INDEX "pages_created_at_idx" ON "pages" USING btree ("created_at");
  CREATE INDEX "media_updated_at_idx" ON "media" USING btree ("updated_at");
  CREATE INDEX "media_created_at_idx" ON "media" USING btree ("created_at");
  CREATE UNIQUE INDEX "media_filename_idx" ON "media" USING btree ("filename");
  CREATE INDEX "users_sessions_order_idx" ON "users_sessions" USING btree ("_order");
  CREATE INDEX "users_sessions_parent_id_idx" ON "users_sessions" USING btree ("_parent_id");
  CREATE INDEX "users_updated_at_idx" ON "users" USING btree ("updated_at");
  CREATE INDEX "users_created_at_idx" ON "users" USING btree ("created_at");
  CREATE UNIQUE INDEX "users_email_idx" ON "users" USING btree ("email");
  CREATE UNIQUE INDEX "payload_kv_key_idx" ON "payload_kv" USING btree ("key");
  CREATE INDEX "payload_locked_documents_global_slug_idx" ON "payload_locked_documents" USING btree ("global_slug");
  CREATE INDEX "payload_locked_documents_updated_at_idx" ON "payload_locked_documents" USING btree ("updated_at");
  CREATE INDEX "payload_locked_documents_created_at_idx" ON "payload_locked_documents" USING btree ("created_at");
  CREATE INDEX "payload_locked_documents_rels_order_idx" ON "payload_locked_documents_rels" USING btree ("order");
  CREATE INDEX "payload_locked_documents_rels_parent_idx" ON "payload_locked_documents_rels" USING btree ("parent_id");
  CREATE INDEX "payload_locked_documents_rels_path_idx" ON "payload_locked_documents_rels" USING btree ("path");
  CREATE INDEX "payload_locked_documents_rels_packages_id_idx" ON "payload_locked_documents_rels" USING btree ("packages_id");
  CREATE INDEX "payload_locked_documents_rels_bundles_id_idx" ON "payload_locked_documents_rels" USING btree ("bundles_id");
  CREATE INDEX "payload_locked_documents_rels_catalog_profiles_id_idx" ON "payload_locked_documents_rels" USING btree ("catalog_profiles_id");
  CREATE INDEX "payload_locked_documents_rels_success_stories_id_idx" ON "payload_locked_documents_rels" USING btree ("success_stories_id");
  CREATE INDEX "payload_locked_documents_rels_faq_items_id_idx" ON "payload_locked_documents_rels" USING btree ("faq_items_id");
  CREATE INDEX "payload_locked_documents_rels_pages_id_idx" ON "payload_locked_documents_rels" USING btree ("pages_id");
  CREATE INDEX "payload_locked_documents_rels_media_id_idx" ON "payload_locked_documents_rels" USING btree ("media_id");
  CREATE INDEX "payload_locked_documents_rels_users_id_idx" ON "payload_locked_documents_rels" USING btree ("users_id");
  CREATE INDEX "payload_preferences_key_idx" ON "payload_preferences" USING btree ("key");
  CREATE INDEX "payload_preferences_updated_at_idx" ON "payload_preferences" USING btree ("updated_at");
  CREATE INDEX "payload_preferences_created_at_idx" ON "payload_preferences" USING btree ("created_at");
  CREATE INDEX "payload_preferences_rels_order_idx" ON "payload_preferences_rels" USING btree ("order");
  CREATE INDEX "payload_preferences_rels_parent_idx" ON "payload_preferences_rels" USING btree ("parent_id");
  CREATE INDEX "payload_preferences_rels_path_idx" ON "payload_preferences_rels" USING btree ("path");
  CREATE INDEX "payload_preferences_rels_users_id_idx" ON "payload_preferences_rels" USING btree ("users_id");
  CREATE INDEX "payload_migrations_updated_at_idx" ON "payload_migrations" USING btree ("updated_at");
  CREATE INDEX "payload_migrations_created_at_idx" ON "payload_migrations" USING btree ("created_at");
  CREATE INDEX "landing_page_blocks_hero_trust_badges_order_idx" ON "landing_page_blocks_hero_trust_badges" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_hero_trust_badges_parent_id_idx" ON "landing_page_blocks_hero_trust_badges" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_hero_order_idx" ON "landing_page_blocks_hero" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_hero_parent_id_idx" ON "landing_page_blocks_hero" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_hero_path_idx" ON "landing_page_blocks_hero" USING btree ("_path");
  CREATE INDEX "landing_page_blocks_stats_items_order_idx" ON "landing_page_blocks_stats_items" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_stats_items_parent_id_idx" ON "landing_page_blocks_stats_items" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_stats_order_idx" ON "landing_page_blocks_stats" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_stats_parent_id_idx" ON "landing_page_blocks_stats" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_stats_path_idx" ON "landing_page_blocks_stats" USING btree ("_path");
  CREATE INDEX "landing_page_blocks_feature_grid_cards_order_idx" ON "landing_page_blocks_feature_grid_cards" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_feature_grid_cards_parent_id_idx" ON "landing_page_blocks_feature_grid_cards" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_feature_grid_order_idx" ON "landing_page_blocks_feature_grid" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_feature_grid_parent_id_idx" ON "landing_page_blocks_feature_grid" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_feature_grid_path_idx" ON "landing_page_blocks_feature_grid" USING btree ("_path");
  CREATE INDEX "landing_page_blocks_steps_steps_order_idx" ON "landing_page_blocks_steps_steps" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_steps_steps_parent_id_idx" ON "landing_page_blocks_steps_steps" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_steps_order_idx" ON "landing_page_blocks_steps" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_steps_parent_id_idx" ON "landing_page_blocks_steps" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_steps_path_idx" ON "landing_page_blocks_steps" USING btree ("_path");
  CREATE INDEX "landing_page_blocks_matchmaking_criteria_order_idx" ON "landing_page_blocks_matchmaking_criteria" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_matchmaking_criteria_parent_id_idx" ON "landing_page_blocks_matchmaking_criteria" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_matchmaking_order_idx" ON "landing_page_blocks_matchmaking" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_matchmaking_parent_id_idx" ON "landing_page_blocks_matchmaking" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_matchmaking_path_idx" ON "landing_page_blocks_matchmaking" USING btree ("_path");
  CREATE INDEX "landing_page_blocks_packages_order_idx" ON "landing_page_blocks_packages" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_packages_parent_id_idx" ON "landing_page_blocks_packages" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_packages_path_idx" ON "landing_page_blocks_packages" USING btree ("_path");
  CREATE INDEX "landing_page_blocks_catalog_order_idx" ON "landing_page_blocks_catalog" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_catalog_parent_id_idx" ON "landing_page_blocks_catalog" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_catalog_path_idx" ON "landing_page_blocks_catalog" USING btree ("_path");
  CREATE INDEX "landing_page_blocks_stories_order_idx" ON "landing_page_blocks_stories" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_stories_parent_id_idx" ON "landing_page_blocks_stories" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_stories_path_idx" ON "landing_page_blocks_stories" USING btree ("_path");
  CREATE INDEX "landing_page_blocks_cities_cities_order_idx" ON "landing_page_blocks_cities_cities" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_cities_cities_parent_id_idx" ON "landing_page_blocks_cities_cities" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_cities_order_idx" ON "landing_page_blocks_cities" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_cities_parent_id_idx" ON "landing_page_blocks_cities" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_cities_path_idx" ON "landing_page_blocks_cities" USING btree ("_path");
  CREATE INDEX "landing_page_blocks_faq_order_idx" ON "landing_page_blocks_faq" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_faq_parent_id_idx" ON "landing_page_blocks_faq" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_faq_path_idx" ON "landing_page_blocks_faq" USING btree ("_path");
  CREATE INDEX "landing_page_blocks_cta_order_idx" ON "landing_page_blocks_cta" USING btree ("_order");
  CREATE INDEX "landing_page_blocks_cta_parent_id_idx" ON "landing_page_blocks_cta" USING btree ("_parent_id");
  CREATE INDEX "landing_page_blocks_cta_path_idx" ON "landing_page_blocks_cta" USING btree ("_path");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "packages_features" CASCADE;
  DROP TABLE "packages" CASCADE;
  DROP TABLE "bundles" CASCADE;
  DROP TABLE "catalog_profiles" CASCADE;
  DROP TABLE "success_stories" CASCADE;
  DROP TABLE "faq_items" CASCADE;
  DROP TABLE "pages" CASCADE;
  DROP TABLE "media" CASCADE;
  DROP TABLE "users_sessions" CASCADE;
  DROP TABLE "users" CASCADE;
  DROP TABLE "payload_kv" CASCADE;
  DROP TABLE "payload_locked_documents" CASCADE;
  DROP TABLE "payload_locked_documents_rels" CASCADE;
  DROP TABLE "payload_preferences" CASCADE;
  DROP TABLE "payload_preferences_rels" CASCADE;
  DROP TABLE "payload_migrations" CASCADE;
  DROP TABLE "landing_page_blocks_hero_trust_badges" CASCADE;
  DROP TABLE "landing_page_blocks_hero" CASCADE;
  DROP TABLE "landing_page_blocks_stats_items" CASCADE;
  DROP TABLE "landing_page_blocks_stats" CASCADE;
  DROP TABLE "landing_page_blocks_feature_grid_cards" CASCADE;
  DROP TABLE "landing_page_blocks_feature_grid" CASCADE;
  DROP TABLE "landing_page_blocks_steps_steps" CASCADE;
  DROP TABLE "landing_page_blocks_steps" CASCADE;
  DROP TABLE "landing_page_blocks_matchmaking_criteria" CASCADE;
  DROP TABLE "landing_page_blocks_matchmaking" CASCADE;
  DROP TABLE "landing_page_blocks_packages" CASCADE;
  DROP TABLE "landing_page_blocks_catalog" CASCADE;
  DROP TABLE "landing_page_blocks_stories" CASCADE;
  DROP TABLE "landing_page_blocks_cities_cities" CASCADE;
  DROP TABLE "landing_page_blocks_cities" CASCADE;
  DROP TABLE "landing_page_blocks_faq" CASCADE;
  DROP TABLE "landing_page_blocks_cta" CASCADE;
  DROP TABLE "landing_page" CASCADE;
  DROP TABLE "site_settings" CASCADE;
  DROP TYPE "public"."enum_catalog_profiles_honorific";
  DROP TYPE "public"."enum_catalog_profiles_relationship_goal";
  DROP TYPE "public"."enum_landing_page_blocks_feature_grid_style";`)
}
