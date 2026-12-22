import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { CategoryNav, NewsList } from '@/components/site/NewsList'
import { Divider } from '@/components/site/Ornament'
import { CATEGORY_LABELS } from '@/lib/format'
import { getNavCategories, getPosts } from '@/lib/queries'
import type { Post } from '@/payload-types'

export const revalidate = false
export const dynamicParams = true

type Props = { params: Promise<{ category: string }> }

export function generateStaticParams() {
  return Object.keys(CATEGORY_LABELS).map((category) => ({ category }))
}

const isCategory = (value: string): value is NonNullable<Post['category']> => Object.hasOwn(CATEGORY_LABELS, value)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params
  if (!isCategory(category)) return {}
  return {
    title: CATEGORY_LABELS[category],
    description: `${CATEGORY_LABELS[category]}: news and reading from the Chapel of Our Lady of the Blessed Sacrament, SSPX Cape Town.`,
    alternates: { canonical: `/news/category/${category}` },
  }
}

export default async function NewsCategory({ params }: Props) {
  const { category } = await params
  if (!isCategory(category)) notFound()
  const [posts, categories] = await Promise.all([getPosts({ limit: 100, category }), getNavCategories()])

  return (
    <>
      <div className="page-head pat-navy rule-bottom on-dark">
        <div className="container">
          <p className="eyebrow">News &amp; Reading</p>
          <h1 className="display">{CATEGORY_LABELS[category]}</h1>
          <Divider light />
        </div>
      </div>
      <div className="container section">
        <CategoryNav current={category} categories={categories} />
        {posts.docs.length === 0 ? (
          <p className="lede">Nothing has been published in this category yet.</p>
        ) : (
          <NewsList posts={posts.docs} />
        )}
      </div>
    </>
  )
}
