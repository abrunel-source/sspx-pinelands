// What visitors may read: drafts, Site settings and the media library. Real
// Payload (access rules, REST and GraphQL handlers, sign-in) over an in-memory
// stand-in for the database. Imported by unit.ts.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { assert, check } from './harness'

process.env.PAYLOAD_SECRET ||= 'unit-test-only'

const { getPayload, handleEndpoints, jwtSign } = await import('payload')
const { vercelBlobStorage } = await import('@payloadcms/storage-vercel-blob')
const { default: config } = await import('../src/payload.config')
const reads = await import('../src/lib/reads')
const mail = await import('../src/lib/donation-mail')
const payload = await getPayload({ config, disableDBConnect: true, disableOnInit: true })
// The refusals below are expected; their log lines would bury the results.
payload.logger.level = 'silent'

// ---- the stand-in database ----------------------------------------------------
type Doc = Record<string, unknown>
type Where = Record<string, unknown>

const valueAt = (doc: Doc, path: string): unknown =>
  path.split('.').reduce<unknown>((v, key) => (v as Doc | undefined)?.[key], doc)

/** Enough of Payload's query language; an unknown operator fails the test. */
const matches = (doc: Doc, where?: Where): boolean =>
  Object.entries(where ?? {}).every(([key, condition]) => {
    if (key === 'and') return (condition as Where[]).every((w) => matches(doc, w))
    if (key === 'or') return (condition as Where[]).some((w) => matches(doc, w))
    return Object.entries(condition as Doc).every(([operator, expected]) => {
      const actual = valueAt(doc, key)
      if (operator === 'equals') return String(actual) === String(expected)
      if (operator === 'not_equals') return String(actual) !== String(expected)
      if (operator === 'in') return [expected].flat().map(String).includes(String(actual))
      if (operator === 'greater_than') return String(actual) > String(expected)
      if (operator === 'greater_than_equal') return String(actual) >= String(expected)
      if (operator === 'exists') return (actual !== undefined && actual !== null) === Boolean(expected)
      throw new Error(`operator ${operator} is not supported`)
    })
  })

const found = (docs: Doc[]) => ({ docs: structuredClone(docs), totalDocs: docs.length, totalPages: 1, page: 1, limit: 10, hasNextPage: false, hasPrevPage: false, pagingCounter: 1, nextPage: null, prevPage: null })

const PUBLISHED = '2026-12-01T00:00:00.000Z'
const DRAFTED = '2026-12-02T00:00:00.000Z'
const SOON = '2099-01-01T00:00:00.000Z'
const session = { id: 'session-1', createdAt: PUBLISHED, expiresAt: SOON }

const DRAFT_GLOBALS = ['home-page', 'mass-schedule', 'saint-andrew-society'] as const

/** Each draft global: a published version and a newer, unpublished draft. */
const content = (text: string): Doc => ({ hero: { heading: text }, notice: text, masses: [] })

const siteSettings = (): Doc => ({
  id: 1,
  phone: '+27 21 000 0000',
  email: 'public@example.test',
  formsRecipient: 'forms@example.test',
  donationsRecipient: 'gifts@example.test',
  chapelName: 'Test chapel',
  youtubeUrl: 'https://www.youtube.com/@test',
  youtubeChannelId: 'UC-INTERNAL-CHANNEL',
  latestHomily: { videoId: 'video-1', title: 'A homily', publishedAt: PUBLISHED, checkedAt: DRAFTED },
  createdAt: PUBLISHED,
  updatedAt: PUBLISHED,
})

const globals: Record<string, Doc> = {}
const globalVersions: Record<string, Doc[]> = {}
const reset = () => {
  for (const slug of DRAFT_GLOBALS) {
    globals[slug] = { id: 1, ...content('PUBLISHED'), _status: 'published', createdAt: PUBLISHED, updatedAt: PUBLISHED }
    globalVersions[slug] = [
      { id: 2, latest: true, updatedAt: DRAFTED, createdAt: DRAFTED, version: { ...content('SECRET-DRAFT'), _status: 'draft', updatedAt: DRAFTED, createdAt: PUBLISHED } },
    ]
  }
  globals['site-settings'] = siteSettings()
}
reset()

