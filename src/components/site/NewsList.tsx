import Link from 'next/link'

import { MediaImage } from '@/components/site/MediaImage'
import { CATEGORY_LABELS, formatDate } from '@/lib/format'
import type { Post } from '@/payload-types'

type Item = Pick<Post, 'id' | 'title' | 'slug' | 'excerpt' | 'publishedAt' | 'category' | 'coverImage'>

/** "All" and one link per category, the current one marked. */
export function CategoryNav({ current, categories }: { current?: string; categories: string[] }) {
  return (
    <nav className="category-nav" aria-label="News categories">
      <ul>
        <li>
          <Link href="/news" aria-current={current ? undefined : 'page'}>
            All
          </Link>
        </li>
        {categories.map((value) => (
          <li key={value}>
            <Link href={`/news/category/${value}`} aria-current={current === value ? 'page' : undefined}>
              {CATEGORY_LABELS[value]}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export function NewsList({ posts }: { posts: Item[] }) {
  return (
    <ul className="news-list">
      {posts.map((post) => (
        <li key={post.id}>
          <article className="news-feature">
            {post.coverImage && typeof post.coverImage === 'object' && (
              <MediaImage media={post.coverImage} sizes="(max-width: 560px) 100vw, 220px" alt="" />
            )}
            <div className="body">
              <span className="news-meta">
                {formatDate(post.publishedAt)}
                {post.category ? (
                  <>
                    {' · '}
                    <Link href={`/news/category/${post.category}`}>{CATEGORY_LABELS[post.category]}</Link>
                  </>
                ) : null}
              </span>
              <h2 className="news-title">
                <Link href={`/news/${post.slug}`}>{post.title}</Link>
              </h2>
              {post.excerpt && <p>{post.excerpt}</p>}
              <Link href={`/news/${post.slug}`} className="text-link">
                Read the article<span className="visually-hidden">: {post.title}</span>
              </Link>
            </div>
          </article>
        </li>
      ))}
    </ul>
  )
}
