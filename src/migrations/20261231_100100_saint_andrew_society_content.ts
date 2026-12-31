import path from 'path'

import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

import { ALTAR_PHOTO } from '../lib/society'
import { CREST_MEDIA, societyContent } from '../seed/saint-andrew-society'

// Content for an existing database: uploads the crest, fills the Saint Andrew
// Society global, switches its home page section on and lets the starter roles
// edit it. Additive and safe to run again: nothing already saved is changed.
// An empty database is left to the seed (src/seed/index.ts).

const context = () => ({ disableRevalidate: true })
const ALTAR = { file: ALTAR_PHOTO, alt: 'The high altar of the chapel of Our Lady of the Blessed Sacrament' }

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  const home = await payload.findGlobal({ slug: 'home-page', depth: 0, req })
  if (!home.updatedAt) return

  const media: Record<string, number> = {}
  for (const item of [ALTAR, ...CREST_MEDIA]) {
    const [existing] = (
      await payload.find({ collection: 'media', where: { filename: { equals: item.file } }, limit: 1, depth: 0, req })
    ).docs
    const doc =
      existing ??
      (await payload.create({
        collection: 'media',
        data: { alt: item.alt },
        filePath: path.resolve(process.cwd(), 'src/seed/media', item.file),
        context: context(),
        req,
      }))
    media[item.file] = doc.id as number
  }

  const society = await payload.findGlobal({ slug: 'saint-andrew-society', depth: 0, req })
  if (!society.updatedAt) {
    await payload.updateGlobal({
      slug: 'saint-andrew-society',
      data: { ...societyContent(media), _status: 'published' },
      context: context(),
      req,
    })
  }

  // Only the two new columns, on the published page and on its latest version.
  // Saving the whole home page here would also publish an editor's open draft.
  await db.execute(sql`
  UPDATE "home_page" SET "saint_andrew_society_show" = true, "saint_andrew_society_image_id" = ${media[ALTAR_PHOTO]}
  WHERE "saint_andrew_society_image_id" IS NULL;`)
  await db.execute(sql`
  UPDATE "_home_page_v" SET "version_saint_andrew_society_show" = true, "version_saint_andrew_society_image_id" = ${media[ALTAR_PHOTO]}
  WHERE "latest" = true AND "version_saint_andrew_society_image_id" IS NULL;`)

  const grant = { read: true, update: true, publish: true }
  for (const name of ['Administrator', 'Editor']) {
    const [role] = (await payload.find({ collection: 'roles', where: { name: { equals: name } }, limit: 1, depth: 0, req }))
      .docs
    if (!role || role.permissions?.saintAndrewSociety?.read) continue
    await payload.update({
      collection: 'roles',
      id: role.id,
      data: { permissions: { ...role.permissions, saintAndrewSociety: grant } },
      context: context(),
      req,
    })
  }
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Content stays: editors can change it, or hide the section, in the admin.
}
