// The public site's <html>: fonts, styles, header and footer. Shared by the
// normal root layout and the preview-only dated one.

import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { draftMode } from 'next/headers'

import { upcomingMasses } from '@/lib/masses'
import { getMassNoticeHref, getMassSchedule, getSiteSettings } from '@/lib/queries'
import { capeTownNoon, type MassClock } from '@/lib/rollover'
import { getServerSideURL } from '@/lib/url'

import { Footer } from './Footer'
import { Header } from './Header'
import { LivePreviewListener } from './LivePreviewListener'
import { PreviewBanner } from './PreviewBanner'

import '@/styles/global.css'
import '@/styles/society.css'

// Cinzel: inscriptional capitals for labels and buttons. Cormorant Garamond:
// headings. EB Garamond: body text. Served from src/fonts (SIL Open Font
// License) rather than fetched from Google Fonts at build time, which can fail.
const caps = localFont({
  src: [{ path: '../../fonts/cinzel.woff2', weight: '500 600', style: 'normal' }],
  variable: '--font-caps',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
})

const serif = localFont({
  src: [
    { path: '../../fonts/cormorant-garamond.woff2', weight: '500 600', style: 'normal' },
    { path: '../../fonts/cormorant-garamond-italic.woff2', weight: '500 600', style: 'italic' },
  ],
  variable: '--font-serif',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
})

const body = localFont({
  src: [
    { path: '../../fonts/eb-garamond.woff2', weight: '400 600', style: 'normal' },
    { path: '../../fonts/eb-garamond-italic.woff2', weight: '400 600', style: 'italic' },
  ],
  variable: '--font-body',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
})

export const siteMetadata: Metadata = {
  metadataBase: new URL(getServerSideURL()),
  title: {
    default: 'Our Lady of the Blessed Sacrament · SSPX Cape Town',
    template: '%s · SSPX Cape Town',
  },
  description:
    'The Traditional Latin Mass, offered every week at the Chapel of Our Lady of the Blessed Sacrament, Society of Saint Pius X, Pinelands, Cape Town.',
  icons: { icon: '/favicon.svg' },
  // Phone numbers are already links; stops Safari rewriting the page before React takes over.
  formatDetection: { telephone: false },
  openGraph: { type: 'website', locale: 'en_ZA', siteName: 'SSPX Cape Town' },
}

export const siteViewport: Viewport = { themeColor: '#16213A' }

export const SiteDocument = async ({
  clock,
  ribbon,
  children,
}: {
  clock: MassClock
  /** The announcement ribbon under the header, on the pages that carry it. */
  ribbon?: React.ReactNode
  children: React.ReactNode
}) => {
  const [{ isEnabled: preview }, settings, schedule, noticeHref] = await Promise.all([
    draftMode(),
    getSiteSettings(),
    getMassSchedule(),
    getMassNoticeHref(),
  ])
  // Past Masses are not sent to the browser at all.
  const upcoming = { ...schedule, masses: upcomingMasses(schedule.masses ?? [], capeTownNoon(clock.day)) }

  return (
    <html lang="en-ZA" className={`${caps.variable} ${serif.variable} ${body.variable}`}>
      <head>
        {/* Without JavaScript the Menu button cannot work, so show the menu open instead. */}
        <noscript
          dangerouslySetInnerHTML={{ __html: '<style>.nav-toggle{display:none!important}.main-nav{display:block!important}</style>' }}
        />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        {preview && (
          <>
            <PreviewBanner />
            <LivePreviewListener />
          </>
        )}
        <Header settings={settings} schedule={upcoming} clock={clock} />
        {ribbon}
        <main id="main">{children}</main>
        <Footer settings={settings} schedule={upcoming} clock={clock} noticeHref={noticeHref} />
      </body>
    </html>
  )
}
