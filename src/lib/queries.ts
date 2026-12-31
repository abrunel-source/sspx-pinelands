import { unstable_cache } from 'next/cache'
import { draftMode } from 'next/headers'
import { cache } from 'react'

import type { AnnouncementBanner, Event, Feast, HomePage, MassSchedule, Post, SiteSetting } from '@/payload-types'

import { CATEGORY_LABELS, capeTownDay } from './format'
import { getPayloadClient } from './payload'
import { TAGS } from './tags'

// All reads go through the server-side Local API. Drafts are only returned
// while an authenticated editor has preview (draft) mode switched on.
//
// Published reads are kept in the Next.js data cache under a tag (see ./tags),
// so the database is only queried again after an editor saves that content
// (the Payload afterChange/afterDelete hooks call revalidateTag). Visitors and
// bots are served from the cache and never wake the database. Draft (preview)
// reads are never cached.

const isDraft = async () => (await draftMode()).isEnabled

const capeTownToday = () => capeTownDay(new Date())

const fetchSiteSettings = unstable_cache(
  async (): Promise<SiteSetting> => {
    const payload = await getPayloadClient()
    return payload.findGlobal({ slug: 'site-settings', depth: 0 })
  },
  ['site-settings'],
  { tags: [TAGS.siteSettings], revalidate: false },
)

export const getSiteSettings = cache(async (): Promise<SiteSetting> => fetchSiteSettings())

const fetchMassSchedule = async (draft: boolean): Promise<MassSchedule> => {
  const payload = await getPayloadClient()
  return payload.findGlobal({ slug: 'mass-schedule', depth: 0, draft })
}
const fetchMassSchedulePublished = unstable_cache(() => fetchMassSchedule(false), ['mass-schedule'], {
  tags: [TAGS.massSchedule],
  revalidate: false,
})

export const getMassSchedule = cache(async (): Promise<MassSchedule> =>
  (await isDraft()) ? fetchMassSchedule(true) : fetchMassSchedulePublished(),
)

const fetchHomePage = async (draft: boolean): Promise<HomePage> => {
  const payload = await getPayloadClient()
  return payload.findGlobal({ slug: 'home-page', depth: 1, draft })
}
const fetchHomePagePublished = unstable_cache(() => fetchHomePage(false), ['home-page'], {
  tags: [TAGS.homePage],
  revalidate: false,
})

export const getHomePage = cache(async (): Promise<HomePage> =>
  (await isDraft()) ? fetchHomePage(true) : fetchHomePagePublished(),
)

const fetchAnnouncementBanner = unstable_cache(
  async (): Promise<AnnouncementBanner> => {
    const payload = await getPayloadClient()
    return payload.findGlobal({ slug: 'announcement-banner', depth: 1 })
  },
  ['announcement-banner'],
  { tags: [TAGS.announcementBanner], revalidate: false },
)

export const getAnnouncementBanner = cache(async (): Promise<AnnouncementBanner> => fetchAnnouncementBanner())

const fetchNextEvent = async (draft: boolean): Promise<Event | null> => {
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: 'events',
    draft,
    depth: 0,
    limit: 1,
    sort: 'startsAt',
    where: {
      and: [
        { startsAt: { greater_than_equal: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString() } },
        ...(draft ? [] : [{ _status: { equals: 'published' } }]),
      ],
    },
  })
  return docs[0] ?? null
}
// "Next event" moves on with the clock, so the cache key carries the Cape Town date.
const fetchNextEventPublished = unstable_cache(
  (_day: string) => fetchNextEvent(false),
  ['next-event'],
  { tags: [TAGS.events], revalidate: false },
)

export const getNextEvent = cache(async (): Promise<Event | null> =>
  (await isDraft()) ? fetchNextEvent(true) : fetchNextEventPublished(capeTownToday()),
)