// One post and one event that are published with a newer draft, one never published.
const item = (id: number, title: string, status: string, updatedAt: string): Doc => ({
  id, title, slug: `item-${id}`, _status: status, updatedAt, createdAt: PUBLISHED, startsAt: SOON, createdBy: 1,
})
const main = [item(1, 'PUBLISHED one', 'published', PUBLISHED), item(2, 'SECRET-DRAFT two', 'draft', PUBLISHED)]
const latest = [item(1, 'SECRET-DRAFT one', 'draft', DRAFTED), item(2, 'SECRET-DRAFT two', 'draft', DRAFTED)]
const asVersion = (doc: Doc) => ({ id: Number(doc.id) + 100, parent: doc.id, latest: true, updatedAt: doc.updatedAt, createdAt: doc.createdAt, version: doc })

const user = (id: number, roles: number[], superAdmin = false): Doc => ({ id, email: `user${id}@example.test`, name: `User ${id}`, roles, superAdmin, sessions: [session] })
const users = [user(1, [1]), user(2, [2]), user(3, [], true)]
const all = { read: true, update: true, publish: true }
const roles = [
  { id: 1, name: 'Editor', permissions: { homePage: all, saintAndrewSociety: all, massSchedule: all,siteSettings: all, posts: all, events: all, media: all } },
  { id: 2, name: 'No content', permissions: {} },
]
const media = [{ id: 1, filename: 'photo.png', url: '/api/media/file/photo.png', mimeType: 'image/png', alt: 'LIBRARY-PHOTO', sizes: { thumbnail: { filename: 'photo-400x300.png' } }, createdAt: PUBLISHED, updatedAt: PUBLISHED }]
const collections: Record<string, Doc[]> = { users, roles, posts: main, events: main, media }

type Args = { slug: string; global: string; collection: string; where?: Where }
Object.assign(payload.db, {
  findGlobal: async ({ slug, where }: Args) => (globals[slug] && matches(globals[slug], where) ? structuredClone(globals[slug]) : {}),
  findGlobalVersions: async ({ global, where }: Args) => found((globalVersions[global] ?? []).filter((v) => matches(v, where))),
  find: async ({ collection, where }: Args) => found((collections[collection] ?? []).filter((d) => matches(d, where))),
  findOne: async ({ collection, where }: Args) => structuredClone((collections[collection] ?? []).find((d) => matches(d, where)) ?? null),
  count: async ({ collection, where }: Args) => ({ totalDocs: (collections[collection] ?? []).filter((d) => matches(d, where)).length }),
  queryDrafts: async ({ collection, where }: Args) =>
    found((collections[collection] ? latest : []).map(asVersion).filter((v) => matches(v, where)).map((v) => ({ ...v.version, id: v.parent }))),
  findVersions: async ({ collection, where }: Args) => found((collections[collection] ? latest : []).map(asVersion).filter((v) => matches(v, where))),
})

// ---- callers --------------------------------------------------------------------
const tokenFor = async (id: number, secret = payload.secret) =>
  (await jwtSign({ fieldsToSign: { id, collection: 'users', sid: session.id, email: `user${id}@example.test` }, secret, tokenExpiration: 600 })).token

const cookie = async (id: number, site = 'same-origin', secret?: string) =>
  new Headers({ Cookie: `payload-token=${await tokenFor(id, secret)}`, 'Sec-Fetch-Site': site })

const rest = async (path: string, headers?: Headers) => {
  const res = await handleEndpoints({ config, request: new Request(`http://localhost:3000/api${path}`, { headers }) })
  return { status: res.status, body: await res.text() }
}

const signedIn = async (id: number) => new Headers({ Authorization: `JWT ${await tokenFor(id)}` })

const { GRAPHQL_POST } = await import('@payloadcms/next/routes')
const graphqlPost = GRAPHQL_POST(config)
const graphql = async (query: string, headers = new Headers()) => {
  headers.set('Content-Type', 'application/json')
  return (await graphqlPost(new Request('http://localhost:3000/api/graphql', { method: 'POST', headers, body: JSON.stringify({ query }) }))).text()
}

// ---- REST -----------------------------------------------------------------------
await check('REST: visitors never get a global draft, whatever the parameters', async () => {
  for (const slug of DRAFT_GLOBALS) {
    for (const query of ['', '?draft=true', '?draft=true&preview=true', '?draft=true&depth=2', '?draft=true&where[_status][equals]=draft']) {
      const res = await rest(`/globals/${slug}${query}`)
      assert.equal(res.status, 200, `${slug}${query}: ${res.status} ${res.body}`)
      assert.ok(res.body.includes('PUBLISHED'), `${slug}${query}: ${res.body}`)
      assert.ok(!res.body.includes('SECRET-DRAFT'), `${slug}${query} leaked the draft`)
    }
  }
})

