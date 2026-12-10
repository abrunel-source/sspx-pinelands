/**
 * Creates one Liturgical Year post from parsed HTML, skipping it when the slug
 * already exists. Shared by the weekly import script, the content migration and
 * the picture step of the deploy, so a re-run never makes a duplicate and never
 * touches what an editor changed.
 *
 * A post that exists but has no cover picture and no meta text yet gets them (its
 * words are never rewritten, only the caption paragraphs become pictures).
 */
import { convertHTMLToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { JSDOM } from 'jsdom'
import type { Payload, PayloadRequest } from 'payload'

import type { CharnockPost } from './charnock'
import { canStoreMedia, ensureMedia, placeImages } from './charnock-images'

type Result = { slug: string; created: boolean; updated?: boolean; pictures?: number; unplaced?: string[] }

const inRange = (s: string | null | undefined, min: number, max: number) => Boolean(s) && s!.length >= min && s!.length <= max

export async function createCharnockPosts(
  payload: Payload,
  posts: CharnockPost[],
  req?: PayloadRequest,
): Promise<Result[]> {
  const editorConfig = await editorConfigFactory.default({ config: payload.config })
  const results: Result[] = []

  for (const post of posts) {
    const images = post.images ?? []
    const storeable = images.length > 0 && canStoreMedia()
    const found = await payload.find({ collection: 'posts', where: { slug: { equals: post.slug } }, limit: 1, depth: 0, req })
    const existing = found.docs[0]

    if (existing) {
      const patch: Record<string, unknown> = {}
      let pictures = 0
      let unplaced: string[] = []
      if (storeable && !existing.coverImage) {
        const ids = await ensureMedia(payload, images, req)
        const placed = placeImages(existing.content as never, images, ids)
        patch.content = placed.content
        patch.coverImage = ids[images[0].name]
        pictures = images.length
        unplaced = placed.unplaced
      }
      const meta = {
        ...existing.meta,
        ...(post.metaTitle && !inRange(existing.meta?.title, 1, 60) ? { title: post.metaTitle } : {}),
        ...(post.metaDescription && !inRange(existing.meta?.description, 120, 160) ? { description: post.metaDescription } : {}),
      }
      if (meta.title !== existing.meta?.title || meta.description !== existing.meta?.description) patch.meta = meta
      if (Object.keys(patch).length) {
        await payload.update({ collection: 'posts', id: existing.id, data: patch, context: { disableRevalidate: true }, req })
      }
      results.push({ slug: post.slug, created: false, updated: Object.keys(patch).length > 0, pictures, unplaced })
      continue
    }

    let content = convertHTMLToLexical({ editorConfig, html: post.html, JSDOM }) as never
    let coverImage: number | undefined
    let unplaced: string[] = []
    if (storeable) {
      const ids = await ensureMedia(payload, images, req)
      const placed = placeImages(content, images, ids)
      content = placed.content as never
      unplaced = placed.unplaced
      coverImage = ids[images[0].name]
    }
    await payload.create({
      collection: 'posts',
      data: {
        title: post.title,
        slug: post.slug,
        generateSlug: false,
        excerpt: post.excerpt,
        category: post.category,
        author: post.author,
        publishedAt: post.publishedAt,
        content,
        coverImage,
        meta: { title: post.metaTitle, description: post.metaDescription },
        _status: 'published',
      },
      context: { disableRevalidate: true },
      req,
    })
    results.push({ slug: post.slug, created: true, pictures: coverImage ? images.length : 0, unplaced })
  }
  return results
}
