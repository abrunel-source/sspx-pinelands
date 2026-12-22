import type { Metadata } from 'next'

import { CategoryNav, NewsList } from '@/components/site/NewsList'
import { Divider } from '@/components/site/Ornament'
import { getNavCategories, getPosts } from '@/lib/queries'

// Cached indefinitely; refreshed only when a post is published or deleted (src/hooks/revalidate.ts).
export const revalidate = false

export const metadata: Metadata = {
  title: 'News & reading',
  description: 'Announcements, reading and parish news from the Chapel of Our Lady of the Blessed Sacrament, SSPX Cape Town.',
  alternates: { canonical: '/news' },
}

export default async function NewsIndex() {
  const [posts, categories] = await Promise.all([getPosts({ limit: 50 }), getNavCategories()])

  return (
    <>
      <div className="page-head pat-navy rule-bottom on-dark">
        <div className="container">
          <p className="eyebrow">News &amp; Reading</p>
          <h1 className="display">From the chapel</h1>
          <Divider light />
          <p className="lede">Announcements, reading and parish news.</p>
        </div>
      </div>
      <div className="container section">
        <CategoryNav categories={categories} />
        {posts.docs.length === 0 ? (
          <p className="lede">No news has been published yet.</p>
        ) : (
          <NewsList posts={posts.docs} />
        )}
      </div>
    </>
  )
}
