import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Create-only and safe on production: adds one category value ("The Liturgical Year") to the
// posts category enum and to its versions enum. Nothing is dropped or renamed, and each
// statement tolerates being run twice.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_posts_category" ADD VALUE IF NOT EXISTS 'liturgical-year';
   ALTER TYPE "public"."enum__posts_v_version_category" ADD VALUE IF NOT EXISTS 'liturgical-year';`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Posts that already use the value move back to the default category before the type is rebuilt.
  await db.execute(sql`
   UPDATE "posts" SET "category" = 'announcement' WHERE "category" = 'liturgical-year';
   UPDATE "_posts_v" SET "version_category" = 'announcement' WHERE "version_category" = 'liturgical-year';
   ALTER TABLE "posts" ALTER COLUMN "category" SET DATA TYPE text;
   ALTER TABLE "posts" ALTER COLUMN "category" SET DEFAULT 'announcement'::text;
   DROP TYPE "public"."enum_posts_category";
   CREATE TYPE "public"."enum_posts_category" AS ENUM('announcement', 'reading', 'sermon', 'parish-life');
   ALTER TABLE "posts" ALTER COLUMN "category" SET DEFAULT 'announcement'::"public"."enum_posts_category";
   ALTER TABLE "posts" ALTER COLUMN "category" SET DATA TYPE "public"."enum_posts_category" USING "category"::"public"."enum_posts_category";
   ALTER TABLE "_posts_v" ALTER COLUMN "version_category" SET DATA TYPE text;
   ALTER TABLE "_posts_v" ALTER COLUMN "version_category" SET DEFAULT 'announcement'::text;
   DROP TYPE "public"."enum__posts_v_version_category";
   CREATE TYPE "public"."enum__posts_v_version_category" AS ENUM('announcement', 'reading', 'sermon', 'parish-life');
   ALTER TABLE "_posts_v" ALTER COLUMN "version_category" SET DEFAULT 'announcement'::"public"."enum__posts_v_version_category";
   ALTER TABLE "_posts_v" ALTER COLUMN "version_category" SET DATA TYPE "public"."enum__posts_v_version_category" USING "version_category"::"public"."enum__posts_v_version_category";`)
}
