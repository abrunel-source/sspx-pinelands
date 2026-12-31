'use client'

// Every place that lists Mass times, redrawn in the browser when the Cape Town
// day turns over, so a cached page never shows yesterday's Masses.

import { useEffect, useState } from 'react'

import { groupMasses } from '@/lib/format'
import { buildAgenda, type MassRow, noticeText, upcomingMasses } from '@/lib/masses'
import { capeTownNoon, type MassClock, watchDay } from '@/lib/rollover'
import type { MassSchedule } from '@/payload-types'

import { MassAgenda, MassTimesPending } from './MassAgenda'
import { ScrollHint } from './ScrollHint'

type Props = { rows: MassRow[]; clock: MassClock; noticeHref: string }

const useMassNow = ({ day, live }: MassClock) => {
  // Starts on the rendered day, so the first client render matches the server's.
  const [seen, setSeen] = useState(day)
  useEffect(() => (live ? watchDay(day, setSeen, document, window) : undefined), [day, live])
  return capeTownNoon(live && seen > day ? seen : day)
}

export const LiveAgenda = ({ rows, clock, noticeHref }: Props) => (
  <MassAgenda groups={buildAgenda(rows, useMassNow(clock))} noticeHref={noticeHref} />
)

export const LiveHeroMasses = ({ rows, clock, noticeHref }: Props) => {
  const now = useMassNow(clock)
  const masses = upcomingMasses(rows, now)
  if (!masses.length) return <MassTimesPending noticeHref={noticeHref} />
  const count = masses.length === 1 ? '1 Mass' : `all ${masses.length} Masses`
  return (
    // Keyed by day so the scroll hint is measured again when rows drop off.
    <ScrollHint key={now.getTime()} label={`Holy Mass this week, ${count}`} hint={`Scroll for ${count}`}>
      <ul className="schedule-list">
        {groupMasses(masses).map((g) => (
          <li key={g.key}>
            <span className="when">
              <span className="day">{g.day}</span>
              {g.date && <span className="date">{g.date}</span>}
            </span>
            <span className="times">
              {g.items.map((it) => (
                <span key={it.key} className="slot">
                  <span className="time">{it.time}</span>
                  {it.label && <span className="what">{it.label}</span>}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </ScrollHint>
  )
}

export const LiveFooterMasses = ({ rows, clock, noticeHref }: Props) => {
  const groups = groupMasses(upcomingMasses(rows, useMassNow(clock)))
  if (!groups.length) return <MassTimesPending noticeHref={noticeHref} />
  return (
    <ul>
      {groups.map((g) => (
        <li key={g.key}>
          <span className="when">
            {g.day}
            {g.date && ` ${g.date}`}
          </span>
          <span className="what">{g.items.map((it) => `${it.time}${it.label ? ` ${it.label}` : ''}`).join(', ')}</span>
        </li>
      ))}
    </ul>
  )
}

/** The notice after "Ave Maria" in the bar above the header; nothing when there is none. */
export const LiveNotice = ({
  schedule,
  clock,
}: {
  schedule: Pick<MassSchedule, 'notice' | 'noticeUntil' | 'masses'>
  clock: MassClock
}) => {
  const notice = noticeText(schedule, useMassNow(clock))
  if (!notice) return null
  return (
    <>
      <span className="sep" aria-hidden="true">
        {' · '}
      </span>
      {notice}
    </>
  )
}