await check('REST: a global that is not published answers visitors with 404', async () => {
  try {
    for (const slug of DRAFT_GLOBALS) {
      for (const status of ['draft', 'missing']) {
        if (status === 'draft') globals[slug] = { ...globals[slug], _status: 'draft', notice: 'SECRET-DRAFT', hero: { heading: 'SECRET-DRAFT' } }
        else delete globals[slug]
        for (const query of ['', '?draft=true']) {
          const res = await rest(`/globals/${slug}${query}`)
          assert.equal(res.status, 404, `${status} ${slug}${query}: ${res.status} ${res.body}`)
          assert.ok(!res.body.includes('SECRET-DRAFT'))
        }
      }
    }
  } finally {
    reset()
  }
})

await check('REST: global versions are refused to visitors and to roles without permission', async () => {
  for (const slug of DRAFT_GLOBALS) {
    for (const path of [`/globals/${slug}/versions`, `/globals/${slug}/versions/2`]) {
      for (const headers of [undefined, await signedIn(2)]) {
        const res = await rest(path, headers)
        assert.equal(res.status, 403, `${path}: ${res.status} ${res.body}`)
        assert.ok(!res.body.includes('SECRET-DRAFT'))
      }
    }
  }
})

await check('REST: a signed-in editor gets global drafts and versions; a role without permission does not', async () => {
  for (const slug of DRAFT_GLOBALS) {
    const draft = await rest(`/globals/${slug}?draft=true`, await signedIn(1))
    assert.equal(draft.status, 200, draft.body)
    assert.ok(draft.body.includes('SECRET-DRAFT'), `${slug}: ${draft.body}`)
    const versions = await rest(`/globals/${slug}/versions`, await signedIn(1))
    assert.equal(versions.status, 200, versions.body)
    const refused = await rest(`/globals/${slug}?draft=true`, await signedIn(2))
    assert.equal(refused.status, 403, refused.body)
    assert.ok(!refused.body.includes('SECRET-DRAFT'))
  }
})

await check('REST: visitors never get a draft post or event, and versions are refused', async () => {
  for (const collection of ['posts', 'events']) {
    for (const path of [`/${collection}`, `/${collection}?draft=true`, `/${collection}/1?draft=true`, `/${collection}/2`, `/${collection}/2?draft=true`, `/${collection}/versions`]) {
      const res = await rest(path)
      assert.ok(!res.body.includes('SECRET-DRAFT'), `${path} leaked the draft: ${res.body}`)
      if (path.endsWith('/versions')) assert.equal(res.status, 403, `${path}: ${res.status}`)
      else if (path.includes('/2')) assert.equal(res.status, 404, `${path}: ${res.status} ${res.body}`)
      else assert.equal(res.status, 200, `${path}: ${res.status} ${res.body}`)
    }
    const editor = await rest(`/${collection}?draft=true`, await signedIn(1))
    assert.ok(editor.body.includes('SECRET-DRAFT one'), editor.body)
  }
})

// ---- GraphQL ---------------------------------------------------------------------
await check('GraphQL: visitors get no draft and no versions; an editor does', async () => {
  for (const name of ['HomePage', 'SaintAndrewSociety']) {
    const query = `{ ${name}(draft: true) { hero { heading } } }`
    const versions = `{ versions${name} { docs { version { hero { heading } } } } }`
    const anonymous = await graphql(query)
    assert.ok(anonymous.includes('PUBLISHED') && !anonymous.includes('SECRET-DRAFT'), anonymous)
    const refused = await graphql(versions)
    assert.ok(refused.includes('errors') && !refused.includes('SECRET-DRAFT'), refused)
    const editor = await graphql(query, await signedIn(1))
    assert.ok(editor.includes('SECRET-DRAFT'), editor)
  }
})

