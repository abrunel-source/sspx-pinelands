import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

// Approved wording: the Society's leader is not named, and Our Lady's requests
// were made "at Fatima". New column defaults, and the listed phrases replaced in
// the saved Society text, published and latest draft. The rest of an editor's
// text stays, "St Catherine of Alexandria" included. Safe to run again.

/** Applied in this order. No new wording contains an old phrase. */
export const REPLACEMENTS: readonly (readonly [string, string])[] = [
  ['Message Catherine MacDonald on WhatsApp', 'WhatsApp the SAS leader'],
  ['Message Catherine on WhatsApp', 'WhatsApp the SAS leader'],
  ['WhatsApp Catherine MacDonald', 'WhatsApp the SAS leader'],
  ['WhatsApp Catherine', 'WhatsApp the SAS leader'],
  ['send Catherine MacDonald a message', 'send the SAS leader a message'],
  ['send Catherine a message', 'send the SAS leader a message'],
  ['Catherine MacDonald', 'the SAS leader'],
  ['in Fatima', 'at Fatima'],
]

/** The Society section of the home page. */
export const HOME_COLUMNS = ['heading', 'text', 'button_label'].map((name) => `saint_andrew_society_${name}`)

/** The text of the Society's own page. */
export const SOCIETY_COLUMNS = [
  'hero_motto',
  'hero_heading',
  'hero_intro',
  'meeting_place',
  'meeting_note',
  'meeting_to_be_confirmed_text',
  'requests_intro',
  'requests_first_request',
  'requests_second_request',
  'aims_heading',
  'aims_main_end',
  'aims_secondary_intro',
  'groups_heading',
  'groups_intro',
  'origins_heading',
  'origins_text',
  'gallery_heading',
  'gallery_intro',
  'join_heading',
  'join_text',
  'join_button_label',
  'join_safeguarding',
  'meta_title',
  'meta_description',
]

const reworded = (column: string) => {
  let value = sql.raw(`"${column}"`)
  for (const [from, to] of REPLACEMENTS) value = sql`replace(${value}, ${from}, ${to})`
  return sql`${sql.raw(`"${column}"`)} = ${value}`
}

/** One UPDATE for a table; a versions table only has its latest version changed. */
const reword = (table: string, columns: string[]) => {
  const versions = table.startsWith('_')
  const set = sql.join(
    columns.map((column) => reworded(versions ? `version_${column}` : column)),
    sql`, `,
  )
  return sql`UPDATE ${sql.raw(`"${table}"`)} SET ${set}${versions ? sql` WHERE "latest" = true` : sql``};`
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "home_page" ALTER COLUMN "saint_andrew_society_text" SET DEFAULT 'A worldwide Marian association of young women who wish to respond to Our Lord’s two requests, made by Our Lady at Fatima. They meet each month at our chapel.';
  ALTER TABLE "_home_page_v" ALTER COLUMN "version_saint_andrew_society_text" SET DEFAULT 'A worldwide Marian association of young women who wish to respond to Our Lord’s two requests, made by Our Lady at Fatima. They meet each month at our chapel.';
  ALTER TABLE "saint_andrew_society" ALTER COLUMN "join_text" SET DEFAULT 'If you, or your daughter, would like to know more, send the SAS leader a message on WhatsApp.';
  ALTER TABLE "_saint_andrew_society_v" ALTER COLUMN "version_join_text" SET DEFAULT 'If you, or your daughter, would like to know more, send the SAS leader a message on WhatsApp.';`)

  await db.execute(reword('home_page', HOME_COLUMNS))
  await db.execute(reword('_home_page_v', HOME_COLUMNS))
  await db.execute(reword('saint_andrew_society', SOCIETY_COLUMNS))
  await db.execute(reword('_saint_andrew_society_v', SOCIETY_COLUMNS))
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Saved text stays: editors can change it in the admin.
  await db.execute(sql`
  ALTER TABLE "home_page" ALTER COLUMN "saint_andrew_society_text" SET DEFAULT 'A worldwide Marian association of young women who wish to respond to Our Lord’s two requests, made by Our Lady in Fatima. They meet each month at our chapel.';
  ALTER TABLE "_home_page_v" ALTER COLUMN "version_saint_andrew_society_text" SET DEFAULT 'A worldwide Marian association of young women who wish to respond to Our Lord’s two requests, made by Our Lady in Fatima. They meet each month at our chapel.';
  ALTER TABLE "saint_andrew_society" ALTER COLUMN "join_text" SET DEFAULT 'If you, or your daughter, would like to know more, send Catherine a message on WhatsApp.';
  ALTER TABLE "_saint_andrew_society_v" ALTER COLUMN "version_join_text" SET DEFAULT 'If you, or your daughter, would like to know more, send Catherine a message on WhatsApp.';`)
}
