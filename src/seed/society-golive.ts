// Go-live seed of the Saint Andrew Society from the content approved on the
// preview site (./society-snapshot.json). Media are matched by file name, never
// by id. It only fills what is missing: a media file not yet in the library, a
// Society global that was never saved (published or draft) and a home page
// section that has no photo yet. Run by migration 20261231_100300; without
// `db` it is a dry run that reads and reports but writes nothing.
import path from 'path'

import { type MigrateUpArgs, sql } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

import type { SaintAndrewSociety } from '@/payload-types'

import snapshot from './society-snapshot.json' with { type: 'json' }

const context = () => ({ disableRevalidate: true })
const byOrder = <T extends { _order: number }>(rows: T[]) => [...rows].sort((a, b) => a._order - b._order)
const optional = <T>(value: T | null) => value ?? undefined

/** The file name of a snapshot media id. */
const fileName = (id: number | null) => snapshot.media.find((m) => m.id === id)?.filename

/** The snapshot's database rows as Payload data, with this database's media ids. */
export const societyFromSnapshot = (media: Record<string, number>): Partial<SaintAndrewSociety> => {
  const s = snapshot.society
  const image = (id: number | null) => media[fileName(id) ?? '']
  return {
    meeting: {
      startsAt: optional<string>(s.meeting_starts_at),
      place: s.meeting_place,
      note: s.meeting_note,
      toBeConfirmedText: s.meeting_to_be_confirmed_text,
    },
    hero: { motto: s.hero_motto, heading: s.hero_heading, intro: s.hero_intro, image: image(s.hero_image_id) },
    requests: {
      crest: image(s.requests_crest_id),
      crestFallback: image(s.requests_crest_fallback_id),
      intro: s.requests_intro,
      firstRequest: s.requests_first_request,
      secondRequest: s.requests_second_request,
    },
    aims: {
      heading: s.aims_heading,
      mainEnd: s.aims_main_end,
      secondaryIntro: s.aims_secondary_intro,
      items: byOrder(snapshot.aims).map((a) => ({ title: a.title, examples: optional(a.examples) })),
    },
    groups: {
      heading: s.groups_heading,
      intro: s.groups_intro,
      items: byOrder(snapshot.groups).map((g) => ({ name: g.name, ages: g.ages, text: g.text })),
    },
    origins: {
      heading: s.origins_heading,
      text: s.origins_text,
      mottoes: byOrder(snapshot.mottoes).map((m) => ({ text: m.text, translation: optional(m.translation) })),
    },
    gallery: { heading: s.gallery_heading },
    join: {
      heading: s.join_heading,
      text: s.join_text,
      buttonLabel: s.join_button_label,
      contactPhone: s.join_contact_phone,
    },
    meta: { title: s.meta_title, description: s.meta_description },
  }
}

type Args = {
  payload: Payload
  req?: PayloadRequest
  /** Leave out for a dry run. */
  db?: MigrateUpArgs['db']
}

/** Returns one line for every change made, or that a dry run would make. */
export async function seedSocietyFromSnapshot({ payload, req, db }: Args): Promise<string[]> {
  const changes: string[] = []

  // The raw row: no defaults filled in. None at all means an empty database,
  // which the seed (./index.ts) fills after the migrations.
  const home = (await payload.db.findGlobal({ slug: 'home-page', req })) as {
    updatedAt?: string
    saintAndrewSociety?: { image?: unknown }
  }
  if (!home?.updatedAt) return changes

  const media: Record<string, number> = {}
  for (const item of snapshot.media) {
    const [existing] = (
      await payload.find({ collection: 'media', where: { filename: { equals: item.filename } }, limit: 1, depth: 0, req })
    ).docs
    if (existing) {
      media[item.filename] = existing.id
      continue
    }
    changes.push(`upload media ${item.filename}`)
    if (!db) continue
    const created = await payload.create({
      collection: 'media',
      data: { alt: item.alt },
      filePath: path.resolve(process.cwd(), 'src/seed/media', item.filename),
      context: context(),
      req,
    })
    media[item.filename] = created.id
  }

  // Any saved document or version is somebody's content: leave all of it alone.
  const saved = (await payload.db.findGlobal({ slug: 'saint-andrew-society', req })) as { updatedAt?: string }
  const versions = await payload.findGlobalVersions({ slug: 'saint-andrew-society', limit: 1, depth: 0, req })
  if (!saved?.updatedAt && !versions.docs.length) {
    changes.push('write and publish the Saint Andrew Society page')
    if (db) {
      await payload.updateGlobal({
        slug: 'saint-andrew-society',
        data: { ...societyFromSnapshot(media), _status: 'published' },
        context: context(),
        req,
      })
    }
  }

  // Columns only, as in 20261231_100100: saving the whole home page would also
  // publish an editor's open draft. The latest version goes first, while the
  // published row still shows that the section was never filled.
  if (!home.saintAndrewSociety?.image) {
    changes.push('fill the empty Society section of the home page')
    if (db) {
      const image = media[fileName(snapshot.home.image_id)!]
      const { show, heading, text, button_label: button } = snapshot.home
      await db.execute(sql`
      UPDATE "_home_page_v" SET "version_saint_andrew_society_show" = ${show},
        "version_saint_andrew_society_image_id" = ${image},
        "version_saint_andrew_society_heading" = COALESCE("version_saint_andrew_society_heading", ${heading}),
        "version_saint_andrew_society_text" = COALESCE("version_saint_andrew_society_text", ${text}),
        "version_saint_andrew_society_button_label" = COALESCE("version_saint_andrew_society_button_label", ${button})
      WHERE "latest" = true AND "version_saint_andrew_society_image_id" IS NULL;`)
      await db.execute(sql`
      UPDATE "home_page" SET "saint_andrew_society_show" = ${show},
        "saint_andrew_society_image_id" = ${image},
        "saint_andrew_society_heading" = COALESCE("saint_andrew_society_heading", ${heading}),
        "saint_andrew_society_text" = COALESCE("saint_andrew_society_text", ${text}),
        "saint_andrew_society_button_label" = COALESCE("saint_andrew_society_button_label", ${button})
      WHERE "saint_andrew_society_image_id" IS NULL;`)
    }
  }

  return changes
}
