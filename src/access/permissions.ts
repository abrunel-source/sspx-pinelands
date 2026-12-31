import type {
  Access,
  CollectionBeforeChangeHook,
  FieldAccess,
  GlobalBeforeChangeHook,
  GlobalBeforeOperationHook,
  PayloadRequest,
  Where,
} from 'payload'
import { Forbidden, NotFound } from 'payload'

import { type Action, type ResourceSlug, RESOURCES, permissionKey } from './resources'

type Grant = { granted: boolean; ownOnly: boolean }
type PermissionMap = Partial<Record<ResourceSlug, Partial<Record<Action, Grant>>>>

type RoleDoc = {
  id: number | string
  permissions?: Record<string, Partial<Record<Action | 'ownOnly', boolean | null>> | null> | null
}

type AuthUser = {
  id: number | string
  superAdmin?: boolean | null
  roles?: (number | string | RoleDoc)[] | null
}

const getUser = (req: PayloadRequest): AuthUser | null =>
  req.user && req.user.collection === 'users' ? (req.user as unknown as AuthUser) : null

export const isSuperAdmin = (req: PayloadRequest): boolean => Boolean(getUser(req)?.superAdmin)

export const getRoleIds = (user: AuthUser | null): (number | string)[] =>
  (user?.roles ?? []).map((role) => (typeof role === 'object' ? role.id : role))

/**
 * Merges every role assigned to the signed-in user into one permission map.
 * An action is granted if any role grants it. It is limited to the user's own
 * items only if every role that grants it is limited that way.
 * Cached on the request so a page full of access checks costs one query.
 */
export const getPermissions = async (req: PayloadRequest): Promise<PermissionMap> => {
  const user = getUser(req)
  if (!user) return {}

  const cacheKey = `permissions:${user.id}`
  const cached = req.context?.[cacheKey] as PermissionMap | undefined
  if (cached) return cached

  const roleIds = getRoleIds(user)
  let roles: RoleDoc[] = []
  if (roleIds.length) {
    const result = await req.payload.find({
      collection: 'roles',
      where: { id: { in: roleIds } },
      depth: 0,
      limit: 100,
      pagination: false,
      overrideAccess: true,
      req,
    })
    roles = result.docs as unknown as RoleDoc[]
  }

  const map: PermissionMap = {}
  for (const resource of RESOURCES) {
    const key = permissionKey(resource.slug)
    const entry: Partial<Record<Action, Grant>> = {}
    for (const action of resource.actions as readonly Action[]) {
      const granting = roles.filter((role) => role.permissions?.[key]?.[action])
      entry[action] = {
        granted: granting.length > 0,
        ownOnly:
          'supportsOwn' in resource && resource.supportsOwn
            ? granting.length > 0 && granting.every((role) => role.permissions?.[key]?.ownOnly)
            : false,
      }
    }
    map[resource.slug] = entry
  }

  if (req.context) req.context[cacheKey] = map
  return map
}

/** `true` (everything), `'own'` (only items the user created) or `false`. */
export const can = async (
  req: PayloadRequest,
  slug: ResourceSlug,
  action: Action,
): Promise<boolean | 'own'> => {
  const user = getUser(req)
  if (!user) return false
  if (user.superAdmin) return true
  const grant = (await getPermissions(req))[slug]?.[action]
  if (!grant?.granted) return false
  return grant.ownOnly ? 'own' : true
}

const ownWhere = (req: PayloadRequest): Where => ({
  createdBy: { equals: getUser(req)?.id },
})

const toAccessResult = (req: PayloadRequest, result: boolean | 'own') =>
  result === 'own' ? ownWhere(req) : result

type PublicRead = 'all' | 'published' | 'files' | 'none'

/**
 * Access control for a permissioned collection.
 * - Visitors (not signed in) get `publicRead`: everything, only published items,
 *   only uploaded files by their address (no listing or lookup), or nothing.
 * - Signed-in users get exactly what their roles allow. A user without "See"
 *   permission does not see the collection in the admin panel at all.
 */
