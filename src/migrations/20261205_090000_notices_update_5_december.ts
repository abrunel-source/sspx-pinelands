import fs from 'fs/promises'
import path from 'path'

import { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'
import { convertHTMLToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { JSDOM } from 'jsdom'

// Content only, no schema change: the chapel notices of 5 December 2026 reword
// the 4–9 December notices post (Christmas Market, Sunday notes, retreat sign-up
// still open, prayers) and the retreat event and post. Every change is guarded
// on the current value, so nothing an editor has changed is overwritten. A
// migration runs exactly once per database.

const context = () => ({ disableRevalidate: true })
const read = (file: string) => fs.readFile(path.resolve(process.cwd(), 'src/seed/content', file), 'utf8')

// All the text of a Lexical tree in reading order: robust to key order and to
// ids or formatting fields the database may add, and still changes with any edit.
const textOf = (node: unknown): string => {
  if (!node || typeof node !== 'object') return ''
  const rec = node as { text?: unknown; children?: unknown[]; root?: unknown }
  if (typeof rec.text === 'string') return rec.text + '\u0001'
  if (rec.root) return textOf(rec.root)
  return (rec.children ?? []).map(textOf).join('') + '\u0002'
}

const PREVIOUS = {
  excerpt:
    'First Friday and First Saturday Masses with Benediction, the Second Sunday of Advent, no Mass on the Immaculate Conception, and the Gaudete Sunday braai.',
  retreatSummary:
    'The Spiritual Exercises, open to all adults, preached by Frs Esposito and Ginoux. R2,700 per person; register and pay by 30 November (forms at the back of the chapel).',
  retreatExcerpt:
    'A five-day Ignatian retreat in Pretoria, open to all adults, preached by Frs Esposito and Ginoux. Registration and payment close on 30 November.',
  retreatDescription:
    'The Spiritual Exercises of St Ignatius, 14–19 December 2026 at the Padre Pio Retreat Centre, Pretoria. Open to all adults; R2,700 per person; register by 30 November.',
  retreatDeadline: 'Registration and payment must be complete by 30 November.',
}

const NEXT = {
  excerpt:
    'First Friday and First Saturday Masses with Benediction, the Annual Christmas Market, the Second Sunday of Advent, no Mass on the Immaculate Conception, and the Gaudete Sunday braai.',
  retreatSummary:
    'The Spiritual Exercises, open to all adults, preached by Frs Esposito and Ginoux. R2,700 per person. You can still register: forms are at the back of the chapel. Speak to Fr Keiser for more information.',
  retreatExcerpt:
    'A five-day Ignatian retreat in Pretoria, open to all adults, preached by Frs Esposito and Ginoux. You can still register: there is still time to sign up.',
  retreatDescription:
    'The Spiritual Exercises of St Ignatius, 14–19 December 2026 at the Padre Pio Retreat Centre, Pretoria. Open to all adults; R2,700 per person; there is still time to sign up.',
  retreatDeadline: 'There is still time to sign up: please speak to Fr Keiser.',
}

// Replace the text of every text node equal to `from`; returns how many changed.
const replaceText = (node: unknown, from: string, to: string): number => {
  if (!node || typeof node !== 'object') return 0
  let n = 0
  const rec = node as { text?: unknown; children?: unknown[]; root?: unknown }
  if (rec.text === from) {
    rec.text = to
    n += 1
  }
  if (Array.isArray(rec.children)) for (const c of rec.children) n += replaceText(c, from, to)
  if (rec.root) n += replaceText(rec.root, from, to)
  return n
}

export async function up({ payload, req }: MigrateUpArgs): Promise<void> {
  const editorConfig = await editorConfigFactory.default({ config: payload.config })
  const toLexical = (html: string) => convertHTMLToLexical({ editorConfig, html, JSDOM })

  const findPost = async (slug: string) =>
    (await payload.find({ collection: 'posts', where: { slug: { equals: slug } }, limit: 1, depth: 0, req })).docs[0]
  const findEvent = async (title: string) =>
    (await payload.find({ collection: 'events', where: { title: { equals: title } }, limit: 1, depth: 0, req })).docs[0]

  // 1. The 4–9 December notices post: new wording from the 5 December sheet.
  //    Only replaced if its body is still exactly what the 28 November
  //    migration created.
  const notices = await findPost('chapel-notices-4-9-december-2026')
  if (notices) {
    const untouched = textOf(notices.content) === textOf(await toLexical(await read('chapel-notices-2026-12-04.html')))
    if (untouched) {
      await payload.update({
        collection: 'posts',
        id: notices.id,
        data: {
          content: await toLexical(await read('chapel-notices-2026-12-04-v2.html')),
          ...(notices.excerpt === PREVIOUS.excerpt ? { excerpt: NEXT.excerpt } : {}),
          _status: 'published',
        },
        context: context(),
        req,
      })
    } else {
      console.warn('notices_update_5_december: the notices post was edited in the admin, body left as it is')
    }
  }

  // 2. The Ignatian retreat event: registration is still open.
  const retreat = await findEvent('Ignatian retreat')
  if (retreat?.summary === PREVIOUS.retreatSummary) {
    await payload.update({
      collection: 'events',
      id: retreat.id,
      data: { summary: NEXT.retreatSummary, _status: 'published' },
      context: context(),
      req,
    })
  }

  // 3. The retreat post: only the closed-registration deadline changes.
  const retreatPost = await findPost('ignatian-retreat-2026')
  if (retreatPost) {
    const content = structuredClone(retreatPost.content)
    const changed = replaceText(content, PREVIOUS.retreatDeadline, NEXT.retreatDeadline)
    const meta = retreatPost.meta as { description?: string | null } | undefined
    const data: Record<string, unknown> = {}
    if (changed) data.content = content
    if (retreatPost.excerpt === PREVIOUS.retreatExcerpt) data.excerpt = NEXT.retreatExcerpt
    if (meta?.description === PREVIOUS.retreatDescription) data.meta = { ...meta, description: NEXT.retreatDescription }
    if (Object.keys(data).length) {
      await payload.update({
        collection: 'posts',
        id: retreatPost.id,
        data: { ...data, _status: 'published' },
        context: context(),
        req,
      })
    }
  }
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Content stays: editors can change it in the admin.
}
