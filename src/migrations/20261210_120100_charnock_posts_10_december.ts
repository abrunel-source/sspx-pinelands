import { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

// Deliberately empty. This migration once created two posts from Fr Charnock's
// daily notes; he asked for his material not to be on the site, so it is a no-op
// now. The file and its index entry stay so the migration history stays valid, and
// it can never recreate the posts. The removal itself is 20261210_220500_remove_charnock_material.
export async function up(_args: MigrateUpArgs): Promise<void> {}

export async function down(_args: MigrateDownArgs): Promise<void> {}
