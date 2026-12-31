import { AnnouncementRibbon } from '@/components/site/AnnouncementBanner'
import { HideOnHome } from '@/components/site/HideOnHome'
import { SiteDocument, siteMetadata, siteViewport } from '@/components/site/SiteDocument'
import { getAnnouncementBanner } from '@/lib/queries'
import { todayClock } from '@/lib/rollover'

export const metadata = siteMetadata
export const viewport = siteViewport

export default async function FrontendLayout({ children }: { children: React.ReactNode }) {
  const banner = await getAnnouncementBanner()

  return (
    <SiteDocument
      clock={todayClock()}
      ribbon={
        <HideOnHome>
          <AnnouncementRibbon banner={banner} />
        </HideOnHome>
      }
    >
      {children}
    </SiteDocument>
  )
}