// ---- the website ------------------------------------------------------------------
await check('preview: only a signed-in editor with permission counts, from the same site', async () => {
  const viewer = async (headers: Headers) => (await reads.draftViewer(payload, headers, 'home-page'))?.id ?? null
  assert.equal(await viewer(new Headers()), null)
  assert.equal(await viewer(new Headers({ Cookie: '__prerender_bypass=anything' })), null)
  assert.equal(await viewer(await cookie(1, 'cross-site')), null)
  assert.equal(await viewer(await cookie(1, 'same-origin', 'some-other-secret')), null)
  assert.equal(await viewer(await cookie(2)), null)
  assert.equal(await viewer(await cookie(1)), 1)
  assert.equal(await viewer(await cookie(3)), 3)
  const societyViewer = async (id: number) => (await reads.draftViewer(payload, await cookie(id), 'saint-andrew-society'))?.id ?? null
  assert.equal(await societyViewer(1), 1)
  assert.equal(await societyViewer(2), null)
  const saved = users[0].sessions
  users[0].sessions = []
  assert.equal(await viewer(await cookie(1)), null, 'signed out')
  users[0].sessions = saved
})

await check('website: published globals for visitors, drafts for the editor, nothing when unpublished', async () => {
  const editor = (await reads.draftViewer(payload, await cookie(1), 'home-page'))!
  for (const slug of DRAFT_GLOBALS) {
    assert.ok(JSON.stringify(await reads.publishedGlobal(payload, slug, 0)).includes('PUBLISHED'))
    assert.ok(!JSON.stringify(await reads.publishedGlobal(payload, slug, 0)).includes('SECRET-DRAFT'))
    assert.ok(JSON.stringify(await reads.draftGlobal(payload, slug, 0, editor)).includes('SECRET-DRAFT'))
    globals[slug]._status = 'draft'
    assert.equal(await reads.publishedGlobal(payload, slug, 0), null)
    reset()
  }
})

await check('website: draft posts and events only for the editor', async () => {
  const editor = (await reads.draftViewer(payload, await cookie(1), 'posts'))!
  assert.equal((await reads.postBySlug(payload, 'item-1', null))?.title, 'PUBLISHED one')
  assert.equal(await reads.postBySlug(payload, 'item-2', null), null)
  assert.equal((await reads.nextEvent(payload, null))?.title, 'PUBLISHED one')
  assert.equal((await reads.postBySlug(payload, 'item-2', editor))?.title, 'SECRET-DRAFT two')
  assert.equal((await reads.nextEvent(payload, editor))?.title, 'SECRET-DRAFT one')
})

await check('every global with drafts hides them from visitors, and preview mode is checked in one place', async () => {
  const drafted = payload.config.globals.filter((g) => g.versions?.drafts)
  assert.deepEqual(drafted.map((g) => g.slug).sort(), [...DRAFT_GLOBALS].sort())
  for (const global of drafted) {
    assert.deepEqual(await global.access.read!({ req: { user: null } } as never), { _status: { equals: 'published' } }, global.slug)
  }
  const queries = await readFile(new URL('../src/lib/queries.ts', import.meta.url), 'utf8')
  assert.equal(queries.match(/draftMode\(\)/g)?.length, 1)
  assert.ok(!/draft:\s*true|\(true\)/.test(queries), 'drafts are read in reads.ts only')
})

// ---- Site settings -------------------------------------------------------------------
const EMAIL_ADDRESS = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
const WITHHELD = ['email', 'formsRecipient', 'donationsRecipient', 'youtubeChannelId', 'checkedAt']

await check('REST: visitors get Site settings without email addresses or internal fields', async () => {
  for (const query of ['', '?depth=2', '?draft=true', '?select[formsRecipient]=true&select[email]=true&select[phone]=true']) {
    const res = await rest(`/globals/site-settings${query}`)
    assert.equal(res.status, 200, `${query}: ${res.status} ${res.body}`)
    assert.ok(!EMAIL_ADDRESS.test(res.body), `${query} has an email address: ${res.body}`)
    for (const key of WITHHELD) assert.ok(!res.body.includes(`"${key}"`), `${query} has ${key}: ${res.body}`)
    assert.ok(res.body.includes('+27 21 000 0000'), res.body)
  }
  const body = JSON.parse((await rest('/globals/site-settings')).body)
  assert.equal(body.chapelName, 'Test chapel')
  assert.equal(body.latestHomily.videoId, 'video-1')
})

const SETTINGS_QUERY = '{ SiteSetting { phone email formsRecipient donationsRecipient youtubeChannelId latestHomily { videoId checkedAt } } }'

