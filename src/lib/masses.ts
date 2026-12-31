// Which Masses are still to come, and how they are laid out in the schedule.
//
// A one-off Mass carries its date at the start of the description ("24 Dec: Low
// Mass"); a row without one is a weekly time. "Today" is always the Cape Town
// calendar day of the `now` passed in (see ./rollover).

import type { MassSchedule } from '../payload-types'

import { capeTownDay, splitDatePrefix } from './format'

export type MassRow = NonNullable<MassSchedule['masses']>[number]

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const DAY_MS = 24 * 60 * 60 * 1000

/** Calendar days are handled as "2026-12-31" read at midnight UTC, so no time zone shifts them. */
const utc = (isoDay: string) => new Date(`${isoDay}T00:00:00Z`)
const isoDay = (date: Date) => date.toISOString().slice(0, 10)

/**
 * The date of a "D Mon" row, or null for a weekly time. The description has no
 * year, so take the one (last, this or next) in which the date falls on the
 * row's weekday, nearest to today. If none does, take the nearest.
 */
export const massDate = (row: Pick<MassRow, 'day' | 'description'>, now = new Date()): string | null => {
  const [dayOfMonth, word] = splitDatePrefix(row.description).date.split(' ')
  if (!word) return null
  const month = MONTHS.findIndex((m) => m.toLowerCase().startsWith(word.toLowerCase()))
  if (month < 0) return null

  const today = utc(capeTownDay(now))
  const year = today.getUTCFullYear()
  const candidates = [year - 1, year, year + 1]
    .map((y) => new Date(Date.UTC(y, month, Number(dayOfMonth))))
    // "31 Feb" rolls over into March: not a date.
    .filter((c) => c.getUTCMonth() === month)
  const onWeekday = candidates.filter((c) => WEEKDAYS[c.getUTCDay()] === row.day)
  const distance = (c: Date) => Math.abs(c.getTime() - today.getTime())
  const [nearest] = (onWeekday.length ? onWeekday : candidates).sort((a, b) => distance(a) - distance(b))
  return nearest ? isoDay(nearest) : null
}

/**
 * Drops dated Masses before today. Dated Masses come first, in date order (the
 * editor's order within a day); weekly times follow as entered.
 */
export const upcomingMasses = <T extends Pick<MassRow, 'day' | 'description'>>(rows: T[], now = new Date()): T[] => {
  const today = capeTownDay(now)
  return rows
    .map((row) => ({ row, date: massDate(row, now) }))
    .filter(({ date }) => !date || date >= today)
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
    .map(({ row }) => row)
}

/** The notice bar: the editor's own text until its last day, otherwise the next accented Mass. */
export const noticeText = (
  { notice, noticeUntil, masses }: Pick<MassSchedule, 'notice' | 'noticeUntil' | 'masses'>,
  now = new Date(),
) => {
  const today = capeTownDay(now)
  if (notice && (!noticeUntil || today <= capeTownDay(new Date(noticeUntil)))) return notice

  const upcoming = upcomingMasses(masses ?? [], now)
  const mass = upcoming.find((m) => m.highlight) ?? upcoming[0]
  if (!mass) return null

  const date = massDate(mass, now)
  const prefix = splitDatePrefix(mass.description)
  const isSunday = mass.day === 'Sunday'
  let lead: string
  if (date) {
    const thisWeek = utc(date).getTime() - utc(today).getTime() < 7 * DAY_MS
    lead = `${isSunday && thisWeek ? 'This Sunday' : mass.day} ${prefix.date}: ${prefix.label || 'Holy Mass'}`
  } else {
    lead = `${isSunday ? 'This Sunday' : `${mass.day}s`}: ${mass.description || 'Holy Mass'}`
  }
  return `${lead} at ${mass.time}${mass.note ? `, ${mass.note}` : ''}`
}

// The CMS has one note per Mass, such as "4th Sunday of Advent · Confessions
// 8:00-8:45". Its first part is the feast unless it reads as a practical notice.
const PRACTICAL =
  /\d{1,2}:\d{2}|^(confessions?|rosary|benediction|adoration|blessing|catechism|christmas carols|decorating|followed by|after mass|before mass|no )/i

export const splitNote = (note?: string | null) => {
  const parts = (note ?? '')
    .split('·')
    .map((p) => p.trim())
    .filter(Boolean)
  const feast = parts.length && !PRACTICAL.test(parts[0]) ? parts.shift()! : ''
  return { feast, notes: parts.join(' · ') }
}

export type AgendaMass = { key: string; time: string; type: string; feast: string; notes: string }

export type AgendaDay = {
  key: string
  /** "2026-12-31", or null for a weekly time. */
  date: string | null
  weekday: string
  /** Sundays and highlighted Masses carry the burgundy accent. */
  accent: boolean
  masses: AgendaMass[]
}

export type AgendaGroup = { key: string; heading: string; days: AgendaDay[] }

/** "31" and "Dec" */
export const dayAndMonth = (date: string) => {
  const d = utc(date)
  return { day: d.getUTCDate(), month: MONTHS[d.getUTCMonth()].slice(0, 3), monthName: MONTHS[d.getUTCMonth()] }
}

/** The Monday that starts the week of this date. */
const weekStart = (date: string) => {
  const d = utc(date)
  return isoDay(new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY_MS))
}

/**
 * Upcoming Masses as weeks ("Week of 28 Dec") of days, each day holding all of
 * its Masses. Weekly times are grouped by weekday, Sunday first, after them.
 */
export const buildAgenda = (rows: MassRow[], now = new Date()): AgendaGroup[] => {
  const groups = new Map<string, { heading: string; days: Map<string, AgendaDay> }>()

  upcomingMasses(rows, now).forEach((row, i) => {
    const date = massDate(row, now)
    const groupKey = date ? weekStart(date) : 'weekly'
    let group = groups.get(groupKey)
    if (!group) {
      const start = date ? dayAndMonth(groupKey) : null
      group = { heading: start ? `Week of ${start.day} ${start.month}` : 'Every week', days: new Map() }
      groups.set(groupKey, group)
    }

    const dayKey = date ?? row.day
    let day = group.days.get(dayKey)
    if (!day) {
      day = {
        key: dayKey,
        date,
        weekday: date ? WEEKDAYS[utc(date).getUTCDay()] : row.day,
        accent: row.day === 'Sunday',
        masses: [],
      }
      group.days.set(dayKey, day)
    }

    if (row.highlight) day.accent = true
    day.masses.push({
      key: row.id ?? `${dayKey}-${row.time}-${i}`,
      time: row.time,
      type: (date ? splitDatePrefix(row.description).label : row.description?.trim()) || 'Holy Mass',
      ...splitNote(row.note),
    })
  })

  return [...groups].map(([key, { heading, days }]) => {
    const list = [...days.values()]
    if (key === 'weekly') list.sort((a, b) => WEEKDAYS.indexOf(a.weekday) - WEEKDAYS.indexOf(b.weekday))
    return { key, heading, days: list }
  })
}
