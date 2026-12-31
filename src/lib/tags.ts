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