await check('GraphQL: visitors get Site settings without email addresses or internal fields', async () => {
  const body = await graphql(SETTINGS_QUERY)
  assert.ok(!EMAIL_ADDRESS.test(body) && !body.includes('UC-INTERNAL-CHANNEL') && !body.includes(DRAFTED), body)
  const { data, errors } = JSON.parse(body)
  assert.equal(errors, undefined, body)
  assert.equal(data.SiteSetting.phone, '+27 21 000 0000')
  assert.equal(data.SiteSetting.latestHomily.videoId, 'video-1')
  for (const key of ['email', 'formsRecipient', 'donationsRecipient', 'youtubeChannelId']) assert.equal(data.SiteSetting[key], null, key)
  assert.equal(data.SiteSetting.latestHomily.checkedAt, null)
})

await check('a signed-in editor still gets every Site setting from REST and GraphQL', async () => {
  const api = JSON.parse((await rest('/globals/site-settings', await signedIn(1))).body)
  assert.equal(api.email, 'public@example.test')
  assert.equal(api.formsRecipient, 'forms@example.test')
  assert.equal(api.donationsRecipient, 'gifts@example.test')
  assert.equal(api.youtubeChannelId, 'UC-INTERNAL-CHANNEL')
  assert.equal(api.latestHomily.checkedAt, DRAFTED)
  const { data } = JSON.parse(await graphql(SETTINGS_QUERY, await signedIn(1)))
  assert.equal(data.SiteSetting.formsRecipient, 'forms@example.test')
  assert.equal(data.SiteSetting.email, 'public@example.test')
})

await check('server reads of Site settings are complete, and emails still go to the right addresses', async () => {
  const settings = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
  assert.equal(settings.email, 'public@example.test')
  assert.equal(settings.formsRecipient, 'forms@example.test')
  assert.equal(settings.youtubeChannelId, 'UC-INTERNAL-CHANNEL')
  assert.equal(settings.latestHomily?.checkedAt, DRAFTED)

  const sent: { to?: unknown; replyTo?: unknown }[] = []
  const send = payload.sendEmail
  const alertEnv = process.env.DONATIONS_ALERT_EMAIL
  delete process.env.DONATIONS_ALERT_EMAIL
  payload.sendEmail = (async (message: { to?: unknown; replyTo?: unknown }) => void sent.push(message)) as typeof send
  try {
    const donation = { id: 7, reference: 'G1', frequency: 'monthly', amount: 250, name: 'Mary', email: 'donor@example.test', mode: 'sandbox', status: 'active' } as never
    await mail.sendChapelAlert(payload, donation, 'new', 250)
    await mail.sendDonorThanks(payload, donation, 250, null)
  } finally {
    payload.sendEmail = send
    if (alertEnv !== undefined) process.env.DONATIONS_ALERT_EMAIL = alertEnv
  }
  assert.deepEqual(sent.map((m) => [m.to, m.replyTo]), [['gifts@example.test', undefined], ['donor@example.test', 'public@example.test']])
})

// ---- Media library --------------------------------------------------------------------
const MEDIA_READS = ['/media', '/media?limit=0', '/media?where[filename][equals]=photo.png', '/media/1', '/media/count']

await check('REST: visitors cannot list or look up the media library; an editor can', async () => {
  for (const path of MEDIA_READS) {
    const res = await rest(path)
    assert.equal(res.status, 403, `${path}: ${res.status} ${res.body}`)
    assert.ok(!res.body.includes('photo.png') && !res.body.includes('LIBRARY-PHOTO'), `${path}: ${res.body}`)
  }
  const list = await rest('/media', await signedIn(1))
  assert.equal(list.status, 200, list.body)
  assert.ok(list.body.includes('LIBRARY-PHOTO'), list.body)
  assert.equal((await rest('/media', await signedIn(2))).status, 403)
})

await check('GraphQL: visitors cannot list or look up the media library; an editor can', async () => {
  for (const query of ['{ allMedia { docs { filename alt url } } }', '{ Media(id: 1) { filename alt url } }', '{ countallMedia { totalDocs } }']) {
    const body = await graphql(query)
    assert.ok(body.includes('not allowed'), `${query}: ${body}`)
    assert.ok(!body.includes('photo.png') && !body.includes('LIBRARY-PHOTO'), `${query}: ${body}`)
  }
  const editor = await graphql('{ allMedia { docs { filename } } }', await signedIn(1))
  assert.ok(editor.includes('photo.png'), editor)
})

