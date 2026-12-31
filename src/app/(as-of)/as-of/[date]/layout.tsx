// Preview only: the home page as it reads on a chosen date (see src/lib/as-of.ts).
// Its own root layout, so the header and footer get the same date as the page.

import type { Metadata } from 'next'

import { SiteDocument, siteMetadata, siteViewport } from '@/components/site/SiteDocument'

import { requireDay } from './day'

export const metadata: Metadata = { ...siteMetadata, robots: { index: false, follow: false } }
export const viewport = siteViewport

export default async function AsOfLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ date: string }>
}) {
  const day = await requireDay(params)
  return <SiteDocument clock={{ day, live: false }}>{children}</SiteDocument>
}
