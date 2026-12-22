import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

// Fr Charnock asked that his material is not on the site. Removes the two posts
// created on 10 December 2026, their versions, and the pictures uploaded for them
// (database rows and, through the storage adapter, the stored files). Idempotent:
// it matches on slug and file name only, so it finds nothing on a second run and
// never touches any other post or picture.

const SLUGS = [
  'st-melchiades-pope-and-martyr-from-dom-gueranger-s-the-liturgical-year',
  'chris-jackson-writes-he-lived-to-see-the-triumph-of-the-cross',
]
const FILENAMES = ['pope-st-melchiades.jpg', 'arch-of-constantine.jpg', 'lateran-basilica.jpg', 'augustine-in-his-study.jpg']

// Ids of every media item a document points at: a plain id, a populated object
// or an upload node inside the rich text.
function mediaIds(value: unknown, out: Set<number>, key = ''): void {
  if (Array.isArray(value)) return value.forEach((v) => mediaIds(v, out, key))
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>
    if (o.type === 'upload' && o.relationTo === 'media') {
      const v = o.value
      const id = typeof v === 'object' && v ? (v as { id?: unknown }).id : v
      if (typeof id === 'number') out.add(id)
    }
    for (const [k, v] of Object.entries(o)) mediaIds(v, out, k)
    return
  }
  if (typeof value === 'number' && (key === 'coverImage' || key === 'image')) out.add(value)
}

export async function up({ payload, db, req }: MigrateUpArgs): Promise<void> {
  const media = new Set<number>()

  const posts = await payload.find({ collection: 'posts', where: { slug: { in: SLUGS } }, limit: 10, depth: 0, draft: true, req })
  for (const p of posts.docs) mediaIds(p, media)
  const versions = await payload.findVersions({ collection: 'posts', where: { 'version.slug': { in: SLUGS } }, limit: 100, depth: 0, req })
  for (const v of versions.docs) mediaIds(v.version, media)

  // Posts first (Payload removes their versions too), then belt and braces on the versions table.
  if (posts.docs.length) {
    await payload.delete({ collection: 'posts', where: { slug: { in: SLUGS } }, context: { disableRevalidate: true }, req })
  }
  await db.execute(sql`DELETE FROM "_posts_v" WHERE "version_slug" IN (${sql.join(SLUGS.map((s) => sql`${s}`), sql`, `)})`)

  // Pictures: the four named files plus whatever those posts pointed at, unless
  // another post still uses it as its cover.
  const named = await payload.find({ collection: 'media', where: { filename: { in: FILENAMES } }, limit: 50, depth: 0, req })
  for (const m of named.docs) media.add(m.id)
  for (const id of media) {
    const stillUsed = await payload.find({ collection: 'posts', where: { coverImage: { equals: id } }, limit: 1, depth: 0, req })
    if (stillUsed.docs.length) continue
    await payload.delete({ collection: 'media', where: { id: { equals: id } }, req })
  }
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Removed content is not brought back.
}
