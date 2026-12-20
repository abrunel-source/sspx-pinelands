import fs from 'fs/promises'
import path from 'path'

import { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'
import { convertHTMLToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { JSDOM } from 'jsdom'

// Content only, no schema change: the chapel notices and Mass times of
// 16–30 December 2026 (Month of the Nativity, including Christmas), the David
// Earl concert and the Christmas decorations set-up as events, and the notice
// bar for Christmas. The Sports Day event already exists and is not touched.
// Nothing an editor has changed is overwritten. A migration runs exactly once
// per database.

const context = () => ({ disableRevalidate: true })
const read = (file: string) => fs.readFile(path.resolve(process.cwd(), 'src/seed/content', file), 'utf8')

const PREVIOUS_NOTICE = 'First Friday 4 Dec: Low Mass and Benediction 18:45 · No Mass on Tue 8 Dec (Immaculate Conception)'

const CONCERT = {
  title: 'Last concert of 2026: homage to David Earl',
  // Sunday 20 December 2026, 16:00 in Cape Town (UTC+2).
  startsAt: '2026-12-20T14:00:00.000Z',
  location: 'Old Chapel Music Room',
  summary:
    'The last concert for 2026 is a homage to the South African composer David Earl. Tickets from Quicket.',
}

const DECORATIONS = {
  title: 'Christmas decorations and Nativity scene set-up',
  // Wednesday 23 December 2026, afternoon (14:00 in Cape Town, UTC+2, as a placeholder start).
  startsAt: '2026-12-23T12:00:00.000Z',
  summary:
    'In the afternoon the Christmas decorations and the Nativity scene will be set up in the Church. Volunteer help is greatly appreciated: speak to Nirrie.',
}

export async function up({ payload, req }: MigrateUpArgs): Promise<void> {
  const editorConfig = await editorConfigFactory.default({ config: payload.config })
  const toLexical = (html: string) => convertHTMLToLexical({ editorConfig, html, JSDOM })

  const post = {
    slug: 'chapel-notices-16-30-december-2026',
    title: 'Chapel notices and Mass times: 16–30 December',
    file: 'chapel-notices-2026-12-16.html',
    category: 'announcement' as const,
    publishedAt: '2026-12-20T08:00:00.000Z',
    excerpt:
      'Mass times for the Ember Days, the Fourth Sunday of Advent and Christmas (Midnight Mass, Mass at Dawn and Christmas Day), with the chapel notices, the David Earl concert and the Nativity scene set-up.',
    meta: {
      title: 'Chapel notices and Christmas Mass times, 16–30 December 2026 · SSPX Cape Town',
      description:
        'Mass times for 16–30 December 2026 at Our Lady of the Blessed Sacrament, Pinelands, including Christmas, with the chapel notices.',
    },
  }
  const { totalDocs: postExists } = await payload.count({ collection: 'posts', where: { slug: { equals: post.slug } }, req })
  if (!postExists) {
    const { file, ...data } = post
    await payload.create({
      collection: 'posts',
      data: { ...data, generateSlug: false, content: toLexical(await read(file)), _status: 'published' },
      context: context(),
      req,
    })
  }

  const findEvent = async (title: string) =>
    (await payload.find({ collection: 'events', where: { title: { equals: title } }, limit: 1, depth: 0, req })).docs[0]

  for (const event of [CONCERT, DECORATIONS]) {
    if (!(await findEvent(event.title))) {
      await payload.create({
        collection: 'events',
        data: { ...event, _status: 'published' },
        context: context(),
        req,
      })
    }
  }

  // Notice bar: only replaced when it is empty, still the 4–9 December text, or has expired.
  const schedule = await payload.findGlobal({ slug: 'mass-schedule', depth: 0, req })
  const expired = schedule.noticeUntil ? new Date(schedule.noticeUntil).getTime() < Date.now() : false
  if (!schedule.notice?.trim() || schedule.notice === PREVIOUS_NOTICE || expired) {
    await payload.updateGlobal({
      slug: 'mass-schedule',
      data: {
        notice:
          'Christmas: Thu 24 Dec Rosary 22:30, 1st Mass at Midnight · Fri 25 Dec 2nd Mass at Dawn 07:30, Sung Mass 09:00',
        // Until the end of Wednesday 30 December (Cape Town).
        noticeUntil: '2026-12-30T21:59:00.000Z',
        _status: 'published',
      },
      context: context(),
      req,
    })
  }
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Content stays: editors can change it in the admin.
}
