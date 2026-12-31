import type { Metadata } from 'next'

import { HomePageView } from '@/components/site/HomePageView'
import { getHomePage } from '@/lib/queries'
import { todayClock } from '@/lib/rollover'

// Cached indefinitely: refreshed only when an editor publishes (src/hooks/revalidate.ts) and daily by
// /cron/daily and /cron/rollover, so visitors and bots do not wake the database.
export const revalidate = false

export async function generateMetadata(): Promise<Metadata> {
  const home = await getHomePage()
  const image = home?.meta?.image && typeof home.meta.image === 'object' ? home.meta.image : null
  return {
    title: home?.meta?.title ? { absolute: home.meta.title } : undefined,
    description: home?.meta?.description || undefined,
    alternates: { canonical: '/' },
    openGraph: image?.url ? { images: [{ url: image.url }] } : undefined,
  }
}

export default function HomePage() {
  return <HomePageView clock={todayClock()} />
}
