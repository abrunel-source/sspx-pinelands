// The Mass schedule as a compact agenda: one row per day, grouped by week.

import Link from 'next/link'

import { type AgendaDay, type AgendaGroup, dayAndMonth } from '@/lib/masses'

/** Shown wherever Mass times would be, while none are published for the days ahead. */
export const MassTimesPending = () => (
  <p className="mass-pending">
    Mass times for the coming days will be posted under <Link href="/news">News</Link>.
  </p>
)

const DateBadge = ({ day }: { day: AgendaDay }) => {
  const short = day.weekday.slice(0, 3)
  if (!day.date) {
    return (
      <span className="agenda-date is-weekly">
        <span aria-hidden="true" className="agenda-date-day">{short}</span>
        <span className="visually-hidden">{day.weekday}</span>
      </span>
    )
  }
  const { day: number, month, monthName } = dayAndMonth(day.date)
  return (
    <time className="agenda-date" dateTime={day.date}>
      <span aria-hidden="true" className="agenda-date-small">{short}</span>
      <span aria-hidden="true" className="agenda-date-day">{number}</span>
      <span aria-hidden="true" className="agenda-date-small">{month}</span>
      <span className="visually-hidden">{`${day.weekday} ${number} ${monthName}`}</span>
    </time>
  )
}

export const MassAgenda = ({ groups }: { groups: AgendaGroup[] }) => {
  if (!groups.length) return <MassTimesPending />
  return (
    <div className="agenda">
      {groups.map((group) => (
        <div key={group.key} className="agenda-week">
          <h3 className="agenda-week-title">{group.heading}</h3>
          <ol className="agenda-days">
            {group.days.map((day) => (
              <li key={day.key} className={`agenda-day${day.accent ? ' is-accent' : ''}`}>
                <DateBadge day={day} />
                <ul className="agenda-masses">
                  {day.masses.map((mass) => (
                    <li key={mass.key}>
                      <span className="agenda-time">{mass.time}</span>
                      <span className="agenda-what">
                        <span className="agenda-type">{mass.type}</span>
                        {mass.feast && <span className="agenda-feast">{mass.feast}</span>}
                        {mass.notes && <span className="agenda-notes">{mass.notes}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  )
}