const fetchPosts = unstable_cache(
  async (limit: number, page: number, category?: Post['category']) => {
    const payload = await getPayloadClient()
    return payload.find({
      collection: 'posts',
      depth: 1,
      limit,
      page,
      sort: '-publishedAt',
      where: category
        ? { and: [{ _status: { equals: 'published' } }, { category: { equals: category } }] }
        : { _status: { equals: 'published' } },
      select: {
        title: true,
        slug: true,
        excerpt: true,
        publishedAt: true,
        category: true,
        author: true,
        coverImage: true,
      },
    })
  },
  ['posts'],
  { tags: [TAGS.posts], revalidate: false },
)

export const getPosts = cache(
  async ({ limit = 12, page = 1, category }: { limit?: number; page?: number; category?: Post['category'] } = {}) =>
    fetchPosts(limit, page, category),
)

/** Categories that are only offered while they have published posts. */
const HIDDEN_WHEN_EMPTY = ['liturgical-year'] as const

const fetchNavCategories = unstable_cache(
  async (): Promise<string[]> => {
    const payload = await getPayloadClient()
    const hidden: string[] = []
    for (const category of HIDDEN_WHEN_EMPTY) {
      const { totalDocs } = await payload.count({
        collection: 'posts',
        where: { and: [{ _status: { equals: 'published' } }, { category: { equals: category } }] },
      })
      if (totalDocs === 0) hidden.push(category)
    }
    return Object.keys(CATEGORY_LABELS).filter((c) => !hidden.includes(c))
  },
  ['nav-categories'],
  { tags: [TAGS.posts], revalidate: false },
)

/** The categories to list in the news navigation: all, minus the empty hidden-when-empty ones. */
export const getNavCategories = cache(async (): Promise<string[]> => fetchNavCategories())

// The chapel's own sheets are posted as "Chapel notices and Mass times: …".
const fetchLatestNoticeSlug = unstable_cache(
  async (): Promise<string | null> => {
    const payload = await getPayloadClient()
    const { docs } = await payload.find({
      collection: 'posts',
      depth: 0,
      limit: 1,
      sort: '-publishedAt',
      where: { and: [{ _status: { equals: 'published' } }, { title: { contains: 'chapel notice' } }] },
      select: { slug: true },
    })
    return docs[0]?.slug ?? null
  },
  ['latest-chapel-notice'],
  { tags: [TAGS.posts], revalidate: false },
)

/** Where to send visitors while no Mass times are listed: the latest chapel notice, else the News. */
export const getMassNoticeHref = cache(async (): Promise<string> => {
  const slug = await fetchLatestNoticeSlug()
  return slug ? `/news/${slug}` : '/news'
})

const fetchPostBySlug = async (slug: string, draft: boolean): Promise<Post | null> => {
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: 'posts',
    draft,
    depth: 2,
    limit: 1,
    where: {
      and: [{ slug: { equals: slug } }, ...(draft ? [] : [{ _status: { equals: 'published' } }])],
    },
  })
  return docs[0] ?? null
}
const fetchPostBySlugPublished = unstable_cache((slug: string) => fetchPostBySlug(slug, false), ['post-by-slug'], {
  tags: [TAGS.posts],
  revalidate: false,
})

export const getPostBySlug = cache(async (slug: string): Promise<Post | null> =>
  (await isDraft()) ? fetchPostBySlug(slug, true) : fetchPostBySlugPublished(slug),
)

/** The next feasts from today (Cape Town time) for "Feasts in the coming days". */
const fetchUpcomingFeasts = unstable_cache(
  async (limit: number, today: string): Promise<Feast[]> => {
    const payload = await getPayloadClient()
    const { docs } = await payload.find({
      collection: 'feasts',
      depth: 0,
      limit,
      sort: 'date',
      where: { date: { greater_than_equal: `${today}T00:00:00+02:00` } },
    })
    return docs
  },
  ['upcoming-feasts'],
  { tags: [TAGS.feasts], revalidate: false },
)

export const getUpcomingFeasts = cache(async (limit = 4): Promise<Feast[]> =>
  fetchUpcomingFeasts(limit, capeTownToday()),
)
