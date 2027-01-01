// What the website may show: published content to everyone, drafts only to a
// signed-in CMS user whose role may see that content. No Next.js imports, so
// the rules are tested directly (tests/drafts.ts). src/lib/queries.ts adds
// preview mode and caching.
import { createLocalReq, type DataFromGlobalSlug, type Payload, type TypedUser } from 'payload'

import type { Event, Post } from '@/payload-types'

import { can } from '../access/permissions'
import type { ResourceSlug } from '../access/resources'

type DraftGlobal = 'home-page' | 'mass-schedule' | 'saint-andrew-society'

/**
 * The signed-in CMS user, if their role may see `slug`. Null for everyone else,
 * and whenever that cannot be checked: they get published content.
 */
export const draftViewer = async (payload: Payload, headers: Headers, slug: ResourceSlug): Promise<TypedUser | null> => {
  try {
    const { user } = await payload.auth({ headers })
    if (!user || user.collection !== 'users') return null
    return (await can(await createLocalReq({ user }, payload), slug, 'read')) ? user : null
  } catch (err) {
    payload.logger.error({ err }, 'Could not verify the editor for a draft')
    return null
  }
}

/** A global as visitors see it: null unless it is published. */
export const publishedGlobal = async <S extends DraftGlobal>(
  payload: Payload,
  slug: S,
  depth: number,
): Promise<DataFromGlobalSlug<S> | null> => {
  const doc = (await payload.findGlobal({ slug, depth })) as unknown as DataFromGlobalSlug<S> & { _status?: string | null }
  return doc._status === 'published' ? doc : null
}

/** The latest draft of a global, read as `user` so that their role applies. */
export const draftGlobal = async <S extends DraftGlobal>(
  payload: Payload,
  slug: S,
  depth: number,
  user: TypedUser,
): Promise<DataFromGlobalSlug<S>> =>
  (await payload.findGlobal({ slug, depth, draft: true, overrideAccess: false, user })) as unknown as DataFromGlobalSlug<S>

/** The next event from six hours ago. With a `user`, their drafts count too. */
export const nextEvent = async (payload: Payload, user: TypedUser | null): Promise<Event | null> => {
  const upcoming = { startsAt: { greater_than_equal: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString() } }
  const { docs } = await payload.find({
    collection: 'events',
    depth: 0,
    limit: 1,
    sort: 'startsAt',
    ...(user
      ? { draft: true, overrideAccess: false, user, where: upcoming }
      : { where: { and: [upcoming, { _status: { equals: 'published' } }] } }),
  })
  return docs[0] ?? null
}

/** A news post by its address. With a `user`, the latest draft they may see, else the published post. */
export const postBySlug = async (payload: Payload, slug: string, user: TypedUser | null): Promise<Post | null> => {
  const query = { collection: 'posts' as const, depth: 2, limit: 1 }
  if (user) {
    const { docs } = await payload.find({
      ...query,
      draft: true,
      overrideAccess: false,
      user,
      where: { slug: { equals: slug } },
    })
    if (docs[0]) return docs[0]
  }
  const { docs } = await payload.find({
    ...query,
    where: { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] },
  })
  return docs[0] ?? null
}
