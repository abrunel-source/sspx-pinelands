// Go-live seed (src/seed/society-golive.ts), against a small stand-in for
// Payload and the database. Imported by unit.ts.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'

import { PgDialect } from '@payloadcms/db-postgres/drizzle/pg-core'

import snapshot from '../src/seed/society-snapshot.json' with { type: 'json' }
import { assert, check } from './harness'

const seed = await import('../src/seed/society-golive')
const sas = await import('../src/seed/saint-andrew-society')
const golive = await import('../src/migrations/20261231_100300_saint_andrew_society_golive')
const content = await import('../src/migrations/20261231_100100_saint_andrew_society_content')

const FILES = ['hero-altar.jpg', 'sas-crest.webp', 'sas-crest.png']

type State = {
  home: Record<string, unknown> & { updatedAt?: string; saintAndrewSociety?: Record<string, unknown> }
  society: Record<string, unknown> & { updatedAt?: string }
  versions: unknown[]
  media: string[]
}

const site = (state: Partial<State> = {}) => {
  const s: State = { home: { updatedAt: '2026-11-28' }, society: {}, versions: [], media: [], ...state }
  const writes: string[] = []
  const statements: { sql: string; params: unknown[] }[] = []
  const media = s.media.map((filename, i) => ({ id: i + 1, filename }))
  type Args = { collection: string; slug: string; data: Record<string, unknown>; filePath: string; where: { filename?: { equals: string } } }
  const payload = {
    logger: { info: () => {} },
    db: { findGlobal: async ({ slug }: Args) => structuredClone(slug === 'home-page' ? s.home : s.society) },
    find: async ({ collection, where }: Args) => ({
      docs: collection === 'media' ? media.filter((m) => m.filename === where.filename!.equals) : [],
    }),
    create: async ({ filePath }: Args) => {
      assert.ok(existsSync(filePath), `no file ${filePath}`)
      const doc = { id: media.length + 1, filename: filePath.split('/').at(-1)! }
      media.push(doc)
      writes.push(`media ${doc.filename}`)
      return doc
    },
    findGlobal: async ({ slug }: Args) => structuredClone(slug === 'home-page' ? s.home : s.society),
    findGlobalVersions: async () => ({ docs: s.versions }),
    updateGlobal: async ({ slug, data }: Args) => {
      assert.equal(slug, 'saint-andrew-society')
      s.society = { ...data, updatedAt: '2026-12-31' }
      s.versions = [data]
      writes.push(`global ${slug}`)
    },
    update: async () => assert.fail('the seed must not update existing records'),
  }
  const db = {
    execute: async (query: never) => {
      const built = new PgDialect().sqlToQuery(query)
      statements.push(built)
      if (built.sql.includes('UPDATE "home_page"')) s.home.saintAndrewSociety = { ...s.home.saintAndrewSociety, image: 1 }
    },
  }
  const args = { db, payload, req: {} } as never
  return { s, writes, statements, up: () => golive.up(args), dryRun: () => seed.seedSocietyFromSnapshot({ payload, req: {} } as never), content: () => content.up(args) }
}

/** Without the keys that have no value. */
const clean = (value: unknown) => JSON.parse(JSON.stringify(value))
const ids = { 'hero-altar.jpg': 1, 'sas-crest.webp': 2, 'sas-crest.png': 3 }

await check('go-live seed: the preview content equals the starting content in the code', () => {
  const { _status, ...society } = snapshot.society
  assert.equal(_status, 'published')
  assert.ok(society.join_text)
  assert.deepEqual(clean(seed.societyFromSnapshot(ids)), clean(sas.societyContent(ids)))
  assert.deepEqual(
    { show: snapshot.home.show, heading: snapshot.home.heading, text: snapshot.home.text, image: 1, buttonLabel: snapshot.home.button_label },
    sas.societyHomeTab(ids),
  )
  assert.deepEqual(snapshot.media.map((m) => m.filename), FILES)
  assert.deepEqual(snapshot.gallery, [])
})

// The input file is not in git, so this only runs where it was provided.
const input = new URL('../_inputs-1059/preview-society-snapshot.json', import.meta.url)
if (existsSync(input)) {
  await check('go-live seed: committed snapshot is the preview snapshot, unchanged', async () => {
    assert.deepEqual(snapshot, JSON.parse(await readFile(input, 'utf8')))
  })
}

await check('go-live seed: fills an existing site where everything is missing, once', async () => {
  const t = site()
  await t.up()
  assert.deepEqual(t.writes, ['media hero-altar.jpg', 'media sas-crest.webp', 'media sas-crest.png', 'global saint-andrew-society'])
  assert.equal(t.s.society._status, 'published')
  assert.equal(t.statements.length, 2)
  assert.match(t.statements[0].sql, /UPDATE "_home_page_v"[\s\S]*WHERE "latest" = true AND "version_saint_andrew_society_image_id" IS NULL/)
  assert.match(t.statements[1].sql, /UPDATE "home_page"[\s\S]*COALESCE\("saint_andrew_society_heading"[\s\S]*WHERE "saint_andrew_society_image_id" IS NULL/)
  assert.ok(t.statements[1].params.includes(snapshot.home.text))
  await t.up()
  assert.equal(t.writes.length, 4)
  assert.equal(t.statements.length, 2)
})

await check('go-live seed: writes nothing after the content migration has run', async () => {
  const t = site()
  await t.content()
  const [writes, statements] = [t.writes.length, t.statements.length]
  assert.ok(writes > 0)
  await t.up()
  assert.equal(t.writes.length, writes)
  assert.equal(t.statements.length, statements)
})

await check('go-live seed: never overwrites a published page, a draft or the home page section', async () => {
  const home = { updatedAt: '2026-12-31', saintAndrewSociety: { show: false, heading: 'Edited', image: 9 } }
  for (const state of [{ society: { updatedAt: '2026-12-31', _status: 'published' } }, { versions: [{ version: { _status: 'draft' } }] }]) {
    const t = site({ home: structuredClone(home), media: FILES, ...state })
    await t.up()
    assert.deepEqual(t.writes, [])
    assert.deepEqual(t.statements, [])
    assert.deepEqual(t.s.home, home)
  }
})

await check('go-live seed: dry run lists the changes and writes nothing', async () => {
  const t = site({ media: ['hero-altar.jpg'] })
  assert.deepEqual(await t.dryRun(), [
    'upload media sas-crest.webp',
    'upload media sas-crest.png',
    'write and publish the Saint Andrew Society page',
    'fill the empty Society section of the home page',
  ])
  assert.deepEqual(t.writes, [])
  assert.deepEqual(t.statements, [])
})

await check('go-live seed: an empty database is left to the seed', async () => {
  const t = site({ home: {} })
  await t.up()
  assert.deepEqual(t.writes, [])
  assert.deepEqual(t.statements, [])
})

await check('go-live seed: registered to run right after the three Society migrations, the wording last', async () => {
  const { migrations } = await import('../src/migrations')
  assert.deepEqual(migrations.map((m) => m.name).slice(-5), [
    '20261231_100000_saint_andrew_society',
    '20261231_100100_saint_andrew_society_content',
    '20261231_100200_saint_andrew_society_whatsapp',
    '20261231_100300_saint_andrew_society_golive',
    '20261231_100400_saint_andrew_society_wording',
  ])
})
