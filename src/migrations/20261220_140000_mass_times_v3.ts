import fs from 'fs/promises'
import path from 'path'

import { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'
import { convertHTMLToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { JSDOM } from 'jsdom'

// Content only, no schema change: version 3 of the Mass schedule adds two rows
// to the existing 16–30 December post: Wednesday 23 December "afternoon
// Decorating the Chapel" and Thursday 24 December "08:00 Low Mass". The post
// keeps its slug. The decorations event and the notice bar already cover the
// new rows and are not touched. A post that already has the new rows (or that an
// editor has replaced) is left alone. A migration runs exactly once per database.

const SLUG = 'chapel-notices-16-30-december-2026'

export async function up({ payload, req }: MigrateUpArgs): Promise<void> {
  const { docs } = await payload.find({
    collection: 'posts',
    where: { slug: { equals: SLUG } },
    limit: 1,
    depth: 0,
    req,
  })
  const post = docs[0]
  if (!post) return
  if (JSON.stringify(post.content ?? '').includes('Decorating the Chapel')) return

  const html = await fs.readFile(path.resolve(process.cwd(), 'src/seed/content/chapel-notices-2026-12-16.html'), 'utf8')
  const editorConfig = await editorConfigFactory.default({ config: payload.config })
  const content = convertHTMLToLexical({ editorConfig, html, JSDOM })

  await payload.update({
    collection: 'posts',
    id: post.id,
    data: { content, _status: 'published' },
    context: { disableRevalidate: true },
    req,
  })
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Content stays: editors can change it in the admin.
}
