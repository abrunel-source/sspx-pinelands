import { revalidatePath, revalidateTag } from 'next/cache'
import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  GlobalAfterChangeHook,
} from 'payload'

import { ALL_TAGS, TAGS } from '../lib/tags'

// Pages are rendered once and cached, and CMS reads are kept in the data cache
// under tags (src/lib/tags.ts). These hooks expire the tags and pages whenever
// published content changes, so edits show on the live site immediately and the
// database is not queried again until then.
// Saving a draft does not touch the cache; drafts are only seen in preview.

const safeRevalidate = (path: string, type?: 'layout' | 'page') => {
  try {
    revalidatePath(path, type)
  } catch {
    // Outside a Next.js request (seed script, migrations) there is no cache to clear.
  }
}

const safeExpireTags = (tags: readonly string[]) => {
  try {
    for (const tag of tags) revalidateTag(tag, { expire: 0 })
  } catch {
    // Outside a Next.js request (seed script, migrations) there is no cache to clear.
  }
}

/**
 * True when nothing visitors see has changed: a new draft, or a draft save, which
 * leaves the published document alone. Unpublishing also ends as a draft but is
 * not a draft save. previousDoc cannot tell the two apart: it is the latest
 * version, so a draft whenever an autosave sits on top of the published one.
 */
export const isDraftSave = (
  doc: { _status?: string | null },
  req: { query?: Record<string, unknown> },
  operation?: string,
): boolean => doc._status === 'draft' && (operation === 'create' || String(req.query?.draft) === 'true')

/** Every page shows the header, footer and Mass times, so refresh the whole site. */
export const revalidateGlobal =
  (tag: string): GlobalAfterChangeHook =>
  ({ doc, req }) => {
    // Globals without drafts have no _status: always refresh.
    if (!req.context.disableRevalidate && !isDraftSave(doc, req)) {
      safeExpireTags([tag])
      safeRevalidate('/', 'layout')
    }
    return doc
  }

export const revalidatePost: CollectionAfterChangeHook = ({ doc, previousDoc, req, operation }) => {
  if (req.context.disableRevalidate) return doc
  if (!isDraftSave(doc, req, operation)) {
    safeExpireTags([TAGS.posts])
    safeRevalidate('/')
    safeRevalidate('/news')
    safeRevalidate('/news/category/[category]', 'page')
    safeRevalidate(`/news/${doc.slug}`)
    safeRevalidate('/sitemap.xml')
    if (previousDoc?.slug && previousDoc.slug !== doc.slug) safeRevalidate(`/news/${previousDoc.slug}`)
  }
  return doc
}

export const revalidatePostDelete: CollectionAfterDeleteHook = ({ doc, req }) => {
  if (req.context.disableRevalidate) return doc
  safeExpireTags([TAGS.posts])
  safeRevalidate('/')
  safeRevalidate('/news')
  safeRevalidate('/news/category/[category]', 'page')
  safeRevalidate(`/news/${doc?.slug}`)
  safeRevalidate('/sitemap.xml')
  return doc
}

export const revalidateHome =
  (tag: string): CollectionAfterChangeHook =>
  ({ doc, req, operation }) => {
    // Collections without drafts (feasts) have no _status: always refresh.
    if (!req.context.disableRevalidate && !isDraftSave(doc, req, operation)) {
      safeExpireTags([tag])
      safeRevalidate('/')
    }
    return doc
  }

export const revalidateHomeDelete =
  (tag: string): CollectionAfterDeleteHook =>
  ({ doc, req }) => {
    if (!req.context.disableRevalidate) {
      safeExpireTags([tag])
      safeRevalidate('/')
    }
    return doc
  }

/** Uploaded images are embedded in cached content (alt text, URLs, sizes), so refresh it all. */
export const revalidateMedia: CollectionAfterChangeHook = ({ doc, req }) => {
  if (!req.context.disableRevalidate) {
    safeExpireTags(ALL_TAGS)
    safeRevalidate('/', 'layout')
  }
  return doc
}

export const revalidateMediaDelete: CollectionAfterDeleteHook = ({ doc, req }) => {
  if (!req.context.disableRevalidate) {
    safeExpireTags(ALL_TAGS)
    safeRevalidate('/', 'layout')
  }
  return doc
}
