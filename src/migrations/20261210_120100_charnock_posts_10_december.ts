import fs from 'fs/promises'
import path from 'path'

import { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

import { CHARNOCK_AUTHOR, CHARNOCK_CATEGORY, type CharnockPost } from '../lib/charnock'
import { createCharnockPosts } from '../lib/charnock-create'

// Content only, no schema change: Fr Gregory Charnock's daily notes for
// 10 December 2026 (St. Melchiades) as two published posts in "The Liturgical
// Year". A post whose slug already exists is skipped, so nothing an editor has
// changed is touched. A migration runs exactly once per database.

const read = (file: string) => fs.readFile(path.resolve(process.cwd(), 'src/seed/content', file), 'utf8')

const common = { publishedAt: '2026-12-10T10:00:00.000Z', author: CHARNOCK_AUTHOR, category: CHARNOCK_CATEGORY } as const

export async function up({ payload, req }: MigrateUpArgs): Promise<void> {
  const posts: CharnockPost[] = [
    {
      ...common,
      title: "St. Melchiades, Pope and Martyr: from Dom Guéranger's The Liturgical Year",
      slug: 'st-melchiades-pope-and-martyr-from-dom-gueranger-s-the-liturgical-year',
      excerpt: 'The Church makes a commemoration, on this same day within the octave, of the holy Pope Melchiades.',
      html: await read('charnock-2026-12-10-gueranger.html'),
    },
    {
      ...common,
      title: 'Chris Jackson writes: He Lived to See the Triumph of the Cross',
      slug: 'chris-jackson-writes-he-lived-to-see-the-triumph-of-the-cross',
      excerpt:
        'After enduring the Roman persecutions, an African pope witnessed Constantine’s victory and confronted a schism that threatened to tear the newly liberated Church apart.',
      html: await read('charnock-2026-12-10-jackson.html'),
    },
  ]
  await createCharnockPosts(payload, posts, req)
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Content stays: editors can change it in the admin.
}
