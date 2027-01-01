import type { MetadataRoute } from 'next'
import { unstable_cache } from 'next/cache'

import { getPayloadClient } from '@/lib/payload'
import { TAGS, cacheKey } from '@/lib/tags'
import { getServerSideURL } from '@/lib/url'

// Cached indefinitely; refreshed only when a post is published or deleted (src/hooks/revalidate.ts).
export const revalidate = false

const getPublishedSlugs = unstable_cache(
  async () => {
    const payload = await getPayloadClient()
    const { docs } = await payload.find({
      collection: 'posts',
      where: { _status: { equals: 'published' } },
      select: { slug: true, updatedAt: true },
      limit: 1000,
      pagination: false,
    })
    return docs.map((d) => ({ slug: d.slug, updatedAt: d.updatedAt }))
  },
  cacheKey('sitemap-posts'),
  { tags: [TAGS.posts], revalidate: false },
)

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getServerSideURL()
  const entries: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/saint-andrew-society`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${base}/news`, changeFrequency: 'weekly', priority: 0.7 },
  ]
  try {
    for (const post of await getPublishedSlugs()) {
      entries.push({ url: `${base}/news/${post.slug}`, lastModified: post.updatedAt, priority: 0.6 })
    }
  } catch {
    // Database unavailable: return the static pages only.
  }
  return entries
}
