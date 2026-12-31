import { unstable_cache } from 'next/cache'
import { draftMode, headers } from 'next/headers'
import { cache } from 'react'

import type {
  AnnouncementBanner,
  Event,
  Feast,
  HomePage,
  MassSchedule,
  Post,
  SaintAndrewSociety,
  SiteSetting,
} from '@/payload-types'

import type { ResourceSlug } from '../access/resources'
import { CATEGORY_LABELS, capeTownDay } from './format'
import { getPayloadClient } from './payload'
import { draftGlobal, draftViewer, nextEvent, postBySlug, publishedGlobal } from './reads'
import { TAGS } from './tags'

// All reads go through the server-side Local API. Drafts are only returned in
// preview (draft) mode, to an editor who is still signed in and whose role may
// see that content: preview mode alone is not proof, so it is checked again on
// every render (./reads). Everyone else gets published content or nothing.
//
// Published reads are kept in the Next.js data cache under a tag (see ./tags),
// so the database is only queried again after an editor saves that content
// (the Payload afterChange/afterDelete hooks call revalidateTag). Visitors and
// bots are served from the cache and never wake the database. Draft (preview)
// reads are never cached.

/** The editor who may see drafts of `slug` on this request, or null. */
const viewerFor = cache(async (slug: ResourceSlug) => {
  if (!(await draftMode()).isEnabled) return null
  return draftViewer(await getPayloadClient(), await headers(), slug)
})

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

const fetchMassSchedulePublished = unstable_cache(
  async () => publishedGlobal(await getPayloadClient(), 'mass-schedule', 0),
  ['mass-schedule'],
  { tags: [TAGS.massSchedule], revalidate: false },
)

/** Every page shows the Mass times, so an unpublished schedule is an empty one, not a 404. */
export const getMassSchedule = cache(async (): Promise<MassSchedule> => {
  const viewer = await viewerFor('mass-schedule')
  const schedule = viewer
    ? await draftGlobal(await getPayloadClient(), 'mass-schedule', 0, viewer)
    : await fetchMassSchedulePublished()
  return schedule ?? ({ id: 0, masses: [] } as MassSchedule)
})

const fetchHomePagePublished = unstable_cache(
  async () => publishedGlobal(await getPayloadClient(), 'home-page', 1),
  ['home-page'],
  { tags: [TAGS.homePage], revalidate: false },
)

export const getHomePage = cache(async (): Promise<HomePage | null> => {
  const viewer = await viewerFor('home-page')
  return viewer ? draftGlobal(await getPayloadClient(), 'home-page', 1, viewer) : fetchHomePagePublished()
})

// Vercel keeps the data cache across deployments and a migration does not
// revalidate it: change the second key part when a migration rewrites content.
const fetchSaintAndrewSocietyPublished = unstable_cache(
  async () => publishedGlobal(await getPayloadClient(), 'saint-andrew-society', 1),
  ['saint-andrew-society', '20261231-whatsapp'],
  { tags: [TAGS.saintAndrewSociety], revalidate: false },
)

export const getSaintAndrewSociety = cache(async (): Promise<SaintAndrewSociety | null> => {
  const viewer = await viewerFor('saint-andrew-society')
  return viewer
    ? draftGlobal(await getPayloadClient(), 'saint-andrew-society', 1, viewer)
    : fetchSaintAndrewSocietyPublished()
})

const fetchAnnouncementBanner = unstable_cache(
  async (): Promise<AnnouncementBanner> => {
    const payload = await getPayloadClient()
    return payload.findGlobal({ slug: 'announcement-banner', depth: 1 })
  },
  ['announcement-banner'],
  { tags: [TAGS.announcementBanner], revalidate: false },
)

export const getAnnouncementBanner = cache(async (): Promise<AnnouncementBanner> => fetchAnnouncementBanner())

// "Next event" moves on with the clock, so the cache key carries the Cape Town date.
const fetchNextEventPublished = unstable_cache(
  async (_day: string) => nextEvent(await getPayloadClient(), null),
  ['next-event'],
  { tags: [TAGS.events], revalidate: false },
)

export const getNextEvent = cache(async (): Promise<Event | null> => {
  const viewer = await viewerFor('events')
  return viewer ? nextEvent(await getPayloadClient(), viewer) : fetchNextEventPublished(capeTownToday())
})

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

const fetchPostBySlugPublished = unstable_cache(
  async (slug: string) => postBySlug(await getPayloadClient(), slug, null),
  ['post-by-slug'],
  { tags: [TAGS.posts], revalidate: false },
)

export const getPostBySlug = cache(async (slug: string): Promise<Post | null> => {
  const viewer = await viewerFor('posts')
  return viewer ? postBySlug(await getPayloadClient(), slug, viewer) : fetchPostBySlugPublished(slug)
})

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
