/**
 * Puts a post's pictures in the media library and into its text.
 *
 * - The first picture is the post's cover (shown above the text, and the share
 *   image). Its caption paragraph, if the text has one, is removed: the cover shows
 *   the caption itself.
 * - Every other picture replaces the caption paragraph the email left behind.
 *
 * Safe to run again: a post that already has a cover is left alone, and a picture
 * already in the library (same file name) is reused, never uploaded twice.
 */
import { randomBytes } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

import type { Payload, PayloadRequest } from 'payload'

import type { CharnockImage } from './charnock'

type Node = { type?: string; text?: string; children?: Node[]; [key: string]: unknown }
type Content = { root: { children: Node[]; [key: string]: unknown }; [key: string]: unknown }

const textOf = (node: Node): string => node.text ?? (node.children ?? []).map(textOf).join('')
const normal = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')

const uploadNode = (mediaId: number): Node => ({
  type: 'upload',
  version: 3,
  format: '',
  // Each node with sub-fields needs its own id (not the photo's id).
  id: randomBytes(12).toString('hex'),
  fields: {},
  relationTo: 'media',
  value: mediaId,
})

/**
 * The text with each picture where its caption paragraph was. The email caption is
 * the start of the full Substack caption (it lacks the photo credit), at least 30
 * letters long so a short line can never match by chance.
 */
export function placeImages<T extends Content>(
  content: T,
  images: CharnockImage[],
  mediaIds: Record<string, number>,
): { content: T; unplaced: string[] } {
  const children = [...content.root.children]
  const unplaced: string[] = []
  images.forEach((image, i) => {
    const id = mediaIds[image.name]
    if (id === undefined) return
    const full = normal(image.caption)
    const at = children.findIndex((n) => {
      if (n.type !== 'paragraph') return false
      const t = normal(textOf(n))
      return t.length >= 30 && full.startsWith(t)
    })
    if (at < 0) {
      if (i > 0) unplaced.push(image.name)
      return
    }
    if (i === 0) children.splice(at, 1)
    else children[at] = uploadNode(id)
  })
  return { content: { ...content, root: { ...content.root, children } }, unplaced }
}

export const hasPictures = (content: Content | null | undefined) =>
  Boolean(content?.root?.children?.some((n) => n.type === 'upload'))

const MIME: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }

/** On Vercel the disk is temporary: pictures only survive when the Blob store is connected. */
export const canStoreMedia = () => {
  const onVercel = Boolean(process.env.VERCEL || process.env.VERCEL_ENV || process.env.VERCEL_URL) || process.cwd().startsWith('/vercel/')
  return !onVercel || Boolean(process.env.BLOB_READ_WRITE_TOKEN)
}

async function bytesOf(image: CharnockImage, fetchImpl: typeof fetch): Promise<Buffer> {
  if (image.file) return fs.readFile(path.resolve(process.cwd(), image.file))
  if (!image.url) throw new Error(`Picture ${image.name} has neither a file nor a URL`)
  const res = await fetchImpl(image.url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; sspx-pinelands-importer)' } })
  if (!res.ok) throw new Error(`Picture ${image.url}: HTTP ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

/** Media ids by file name; uploads what the library does not have yet. */
export async function ensureMedia(
  payload: Payload,
  images: CharnockImage[],
  req?: PayloadRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<Record<string, number>> {
  const ids: Record<string, number> = {}
  for (const image of images) {
    const existing = await payload.find({ collection: 'media', where: { filename: { equals: image.name } }, limit: 1, depth: 0, req })
    if (existing.docs[0]) {
      ids[image.name] = existing.docs[0].id
      continue
    }
    const data = await bytesOf(image, fetchImpl)
    const mimetype = MIME[path.extname(image.name).toLowerCase()] ?? 'image/jpeg'
    const doc = await payload.create({
      collection: 'media',
      data: { alt: image.alt, caption: image.caption },
      file: { data, name: image.name, mimetype, size: data.length },
      req,
    })
    ids[image.name] = doc.id
  }
  return ids
}
