import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_donations_status" AS ENUM('pending', 'paid', 'active', 'cancelled', 'review');
  CREATE TYPE "public"."enum_donations_frequency" AS ENUM('once', 'monthly');
  CREATE TYPE "public"."enum_donations_mode" AS ENUM('live', 'sandbox');
  CREATE TABLE "donations_payments" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"date" timestamp(3) with time zone,
  	"gross" numeric,
  	"fee" numeric,
  	"net" numeric,
  	"pf_payment_id" varchar
  );
  
  CREATE TABLE "donations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"status" "enum_donations_status" DEFAULT 'pending' NOT NULL,
  	"frequency" "enum_donations_frequency" NOT NULL,
  	"amount" numeric NOT NULL,
  	"total_received" numeric DEFAULT 0,
  	"name" varchar,
  	"email" varchar NOT NULL,
  	"notes" varchar,
  	"reference" varchar NOT NULL,
  	"token" varchar,
  	"mode" "enum_donations_mode",
  	"ip_hash" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "home_page_give_amounts" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" numeric
  );
  
  CREATE TABLE "_home_page_v_version_give_amounts" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"value" numeric,
  	"_uuid" varchar
  );
  
  ALTER TABLE "site_settings" ALTER COLUMN "phone" SET DEFAULT '+27 (011) 7631050';
  ALTER TABLE "site_settings" ALTER COLUMN "email" SET DEFAULT 'capetown@sspx.org.za';
  ALTER TABLE "site_settings" ALTER COLUMN "forms_recipient" SET DEFAULT 'capetown@sspx.org.za';
  ALTER TABLE "roles" ADD COLUMN "permissions_donations_read" boolean DEFAULT false;
  ALTER TABLE "roles" ADD COLUMN "permissions_donations_update" boolean DEFAULT false;
  ALTER TABLE "roles" ADD COLUMN "permissions_donations_delete" boolean DEFAULT false;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "donations_id" integer;
  ALTER TABLE "home_page" ADD COLUMN "give_default_amount" numeric DEFAULT 250;
  ALTER TABLE "home_page" ADD COLUMN "give_allow_monthly" boolean DEFAULT true;
  ALTER TABLE "home_page" ADD COLUMN "give_monthly_first" boolean DEFAULT false;
  ALTER TABLE "home_page" ADD COLUMN "give_dialog_intro" varchar DEFAULT 'Choose an amount. Payment is made securely through PayFast.';
  ALTER TABLE "home_page" ADD COLUMN "give_thank_you" varchar DEFAULT 'Thank you for your generosity. May God reward you. PayFast will email you a receipt.';
  ALTER TABLE "_home_page_v" ADD COLUMN "version_give_default_amount" numeric DEFAULT 250;
  ALTER TABLE "_home_page_v" ADD COLUMN "version_give_allow_monthly" boolean DEFAULT true;
  ALTER TABLE "_home_page_v" ADD COLUMN "version_give_monthly_first" boolean DEFAULT false;
  ALTER TABLE "_home_page_v" ADD COLUMN "version_give_dialog_intro" varchar DEFAULT 'Choose an amount. Payment is made securely through PayFast.';
  ALTER TABLE "_home_page_v" ADD COLUMN "version_give_thank_you" varchar DEFAULT 'Thank you for your generosity. May God reward you. PayFast will email you a receipt.';
  ALTER TABLE "donations_payments" ADD CONSTRAINT "donations_payments_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."donations"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_page_give_amounts" ADD CONSTRAINT "home_page_give_amounts_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_home_page_v_version_give_amounts" ADD CONSTRAINT "_home_page_v_version_give_amounts_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_home_page_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "donations_payments_order_idx" ON "donations_payments" USING btree ("_order");
  CREATE INDEX "donations_payments_parent_id_idx" ON "donations_payments" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "donations_reference_idx" ON "donations" USING btree ("reference");
  CREATE INDEX "donations_token_idx" ON "donations" USING btree ("token");
  CREATE INDEX "donations_ip_hash_idx" ON "donations" USING btree ("ip_hash");
  CREATE INDEX "donations_updated_at_idx" ON "donations" USING btree ("updated_at");
  CREATE INDEX "donations_created_at_idx" ON "donations" USING btree ("created_at");
  CREATE INDEX "home_page_give_amounts_order_idx" ON "home_page_give_amounts" USING btree ("_order");
  CREATE INDEX "home_page_give_amounts_parent_id_idx" ON "home_page_give_amounts" USING btree ("_parent_id");
  CREATE INDEX "_home_page_v_version_give_amounts_order_idx" ON "_home_page_v_version_give_amounts" USING btree ("_order");
  CREATE INDEX "_home_page_v_version_give_amounts_parent_id_idx" ON "_home_page_v_version_give_amounts" USING btree ("_parent_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_donations_fk" FOREIGN KEY ("donations_id") REFERENCES "public"."donations"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_donations_id_idx" ON "payload_locked_documents_rels" USING btree ("donations_id");`)

  // Suggested amounts for the giving window on the existing home page (array defaults only
  // apply to new documents), on the published page and on its latest version in the admin.
  await db.execute(sql`
  INSERT INTO "home_page_give_amounts" ("_order", "_parent_id", "id", "value")
  SELECT a.ord, hp.id, substr(md5(random()::text || hp.id || a.ord), 1, 24), a.value
  FROM "home_page" hp, (VALUES (1, 100), (2, 250), (3, 500), (4, 1000)) AS a(ord, value)
  WHERE NOT EXISTS (SELECT 1 FROM "home_page_give_amounts" x WHERE x."_parent_id" = hp.id);

  INSERT INTO "_home_page_v_version_give_amounts" ("_order", "_parent_id", "value", "_uuid")
  SELECT a.ord, v.id, a.value, substr(md5(random()::text || v.id || a.ord), 1, 24)
  FROM "_home_page_v" v, (VALUES (1, 100), (2, 250), (3, 500), (4, 1000)) AS a(ord, value)
  WHERE v.latest = true
    AND NOT EXISTS (SELECT 1 FROM "_home_page_v_version_give_amounts" x WHERE x."_parent_id" = v.id);

  UPDATE "roles" SET "permissions_donations_read" = true, "permissions_donations_update" = true
  WHERE "name" = 'Administrator';`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "donations_payments" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "donations" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "home_page_give_amounts" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_home_page_v_version_give_amounts" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "donations_payments" CASCADE;
  DROP TABLE "donations" CASCADE;
  DROP TABLE "home_page_give_amounts" CASCADE;
  DROP TABLE "_home_page_v_version_give_amounts" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_donations_fk";
  
  DROP INDEX "payload_locked_documents_rels_donations_id_idx";
  ALTER TABLE "site_settings" ALTER COLUMN "phone" SET DEFAULT '+27 11 763 1050';
  ALTER TABLE "site_settings" ALTER COLUMN "email" SET DEFAULT 'sspxcapetown@gmail.com';
  ALTER TABLE "site_settings" ALTER COLUMN "forms_recipient" SET DEFAULT 'o.keiser@fsspx.email';
  ALTER TABLE "roles" DROP COLUMN "permissions_donations_read";
  ALTER TABLE "roles" DROP COLUMN "permissions_donations_update";
  ALTER TABLE "roles" DROP COLUMN "permissions_donations_delete";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "donations_id";
  ALTER TABLE "home_page" DROP COLUMN "give_default_amount";
  ALTER TABLE "home_page" DROP COLUMN "give_allow_monthly";
  ALTER TABLE "home_page" DROP COLUMN "give_monthly_first";
  ALTER TABLE "home_page" DROP COLUMN "give_dialog_intro";
  ALTER TABLE "home_page" DROP COLUMN "give_thank_you";
  ALTER TABLE "_home_page_v" DROP COLUMN "version_give_default_amount";
  ALTER TABLE "_home_page_v" DROP COLUMN "version_give_allow_monthly";
  ALTER TABLE "_home_page_v" DROP COLUMN "version_give_monthly_first";
  ALTER TABLE "_home_page_v" DROP COLUMN "version_give_dialog_intro";
  ALTER TABLE "_home_page_v" DROP COLUMN "version_give_thank_you";
  DROP TYPE "public"."enum_donations_status";
  DROP TYPE "public"."enum_donations_frequency";
  DROP TYPE "public"."enum_donations_mode";`)
}
