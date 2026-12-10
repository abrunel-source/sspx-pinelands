/**
 * Weekly import of Fr Gregory Charnock's daily-notes email.
 *
 *   npm run charnock:import -- /path/to/email.json [dry-run]
 *
 * The file is the email as Gmail JSON (subject, date, body). Each "(1) ... (2) ..."
 * part becomes one published post in "The Liturgical Year", dated the day of the
 * email. A post whose slug already exists is skipped, so running it twice is safe.
 * Add the word dry-run after the file to print what would be created and write nothing
 * (no database needed).
 *
 * Pictures: the email has none, so the importer reads the public Substack post linked
 * in it (post_id in the link) and uploads each picture with its caption. Needs network.
 * Needs DATABASE_URL and PAYLOAD_SECRET, and BLOB_READ_WRITE_TOKEN to store pictures.
 * New pages show within the hour (pages are cached for 3600 s).
 */
import fs from 'node:fs'

import config from '@payload-config'
import { getPayload } from 'payload'

import { parseCharnockEmail, type CharnockEmail } from '../lib/charnock'
import { createCharnockPosts } from '../lib/charnock-create'
import { fetchSubstackImages, substackPostId } from '../lib/substack'

// `payload run` hands a script only its positional arguments (flags are swallowed), hence "dry-run".
const args = process.argv.slice(2).map(String)
const dryRun = args.includes('dry-run')
const file = args.find((a) => a !== 'dry-run')
if (!file) {
  console.error('Usage: npm run charnock:import -- <email.json> [dry-run]')
  process.exit(1)
}

// Saved files may carry a wrapper line before or after the JSON object.
const raw = fs.readFileSync(file, 'utf8')
const email = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as CharnockEmail

// The email is plain text: the pictures come from the public Substack post it links to.
let pictures: Awaited<ReturnType<typeof fetchSubstackImages>> = []
const postId = substackPostId(email.body)
if (postId) {
  try {
    pictures = await fetchSubstackImages(postId)
  } catch (err) {
    console.warn(`No pictures: ${err instanceof Error ? err.message : err}`)
  }
} else console.warn('No Substack post link in the email: posts are created without pictures.')
const posts = parseCharnockEmail(email, pictures)

if (dryRun) {
  for (const p of posts) {
    console.log(`[dry run] ${p.publishedAt.slice(0, 10)}  /news/${p.slug}\n          ${p.title}\n          meta: ${p.metaTitle}  | pictures: ${p.images?.length ?? 0}`)
  }
  process.exit(0)
}

const payload = await getPayload({ config })
for (const r of await createCharnockPosts(payload, posts)) {
  console.log(`${r.created ? 'created' : 'already there'}: /news/${r.slug}`)
}
process.exit(0)
