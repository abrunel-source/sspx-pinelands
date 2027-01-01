// Cache tags for CMS reads. Queries tag their data with these; the Payload
// hooks in src/hooks/revalidate.ts expire them when an editor saves.
export const TAGS = {
  siteSettings: 'cms:site-settings',
  massSchedule: 'cms:mass-schedule',
  homePage: 'cms:home-page',
  saintAndrewSociety: 'cms:saint-andrew-society',
  announcementBanner: 'cms:announcement-banner',
  events: 'cms:events',
  feasts: 'cms:feasts',
  posts: 'cms:posts',
} as const

export const ALL_TAGS = Object.values(TAGS)

/**
 * The key of a published read in the Next.js data cache. Vercel keeps that cache
 * across deployments, and what writes to the database during a build (migrations,
 * the seed, the sync) cannot revalidate it. So the key carries the deployment: a
 * new one never reads what an older one stored.
 */
export const cacheKey = (name: string, env: Record<string, string | undefined> = process.env): string[] => [
  name,
  env.VERCEL_DEPLOYMENT_ID || env.VERCEL_URL || 'local',
]
