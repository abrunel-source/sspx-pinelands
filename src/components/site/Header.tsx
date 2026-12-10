import Link from 'next/link'

import type { MassSchedule, SiteSetting } from '@/payload-types'
import { telHref } from '@/lib/format'
import { payfastEnabled } from '@/lib/payfast'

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

/** True until the end of the notice's last day, Cape Town time. */
const noticeCurrent = ({ notice, noticeUntil }: MassSchedule) => {
  if (!notice) return false
  if (!noticeUntil) return true
  const lastDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg' }).format(new Date(noticeUntil))
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg' }).format(new Date())
  return today <= lastDay
}

const noticeText = (schedule: MassSchedule) => {
  if (noticeCurrent(schedule)) return schedule.notice
  const mass = schedule.masses?.find((m) => m.highlight) ?? schedule.masses?.[0]
  if (!mass) return null
  const when = mass.day === 'Sunday' ? 'This Sunday' : `${mass.day}s`
  return `${when}: ${mass.description || 'Holy Mass'} at ${mass.time}${mass.note ? `, ${mass.note}` : ''}`
}

export const Header = ({ settings, schedule }: { settings: SiteSetting; schedule: MassSchedule }) => {
  const notice = noticeText(schedule)
  return (
    <>
      <div className="utility pat-navy on-dark">
        <div className="container">
          <span>
            <span className="ave" lang="la">
              Ave Maria
            </span>
            {notice && (
              <>
                <span className="sep" aria-hidden="true">
                  {' · '}
                </span>
                {notice}
              </>
            )}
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
