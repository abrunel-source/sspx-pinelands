import { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

import { seedSocietyFromSnapshot } from '../seed/society-golive'

// Go-live: makes sure the content approved on the preview site is in place.
// Fills only what is missing (see ../seed/society-golive.ts).

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  const changes = await seedSocietyFromSnapshot({ db, payload, req })
  for (const change of changes) payload.logger.info(`[society go-live] ${change}`)
  if (!changes.length) payload.logger.info('[society go-live] nothing missing, nothing written')
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Content stays: editors can change it, or hide the section, in the admin.
}