export const collectionAccess = (slug: ResourceSlug, publicRead: PublicRead) => {
  const read: Access = async ({ req, isReadingStaticFile }) => {
    if (!req.user) {
      if (publicRead === 'all') return true
      if (publicRead === 'published') return { _status: { equals: 'published' } }
      // A query that matches every record, not `true`: Payload then loads the file's
      // record and hands it to the storage handler. With `true`, the Vercel Blob handler
      // looks the record up again as the visitor, is refused and answers 500.
      if (publicRead === 'files') return isReadingStaticFile ? { id: { exists: true } } : false
      return false
    }
    return toAccessResult(req, await can(req, slug, 'read'))
  }

  const action =
    (name: Action): Access =>
    async ({ req }) =>
      toAccessResult(req, await can(req, slug, name))

  return {
    read,
    readVersions: action('read'),
    create: action('create'),
    update: action('update'),
    delete: action('delete'),
  }
}

/**
 * Access control for a permissioned global.
 * - Visitors (not signed in) get `publicRead`. A global with drafts must say
 *   'published': Payload also applies that filter to the draft versions, so
 *   `?draft=true` cannot return one.
 * - Signed-in users need the "See" permission.
 */
export const globalAccess = (slug: ResourceSlug, publicRead: 'all' | 'published') => ({
  read: (async ({ req }) => {
    if (req.user) return Boolean(await can(req, slug, 'read'))
    return publicRead === 'all' ? true : { _status: { equals: 'published' } }
  }) as Access,
  readVersions: (async ({ req }) => Boolean(await can(req, slug, 'read'))) as Access,
  update: (async ({ req }) => Boolean(await can(req, slug, 'update'))) as Access,
})

/** Visitors asking the API for a global that is not published get 404, not an empty document. */
export const publishedOrNotFound =
  (slug: ResourceSlug): GlobalBeforeOperationHook =>
  async ({ args, operation, overrideAccess, req }) => {
    if (operation !== 'read' || overrideAccess || req.user) return args
    const doc = await req.payload.db.findGlobal({ slug, req, where: { _status: { equals: 'published' } } })
    if (!doc || !Object.keys(doc).length) throw new NotFound(req.t)
    return args
  }

const assertCanPublish = async (
  req: PayloadRequest,
  slug: ResourceSlug,
  data: Record<string, unknown> | undefined,
  originalDoc?: Record<string, unknown> | null,
) => {
  // Local API calls without a user (seed scripts, server actions) are trusted.
  if (!req.user) return
  if (data?._status !== 'published') return

  const allowed = await can(req, slug, 'publish')
  if (allowed === true) return
  if (allowed === 'own' && (!originalDoc || originalDoc.createdBy === req.user.id)) return

  throw new Forbidden(req.t)
}

/** Blocks publishing for users whose roles may only save drafts. */
export const enforceCollectionPublish =
  (slug: ResourceSlug): CollectionBeforeChangeHook =>
  async ({ req, data, originalDoc }) => {
    const createdBy =
      originalDoc && typeof originalDoc.createdBy === 'object' && originalDoc.createdBy
        ? (originalDoc.createdBy as { id: unknown }).id
        : originalDoc?.createdBy
    await assertCanPublish(req, slug, data, originalDoc ? { ...originalDoc, createdBy } : null)
    return data
  }

export const enforceGlobalPublish =
  (slug: ResourceSlug): GlobalBeforeChangeHook =>
  async ({ req, data }) => {
    await assertCanPublish(req, slug, data)
    return data
  }

export const superAdminFieldAccess: FieldAccess = ({ req }) => isSuperAdmin(req)

/**
 * A field that visitors never receive from the API. Server code reading through
 * the Local API (overrideAccess) still gets it.
 */
export const signedInFieldAccess: FieldAccess = ({ req }) => Boolean(getUser(req))
