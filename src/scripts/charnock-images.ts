/**
 * Puts the pictures on Fr Charnock's two 10 December 2026 posts (St. Melchiades)
 * and sets their search and share text. Runs on every deploy before the build
 * (`npm run ci`) and does nothing once the posts have their cover picture, so an
 * editor's later changes are never undone. Never fails the build.
 *
 *   npm run charnock:images
 */
import fs from 'node:fs/promises'
import path from 'node:path'

import config from '@payload-config'
import { getPayload } from 'payload'

import { CHARNOCK_AUTHOR, CHARNOCK_CATEGORY, type CharnockImage, type CharnockPost } from '../lib/charnock'
import { createCharnockPosts } from '../lib/charnock-create'
import { canStoreMedia } from '../lib/charnock-images'

const dir = 'src/seed/content/charnock-2026-12-10-images'
const read = (file: string) => fs.readFile(path.resolve(process.cwd(), 'src/seed/content', file), 'utf8')

// Pictures from the public Substack post (Chris Jackson, "December 10 — St. Melchiades"), captions as published there.
const pope: CharnockImage = {
  name: 'pope-st-melchiades.jpg',
  file: `${dir}/pope-st-melchiades.jpg`,
  alt: 'Engraved portrait of Pope St. Melchiades with a halo, wearing a pallium, labelled "Miltiades I PP Afer"',
  caption:
    'Pope St. Melchiades (Miltiades), illustration from Artaud de Montor’s The Lives and Times of the Popes, 1911 edition. The African pontiff governed the Church during the historic transition from imperial persecution to the age of Constantine. Public domain.',
}
const arch: CharnockImage = {
  name: 'arch-of-constantine.jpg',
  file: `${dir}/arch-of-constantine.jpg`,
  alt: 'The Arch of Constantine in Rome, a three-arched triumphal arch of weathered marble with carved reliefs',
  caption:
    'The Arch of Constantine in Rome, dedicated in 315 to commemorate the emperor’s victory over Maxentius. Pope St. Melchiades lived to witness that victory and the subsequent liberation of the Roman Church. Photograph: Danbu14, Wikimedia Commons, CC BY-SA 3.0.',
}
const lateran: CharnockImage = {
  name: 'lateran-basilica.jpg',
  file: `${dir}/lateran-basilica.jpg`,
  alt: 'The white columned façade of the Archbasilica of St. John Lateran in Rome, crowned with statues, under a blue sky',
  caption:
    'The Archbasilica of St. John Lateran, Rome. The origins of the cathedral of the Roman Pontiff date to the age of Constantine, when Pope St. Melchiades presided over the investigation of the African episcopal controversy. Photograph: MrPanyGoff, Wikimedia Commons, CC BY-SA 4.0.',
}
const augustine: CharnockImage = {
  name: 'augustine-in-his-study.jpg',
  file: `${dir}/augustine-in-his-study.jpg`,
  alt: 'Fresco of St. Augustine in his study, a bearded bishop in an orange cloak writing at a desk beside his mitre and books',
  caption:
    'St. Augustine in His Study, by Sandro Botticelli, 1480, Church of Ognissanti, Florence. In his correspondence concerning the Donatist schism, the great Doctor of the Church praised Pope St. Melchiades for his equitable judgment, prudence and mercy. Public domain, Web Gallery of Art.',
}

const common = { publishedAt: '2026-12-10T10:00:00.000Z', author: CHARNOCK_AUTHOR, category: CHARNOCK_CATEGORY } as const

try {
  if (!canStoreMedia()) {
    console.warn('[charnock:images] no Blob storage in this build: skipping, will run on the next deploy that has it')
    process.exit(0)
  }
  const posts: CharnockPost[] = [
    {
      ...common,
      title: "St. Melchiades, Pope and Martyr: from Dom Guéranger's The Liturgical Year",
      slug: 'st-melchiades-pope-and-martyr-from-dom-gueranger-s-the-liturgical-year',
      excerpt: 'The Church makes a commemoration, on this same day within the octave, of the holy Pope Melchiades.',
      html: await read('charnock-2026-12-10-gueranger.html'),
      metaTitle: 'St. Melchiades, Pope and Martyr · SSPX Cape Town',
      metaDescription:
        'Pope St. Melchiades governed the Church as persecution gave way to peace. Dom Guéranger’s reading and prayer for his feast on 10 December.',
      images: [pope],
    },
    {
      ...common,
      title: 'Chris Jackson writes: He Lived to See the Triumph of the Cross',
      slug: 'chris-jackson-writes-he-lived-to-see-the-triumph-of-the-cross',
      excerpt:
        'After enduring the Roman persecutions, an African pope witnessed Constantine’s victory and confronted a schism that threatened to tear the newly liberated Church apart.',
      html: await read('charnock-2026-12-10-jackson.html'),
      metaTitle: 'He Lived to See the Triumph of the Cross · SSPX Cape Town',
      metaDescription:
        'After the Roman persecutions, an African pope saw Constantine’s victory and judged a schism that threatened the newly freed Church. By Chris Jackson.',
      images: [pope, arch, lateran, augustine],
    },
  ]
  const payload = await getPayload({ config })
  for (const r of await createCharnockPosts(payload, posts)) {
    console.log(`[charnock:images] /news/${r.slug}: ${r.updated ? `updated, ${r.pictures} picture(s)` : 'already done'}${r.unplaced?.length ? `, not placed: ${r.unplaced.join(', ')}` : ''}`)
  }
} catch (err) {
  console.warn('[charnock:images] failed, build continues:', err instanceof Error ? err.message : err)
}
process.exit(0)
