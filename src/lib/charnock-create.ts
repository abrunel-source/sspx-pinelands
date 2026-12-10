/**
 * Creates one Liturgical Year post from parsed HTML, skipping it when the slug
 * already exists. Shared by the weekly import script and the content migration,
 * so a re-run never makes a duplicate and never touches what an editor changed.
 */
import { convertHTMLToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { JSDOM } from 'jsdom'
import type { Payload, PayloadRequest } from 'payload'

import type { CharnockPost } from './charnock'

export async function createCharnockPosts(
  payload: Payload,
  posts: CharnockPost[],
  req?: PayloadRequest,
): Promise<{ slug: string; created: boolean }[]> {
  const editorConfig = await editorConfigFactory.default({ config: payload.config })
  const results: { slug: string; created: boolean }[] = []

  for (const post of posts) {
    const { totalDocs } = await payload.count({ collection: 'posts', where: { slug: { equals: post.slug } }, req })
    if (totalDocs) {
      results.push({ slug: post.slug, created: false })
      continue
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
        content: convertHTMLToLexical({ editorConfig, html: post.html, JSDOM }),
        _status: 'published',
      },
      context: { disableRevalidate: true },
      req,
    })
    results.push({ slug: post.slug, created: true })
  }
  return results
}
