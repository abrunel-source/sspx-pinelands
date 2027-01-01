import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

// Society enquiries go to Catherine on WhatsApp, not to the chapel: new column
// defaults, and the saved "Come along" text where it is still the old starting
// text. Text an editor has changed is left alone.

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "saint_andrew_society" ALTER COLUMN "join_text" SET DEFAULT 'If you, or your daughter, would like to know more, send Catherine a message on WhatsApp.';
  ALTER TABLE "_saint_andrew_society_v" ALTER COLUMN "version_join_text" SET DEFAULT 'If you, or your daughter, would like to know more, send Catherine a message on WhatsApp.';
  ALTER TABLE "saint_andrew_society" ALTER COLUMN "join_contact_phone" SET DEFAULT '064 880 2882';
  ALTER TABLE "_saint_andrew_society_v" ALTER COLUMN "version_join_contact_phone" SET DEFAULT '064 880 2882';`)

  await db.execute(sql`
  UPDATE "saint_andrew_society" SET "join_text" = 'If you, or your daughter, would like to know more, send Catherine a message on WhatsApp.'
  WHERE "join_text" = 'If you, or your daughter, would like to know more, send the chapel a message.';`)
  await db.execute(sql`
  UPDATE "_saint_andrew_society_v" SET "version_join_text" = 'If you, or your daughter, would like to know more, send Catherine a message on WhatsApp.'
  WHERE "latest" = true AND "version_join_text" = 'If you, or your daughter, would like to know more, send the chapel a message.';`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Saved text stays: editors can change it in the admin.
  await db.execute(sql`
  ALTER TABLE "saint_andrew_society" ALTER COLUMN "join_text" SET DEFAULT 'If you, or your daughter, would like to know more, send the chapel a message.';
  ALTER TABLE "_saint_andrew_society_v" ALTER COLUMN "version_join_text" SET DEFAULT 'If you, or your daughter, would like to know more, send the chapel a message.';
  ALTER TABLE "saint_andrew_society" ALTER COLUMN "join_contact_phone" DROP DEFAULT;
  ALTER TABLE "_saint_andrew_society_v" ALTER COLUMN "version_join_contact_phone" DROP DEFAULT;`)
}
