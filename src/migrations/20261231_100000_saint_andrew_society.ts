import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

// Schema for the Saint Andrew Society: its global (with drafts), the new tab on
// the home page and the role permissions. Additive only. Written by hand (no
// local database), and checked against the Payload config by tests/unit.ts.

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TYPE "public"."enum_saint_andrew_society_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__saint_andrew_society_v_version_status" AS ENUM('draft', 'published');

  CREATE TABLE "saint_andrew_society_aims_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"examples" varchar
  );

  CREATE TABLE "saint_andrew_society_aims_photos" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"image_id" integer,
  	"caption" varchar
  );

  CREATE TABLE "saint_andrew_society_groups_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"ages" varchar,
  	"text" varchar
  );

  CREATE TABLE "saint_andrew_society_origins_mottoes" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"text" varchar,
  	"translation" varchar
  );

  CREATE TABLE "saint_andrew_society_gallery_photos" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"image_id" integer,
  	"caption" varchar,
  	"consent_confirmed" boolean DEFAULT false
  );

  CREATE TABLE "saint_andrew_society" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"meeting_starts_at" timestamp(3) with time zone,
  	"meeting_place" varchar DEFAULT '2A St Stephens Road, Pinelands',
  	"meeting_note" varchar DEFAULT 'If you are interested, ask about this month’s meeting, or just come along.',
  	"meeting_to_be_confirmed_text" varchar DEFAULT 'Dates shared on WhatsApp',
  	"hero_motto" varchar DEFAULT 'Ave Cor Mariae',
  	"hero_heading" varchar DEFAULT 'The Saint Andrew Society',
  	"hero_intro" varchar DEFAULT 'A worldwide Marian association of young women, meeting each month at our chapel in Pinelands.',
  	"hero_image_id" integer,
  	"requests_crest_id" integer,
  	"requests_crest_fallback_id" integer,
  	"requests_intro" varchar,
  	"requests_first_request" varchar,
  	"requests_second_request" varchar,
  	"aims_heading" varchar DEFAULT 'To grow holy, together',
  	"aims_main_end" varchar,
  	"aims_secondary_intro" varchar,
  	"groups_heading" varchar DEFAULT 'For young women',
  	"groups_intro" varchar,
  	"origins_heading" varchar DEFAULT 'From Argentina to the world',
  	"origins_text" varchar,
  	"gallery_heading" varchar DEFAULT 'In pictures',
  	"gallery_intro" varchar,
  	"join_heading" varchar DEFAULT 'Come along',
  	"join_text" varchar DEFAULT 'If you, or your daughter, would like to know more, send the chapel a message.',
  	"join_button_label" varchar DEFAULT 'Ask about joining',
  	"join_contact_phone" varchar,
  	"join_image_id" integer,
  	"join_safeguarding" varchar,
  	"meta_title" varchar,
  	"meta_description" varchar,
  	"meta_image_id" integer,
  	"_status" "enum_saint_andrew_society_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );

  CREATE TABLE "_saint_andrew_society_v_version_aims_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"examples" varchar,
  	"_uuid" varchar
  );

  CREATE TABLE "_saint_andrew_society_v_version_aims_photos" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"image_id" integer,
  	"caption" varchar,
  	"_uuid" varchar
  );

  CREATE TABLE "_saint_andrew_society_v_version_groups_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"ages" varchar,
  	"text" varchar,
  	"_uuid" varchar
  );

  CREATE TABLE "_saint_andrew_society_v_version_origins_mottoes" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"text" varchar,
  	"translation" varchar,
  	"_uuid" varchar
  );

  CREATE TABLE "_saint_andrew_society_v_version_gallery_photos" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"image_id" integer,
  	"caption" varchar,
  	"consent_confirmed" boolean DEFAULT false,
  	"_uuid" varchar
  );

  CREATE TABLE "_saint_andrew_society_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_meeting_starts_at" timestamp(3) with time zone,
  	"version_meeting_place" varchar DEFAULT '2A St Stephens Road, Pinelands',
  	"version_meeting_note" varchar DEFAULT 'If you are interested, ask about this month’s meeting, or just come along.',
  	"version_meeting_to_be_confirmed_text" varchar DEFAULT 'Dates shared on WhatsApp',
  	"version_hero_motto" varchar DEFAULT 'Ave Cor Mariae',
  	"version_hero_heading" varchar DEFAULT 'The Saint Andrew Society',
  	"version_hero_intro" varchar DEFAULT 'A worldwide Marian association of young women, meeting each month at our chapel in Pinelands.',
  	"version_hero_image_id" integer,
  	"version_requests_crest_id" integer,
  	"version_requests_crest_fallback_id" integer,
  	"version_requests_intro" varchar,
  	"version_requests_first_request" varchar,
  	"version_requests_second_request" varchar,
  	"version_aims_heading" varchar DEFAULT 'To grow holy, together',
  	"version_aims_main_end" varchar,
  	"version_aims_secondary_intro" varchar,
  	"version_groups_heading" varchar DEFAULT 'For young women',
  	"version_groups_intro" varchar,
  	"version_origins_heading" varchar DEFAULT 'From Argentina to the world',
  	"version_origins_text" varchar,
  	"version_gallery_heading" varchar DEFAULT 'In pictures',
  	"version_gallery_intro" varchar,
  	"version_join_heading" varchar DEFAULT 'Come along',
  	"version_join_text" varchar DEFAULT 'If you, or your daughter, would like to know more, send the chapel a message.',
  	"version_join_button_label" varchar DEFAULT 'Ask about joining',
  	"version_join_contact_phone" varchar,
  	"version_join_image_id" integer,
  	"version_join_safeguarding" varchar,
  	"version_meta_title" varchar,
  	"version_meta_description" varchar,
  	"version_meta_image_id" integer,
  	"version__status" "enum__saint_andrew_society_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );`)

  await db.execute(sql`
  ALTER TABLE "home_page" ADD COLUMN "saint_andrew_society_show" boolean DEFAULT false;
  ALTER TABLE "home_page" ADD COLUMN "saint_andrew_society_heading" varchar DEFAULT 'The Saint Andrew Society';
  ALTER TABLE "home_page" ADD COLUMN "saint_andrew_society_text" varchar DEFAULT 'A worldwide Marian association of young women who wish to respond to Our Lord’s two requests, made by Our Lady in Fatima. They meet each month at our chapel.';
  ALTER TABLE "home_page" ADD COLUMN "saint_andrew_society_image_id" integer;
  ALTER TABLE "home_page" ADD COLUMN "saint_andrew_society_button_label" varchar DEFAULT 'Meet the Society';
  ALTER TABLE "_home_page_v" ADD COLUMN "version_saint_andrew_society_show" boolean DEFAULT false;
  ALTER TABLE "_home_page_v" ADD COLUMN "version_saint_andrew_society_heading" varchar DEFAULT 'The Saint Andrew Society';
  ALTER TABLE "_home_page_v" ADD COLUMN "version_saint_andrew_society_text" varchar DEFAULT 'A worldwide Marian association of young women who wish to respond to Our Lord’s two requests, made by Our Lady in Fatima. They meet each month at our chapel.';
  ALTER TABLE "_home_page_v" ADD COLUMN "version_saint_andrew_society_image_id" integer;
  ALTER TABLE "_home_page_v" ADD COLUMN "version_saint_andrew_society_button_label" varchar DEFAULT 'Meet the Society';
  ALTER TABLE "roles" ADD COLUMN "permissions_saint_andrew_society_read" boolean DEFAULT false;
  ALTER TABLE "roles" ADD COLUMN "permissions_saint_andrew_society_update" boolean DEFAULT false;
  ALTER TABLE "roles" ADD COLUMN "permissions_saint_andrew_society_publish" boolean DEFAULT false;`)

  await db.execute(sql`
  ALTER TABLE "home_page" ADD CONSTRAINT "home_page_saint_andrew_society_image_id_media_id_fk" FOREIGN KEY ("saint_andrew_society_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_home_page_v" ADD CONSTRAINT "_home_page_v_version_saint_andrew_society_image_id_media_id_fk" FOREIGN KEY ("version_saint_andrew_society_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "saint_andrew_society_aims_items" ADD CONSTRAINT "saint_andrew_society_aims_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."saint_andrew_society"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "saint_andrew_society_aims_photos" ADD CONSTRAINT "saint_andrew_society_aims_photos_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "saint_andrew_society_aims_photos" ADD CONSTRAINT "saint_andrew_society_aims_photos_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."saint_andrew_society"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "saint_andrew_society_groups_items" ADD CONSTRAINT "saint_andrew_society_groups_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."saint_andrew_society"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "saint_andrew_society_origins_mottoes" ADD CONSTRAINT "saint_andrew_society_origins_mottoes_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."saint_andrew_society"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "saint_andrew_society_gallery_photos" ADD CONSTRAINT "saint_andrew_society_gallery_photos_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "saint_andrew_society_gallery_photos" ADD CONSTRAINT "saint_andrew_society_gallery_photos_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."saint_andrew_society"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "saint_andrew_society" ADD CONSTRAINT "saint_andrew_society_hero_image_id_media_id_fk" FOREIGN KEY ("hero_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "saint_andrew_society" ADD CONSTRAINT "saint_andrew_society_requests_crest_id_media_id_fk" FOREIGN KEY ("requests_crest_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "saint_andrew_society" ADD CONSTRAINT "saint_andrew_society_requests_crest_fallback_id_media_id_fk" FOREIGN KEY ("requests_crest_fallback_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "saint_andrew_society" ADD CONSTRAINT "saint_andrew_society_join_image_id_media_id_fk" FOREIGN KEY ("join_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "saint_andrew_society" ADD CONSTRAINT "saint_andrew_society_meta_image_id_media_id_fk" FOREIGN KEY ("meta_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_saint_andrew_society_v_version_aims_items" ADD CONSTRAINT "_saint_andrew_society_v_version_aims_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_saint_andrew_society_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_saint_andrew_society_v_version_aims_photos" ADD CONSTRAINT "_saint_andrew_society_v_version_aims_photos_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_saint_andrew_society_v_version_aims_photos" ADD CONSTRAINT "_saint_andrew_society_v_version_aims_photos_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_saint_andrew_society_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_saint_andrew_society_v_version_groups_items" ADD CONSTRAINT "_saint_andrew_society_v_version_groups_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_saint_andrew_society_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_saint_andrew_society_v_version_origins_mottoes" ADD CONSTRAINT "_saint_andrew_society_v_version_origins_mottoes_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_saint_andrew_society_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_saint_andrew_society_v_version_gallery_photos" ADD CONSTRAINT "_saint_andrew_society_v_version_gallery_photos_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_saint_andrew_society_v_version_gallery_photos" ADD CONSTRAINT "_saint_andrew_society_v_version_gallery_photos_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_saint_andrew_society_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_saint_andrew_society_v" ADD CONSTRAINT "_saint_andrew_society_v_version_hero_image_id_media_id_fk" FOREIGN KEY ("version_hero_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_saint_andrew_society_v" ADD CONSTRAINT "_saint_andrew_society_v_version_requests_crest_id_media_id_fk" FOREIGN KEY ("version_requests_crest_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_saint_andrew_society_v" ADD CONSTRAINT "_saint_andrew_society_v_version_requests_crest_fallback_id_media_id_fk" FOREIGN KEY ("version_requests_crest_fallback_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_saint_andrew_society_v" ADD CONSTRAINT "_saint_andrew_society_v_version_join_image_id_media_id_fk" FOREIGN KEY ("version_join_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_saint_andrew_society_v" ADD CONSTRAINT "_saint_andrew_society_v_version_meta_image_id_media_id_fk" FOREIGN KEY ("version_meta_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;`)

  await db.execute(sql`
  CREATE INDEX "home_page_saint_andrew_society_saint_andrew_society_imag_idx" ON "home_page" USING btree ("saint_andrew_society_image_id");
  CREATE INDEX "_home_page_v_version_saint_andrew_society_version_saint__idx" ON "_home_page_v" USING btree ("version_saint_andrew_society_image_id");
  CREATE INDEX "saint_andrew_society_aims_items_order_idx" ON "saint_andrew_society_aims_items" USING btree ("_order");
  CREATE INDEX "saint_andrew_society_aims_items_parent_id_idx" ON "saint_andrew_society_aims_items" USING btree ("_parent_id");
  CREATE INDEX "saint_andrew_society_aims_photos_order_idx" ON "saint_andrew_society_aims_photos" USING btree ("_order");
  CREATE INDEX "saint_andrew_society_aims_photos_parent_id_idx" ON "saint_andrew_society_aims_photos" USING btree ("_parent_id");
  CREATE INDEX "saint_andrew_society_aims_photos_image_idx" ON "saint_andrew_society_aims_photos" USING btree ("image_id");
  CREATE INDEX "saint_andrew_society_groups_items_order_idx" ON "saint_andrew_society_groups_items" USING btree ("_order");
  CREATE INDEX "saint_andrew_society_groups_items_parent_id_idx" ON "saint_andrew_society_groups_items" USING btree ("_parent_id");
  CREATE INDEX "saint_andrew_society_origins_mottoes_order_idx" ON "saint_andrew_society_origins_mottoes" USING btree ("_order");
  CREATE INDEX "saint_andrew_society_origins_mottoes_parent_id_idx" ON "saint_andrew_society_origins_mottoes" USING btree ("_parent_id");
  CREATE INDEX "saint_andrew_society_gallery_photos_order_idx" ON "saint_andrew_society_gallery_photos" USING btree ("_order");
  CREATE INDEX "saint_andrew_society_gallery_photos_parent_id_idx" ON "saint_andrew_society_gallery_photos" USING btree ("_parent_id");
  CREATE INDEX "saint_andrew_society_gallery_photos_image_idx" ON "saint_andrew_society_gallery_photos" USING btree ("image_id");
  CREATE INDEX "saint_andrew_society_hero_hero_image_idx" ON "saint_andrew_society" USING btree ("hero_image_id");
  CREATE INDEX "saint_andrew_society_requests_requests_crest_idx" ON "saint_andrew_society" USING btree ("requests_crest_id");
  CREATE INDEX "saint_andrew_society_requests_requests_crest_fallback_idx" ON "saint_andrew_society" USING btree ("requests_crest_fallback_id");
  CREATE INDEX "saint_andrew_society_join_join_image_idx" ON "saint_andrew_society" USING btree ("join_image_id");
  CREATE INDEX "saint_andrew_society_meta_meta_image_idx" ON "saint_andrew_society" USING btree ("meta_image_id");
  CREATE INDEX "saint_andrew_society__status_idx" ON "saint_andrew_society" USING btree ("_status");
  CREATE INDEX "_saint_andrew_society_v_version_aims_items_order_idx" ON "_saint_andrew_society_v_version_aims_items" USING btree ("_order");
  CREATE INDEX "_saint_andrew_society_v_version_aims_items_parent_id_idx" ON "_saint_andrew_society_v_version_aims_items" USING btree ("_parent_id");
  CREATE INDEX "_saint_andrew_society_v_version_aims_photos_order_idx" ON "_saint_andrew_society_v_version_aims_photos" USING btree ("_order");
  CREATE INDEX "_saint_andrew_society_v_version_aims_photos_parent_id_idx" ON "_saint_andrew_society_v_version_aims_photos" USING btree ("_parent_id");
  CREATE INDEX "_saint_andrew_society_v_version_aims_photos_image_idx" ON "_saint_andrew_society_v_version_aims_photos" USING btree ("image_id");
  CREATE INDEX "_saint_andrew_society_v_version_groups_items_order_idx" ON "_saint_andrew_society_v_version_groups_items" USING btree ("_order");
  CREATE INDEX "_saint_andrew_society_v_version_groups_items_parent_id_idx" ON "_saint_andrew_society_v_version_groups_items" USING btree ("_parent_id");
  CREATE INDEX "_saint_andrew_society_v_version_origins_mottoes_order_idx" ON "_saint_andrew_society_v_version_origins_mottoes" USING btree ("_order");
  CREATE INDEX "_saint_andrew_society_v_version_origins_mottoes_parent_id_idx" ON "_saint_andrew_society_v_version_origins_mottoes" USING btree ("_parent_id");
  CREATE INDEX "_saint_andrew_society_v_version_gallery_photos_order_idx" ON "_saint_andrew_society_v_version_gallery_photos" USING btree ("_order");
  CREATE INDEX "_saint_andrew_society_v_version_gallery_photos_parent_id_idx" ON "_saint_andrew_society_v_version_gallery_photos" USING btree ("_parent_id");
  CREATE INDEX "_saint_andrew_society_v_version_gallery_photos_image_idx" ON "_saint_andrew_society_v_version_gallery_photos" USING btree ("image_id");
  CREATE INDEX "_saint_andrew_society_v_version_hero_version_hero_image_idx" ON "_saint_andrew_society_v" USING btree ("version_hero_image_id");
  CREATE INDEX "_saint_andrew_society_v_version_requests_version_request_idx" ON "_saint_andrew_society_v" USING btree ("version_requests_crest_id");
  CREATE INDEX "_saint_andrew_society_v_version_requests_version_reque_1_idx" ON "_saint_andrew_society_v" USING btree ("version_requests_crest_fallback_id");
  CREATE INDEX "_saint_andrew_society_v_version_join_version_join_image_idx" ON "_saint_andrew_society_v" USING btree ("version_join_image_id");
  CREATE INDEX "_saint_andrew_society_v_version_meta_version_meta_image_idx" ON "_saint_andrew_society_v" USING btree ("version_meta_image_id");
  CREATE INDEX "_saint_andrew_society_v_version_version__status_idx" ON "_saint_andrew_society_v" USING btree ("version__status");
  CREATE INDEX "_saint_andrew_society_v_created_at_idx" ON "_saint_andrew_society_v" USING btree ("created_at");
  CREATE INDEX "_saint_andrew_society_v_updated_at_idx" ON "_saint_andrew_society_v" USING btree ("updated_at");
  CREATE INDEX "_saint_andrew_society_v_latest_idx" ON "_saint_andrew_society_v" USING btree ("latest");
  CREATE INDEX "_saint_andrew_society_v_autosave_idx" ON "_saint_andrew_society_v" USING btree ("autosave");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP TABLE "saint_andrew_society_aims_items" CASCADE;
  DROP TABLE "saint_andrew_society_aims_photos" CASCADE;
  DROP TABLE "saint_andrew_society_groups_items" CASCADE;
  DROP TABLE "saint_andrew_society_origins_mottoes" CASCADE;
  DROP TABLE "saint_andrew_society_gallery_photos" CASCADE;
  DROP TABLE "saint_andrew_society" CASCADE;
  DROP TABLE "_saint_andrew_society_v_version_aims_items" CASCADE;
  DROP TABLE "_saint_andrew_society_v_version_aims_photos" CASCADE;
  DROP TABLE "_saint_andrew_society_v_version_groups_items" CASCADE;
  DROP TABLE "_saint_andrew_society_v_version_origins_mottoes" CASCADE;
  DROP TABLE "_saint_andrew_society_v_version_gallery_photos" CASCADE;
  DROP TABLE "_saint_andrew_society_v" CASCADE;
  ALTER TABLE "home_page" DROP COLUMN "saint_andrew_society_show";
  ALTER TABLE "home_page" DROP COLUMN "saint_andrew_society_heading";
  ALTER TABLE "home_page" DROP COLUMN "saint_andrew_society_text";
  ALTER TABLE "home_page" DROP COLUMN "saint_andrew_society_image_id";
  ALTER TABLE "home_page" DROP COLUMN "saint_andrew_society_button_label";
  ALTER TABLE "_home_page_v" DROP COLUMN "version_saint_andrew_society_show";
  ALTER TABLE "_home_page_v" DROP COLUMN "version_saint_andrew_society_heading";
  ALTER TABLE "_home_page_v" DROP COLUMN "version_saint_andrew_society_text";
  ALTER TABLE "_home_page_v" DROP COLUMN "version_saint_andrew_society_image_id";
  ALTER TABLE "_home_page_v" DROP COLUMN "version_saint_andrew_society_button_label";
  ALTER TABLE "roles" DROP COLUMN "permissions_saint_andrew_society_read";
  ALTER TABLE "roles" DROP COLUMN "permissions_saint_andrew_society_update";
  ALTER TABLE "roles" DROP COLUMN "permissions_saint_andrew_society_publish";
  DROP TYPE "public"."enum_saint_andrew_society_status";
  DROP TYPE "public"."enum__saint_andrew_society_v_version_status";`)
}
