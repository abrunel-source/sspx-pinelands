import Link from 'next/link'

import type { MassSchedule, SiteSetting } from '@/payload-types'
import { telHref } from '@/lib/format'
import { payfastEnabled } from '@/lib/payfast'
import type { MassClock } from '@/lib/rollover'

import { LiveNotice } from './LiveMasses'
import { NavToggle } from './NavToggle'

/** Opens the giving window once PayFast is connected; otherwise scrolls to the Give section. */
const giveHref = () => (payfastEnabled() ? '/#donate' : '/#give')

export const NAV = [
  { href: '/#mass', label: 'Mass' },
  { href: '/#calendar', label: 'Feasts' },
  { href: '/#visit', label: 'Visit' },
  { href: '/#listen', label: 'Sermons' },
  { href: '/#community', label: 'Community' },
  { href: '/#school', label: 'School' },
  { href: '/news', label: 'News' },
  { href: '/#contact', label: 'Contact' },
]

export const Header = ({
  settings,
  schedule,
  clock,
}: {
  settings: SiteSetting
  schedule: MassSchedule
  clock: MassClock
}) => {
  const { notice, noticeUntil, masses } = schedule
  return (
    <>
      <div className="utility pat-navy on-dark">
        <div className="container">
          <span>
            <span className="ave" lang="la">
              Ave Maria
            </span>
            <LiveNotice schedule={{ notice, noticeUntil, masses }} clock={clock} />
          </span>
          <span className="utility-links">
            <a href={telHref(settings.phone)}>{settings.phone}</a>
            <a href={`mailto:${settings.email}`}>{settings.email}</a>
          </span>
        </div>
      </div>
      <header className="site-header rule-bottom">
        <div className="container">
          <Link href="/" className="brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/fsspx-wordmark.svg" alt="FSSPX, Society of Saint Pius X" width={230} height={20} />
            <span>Our Lady of the Blessed Sacrament · Cape Town</span>
          </Link>
          <NavToggle>
            <ul>
              {NAV.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>{item.label}</Link>
                </li>
              ))}
              <li>
                <Link href={giveHref()} className="nav-give">
                  Give
                </Link>
              </li>
            </ul>
          </NavToggle>
        </div>
      </header>
    </>
  )
}
