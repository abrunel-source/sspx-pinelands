import { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

import { CHRISTMAS_WEEK_MASS_TIMES } from '../seed/december-2026'

// Content only, no schema change: the home page "Holy Mass this week" card, the
// "Mass schedule" section and the footer list all read the mass-schedule global,
// which still held the usual four rows. This replaces them with every Mass of
// version 3 of the chapel schedule, Sunday 20 to Sunday 27 December 2026. The
// notice bar is not touched. Rows are only replaced while they are still the
// usual four, so nothing an editor has changed is overwritten. The update is
// published, so the published version (the one the site shows) carries the rows.
// A migration runs exactly once per database.

const USUAL_ROWS = 'Sunday 9:00|Monday 8:00|Friday 18:45|Saturday 8:30'

export async function up({ payload, req }: MigrateUpArgs): Promise<void> {
  const schedule = await payload.findGlobal({ slug: 'mass-schedule', depth: 0, req })
  const current = (schedule.masses ?? []).map((m) => `${m.day} ${m.time}`).join('|')
  if (current !== USUAL_ROWS) return

  await payload.updateGlobal({
    slug: 'mass-schedule',
    data: { masses: CHRISTMAS_WEEK_MASS_TIMES, _status: 'published' },
    context: { disableRevalidate: true },
    req,
  })
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Content stays: editors can change it in the admin.
}
