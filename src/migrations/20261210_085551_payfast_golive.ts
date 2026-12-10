import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Create-only and safe on production: adds a status value, one table, one column and one
// unique index; nothing is dropped or renamed. Every statement tolerates being run twice.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_donations_status" ADD VALUE IF NOT EXISTS 'failed';
  CREATE TABLE IF NOT EXISTS "donations_events" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"date" timestamp(3) with time zone,
  	"kind" varchar,
  	"pf_payment_id" varchar
  );

  ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "donations_recipient" varchar;
  DO $$ BEGIN
    ALTER TABLE "donations_events" ADD CONSTRAINT "donations_events_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."donations"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  CREATE INDEX IF NOT EXISTS "donations_events_order_idx" ON "donations_events" USING btree ("_order");
  CREATE INDEX IF NOT EXISTS "donations_events_parent_id_idx" ON "donations_events" USING btree ("_parent_id");
  -- A PayFast payment id can only ever be recorded once (backstop for the lock in the notification handler).
  CREATE UNIQUE INDEX IF NOT EXISTS "donations_payments_pf_payment_id_idx" ON "donations_payments" USING btree ("pf_payment_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX IF EXISTS "donations_payments_pf_payment_id_idx";
  DROP TABLE IF EXISTS "donations_events" CASCADE;
  ALTER TABLE "donations" ALTER COLUMN "status" SET DATA TYPE text;
  ALTER TABLE "donations" ALTER COLUMN "status" SET DEFAULT 'pending'::text;
  DROP TYPE "public"."enum_donations_status";
  CREATE TYPE "public"."enum_donations_status" AS ENUM('pending', 'paid', 'active', 'cancelled', 'review');
  ALTER TABLE "donations" ALTER COLUMN "status" SET DEFAULT 'pending'::"public"."enum_donations_status";
  ALTER TABLE "donations" ALTER COLUMN "status" SET DATA TYPE "public"."enum_donations_status" USING "status"::"public"."enum_donations_status";
  ALTER TABLE "site_settings" DROP COLUMN IF EXISTS "donations_recipient";`)
}
