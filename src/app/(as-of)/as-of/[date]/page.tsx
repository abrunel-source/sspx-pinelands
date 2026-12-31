import { HomePageView } from '@/components/site/HomePageView'

import { requireDay } from './day'

export default async function AsOfHomePage({ params }: { params: Promise<{ date: string }> }) {
  const day = await requireDay(params)
  return <HomePageView clock={{ day, live: false }} />
}