await check('visitors can still open a media file by its address', async () => {
  const upload = payload.collections.media.config.upload
  const saved = upload.staticDir
  const dir = await mkdtemp(path.join(tmpdir(), 'media-test-'))
  try {
    upload.staticDir = dir
    await writeFile(path.join(dir, 'photo.png'), 'FILE-BYTES')
    const res = await rest('/media/file/photo.png')
    assert.equal(res.status, 200, `${res.status} ${res.body}`)
    assert.equal(res.body, 'FILE-BYTES')
  } finally {
    upload.staticDir = saved
    await rm(dir, { recursive: true, force: true })
  }
})

// On Vercel the files are in Blob storage, served by the storage plugin's own handler.
// The real plugin handler runs here against a local stand-in for the Blob service.
await check('Blob storage: visitors open a file by its address and still cannot list the library', async () => {
  const stored: Record<string, string> = { 'photo.png': 'BLOB-BYTES', 'photo-400x300.png': 'THUMB-BYTES' }
  const blob = createServer((req, res) => {
    const url = new URL(req.url!, 'http://127.0.0.1')
    const asked = url.searchParams.get('url')
    const name = (asked ? new URL(asked) : url).pathname.split('/').pop()!
    const bytes = stored[name]
    if (bytes === undefined) {
      res.writeHead(404, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: { code: 'not_found' } }))
    } else if (url.pathname === '/api') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ url: asked, pathname: name, contentType: 'image/png', contentDisposition: 'inline', size: bytes.length, uploadedAt: PUBLISHED }))
    } else {
      res.writeHead(200, { 'Content-Type': 'image/png' })
      res.end(bytes)
    }
  })
  await new Promise<void>((done) => blob.listen(0, '127.0.0.1', done))
  const origin = `http://127.0.0.1:${(blob.address() as AddressInfo).port}`
  const keys = ['VERCEL_BLOB_API_URL', 'STORAGE_VERCEL_BLOB_BASE_URL'] as const
  const env = keys.map((key) => process.env[key])
  const upload = payload.collections.media.config.upload
  const saved = upload.handlers
  try {
    process.env.VERCEL_BLOB_API_URL = `${origin}/api`
    process.env.STORAGE_VERCEL_BLOB_BASE_URL = `${origin}/store`
    const token = ['vercel_blob_rw', 'teststore', 'unittest'].join('_')
    const plugged = await vercelBlobStorage({ collections: { media: true }, token })({ collections: [payload.collections.media.config] } as never)
    upload.handlers = (plugged.collections![0].upload as typeof upload).handlers

    for (const [name, bytes] of Object.entries(stored)) {
      for (const headers of [undefined, await signedIn(1)]) {
        const res = await rest(`/media/file/${name}`, headers)
        assert.equal(res.status, 200, `${name}: ${res.status} ${res.body}`)
        assert.equal(res.body, bytes)
      }
    }
    for (const path of MEDIA_READS) {
      const res = await rest(path)
      assert.equal(res.status, 403, `${path}: ${res.status} ${res.body}`)
    }
    const listed = await graphql('{ allMedia { docs { filename } } }')
    assert.ok(listed.includes('not allowed') && !listed.includes('photo.png'), listed)
    const absent = await rest('/media/file/does-not-exist.png')
    assert.equal(absent.status, 403, `${absent.status} ${absent.body}`)
  } finally {
    upload.handlers = saved
    keys.forEach((key, i) => {
      if (env[i] === undefined) delete process.env[key]
      else process.env[key] = env[i]
    })
    blob.closeAllConnections()
    blob.close()
  }
})

await check('public pages still get their images; the API no longer expands them for visitors', async () => {
  try {
    globals['home-page'].hero = { heading: 'PUBLISHED', image: 1 }
    const page = await reads.publishedGlobal(payload, 'home-page', 1)
    const image = page?.hero.image as { url?: string }
    assert.ok(image?.url?.endsWith('/api/media/file/photo.png'), String(image?.url))
    const api = await rest('/globals/home-page?depth=1')
    assert.equal(api.status, 200, api.body)
    assert.equal(JSON.parse(api.body).hero.image, 1)
  } finally {
    reset()
  }
})
