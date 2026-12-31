// The midnight rollover for cached pages. The server prints the day it rendered;
// the browser moves on from there at midnight in Cape Town, and when a page is
// opened or comes back into view, without asking the server for anything.

import { capeTownDay } from './format'

/** The calendar day the Mass times are shown for. `live` is off for a preview of another date. */
export type MassClock = { day: string; live: boolean }

export const todayClock = (now = new Date()): MassClock => ({ day: capeTownDay(now), live: true })

/** Noon in Cape Town: an instant that stands for a whole calendar day. */
export const capeTownNoon = (day: string) => new Date(`${day}T12:00:00+02:00`)

/** The later of the rendered day and today, so a slow device clock never brings a past Mass back. */
export const rolloverDay = (renderedDay: string, now: Date) => {
  const today = capeTownDay(now)
  return today > renderedDay ? today : renderedDay
}

/** South Africa has no daylight saving, so the next midnight is 24 hours after the last. */
export const msToCapeTownMidnight = (now: Date) =>
  Date.parse(`${capeTownDay(now)}T00:00:00+02:00`) + 24 * 60 * 60 * 1000 - now.getTime()

type Listens = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>

export type Timers = {
  now: () => Date
  set: (run: () => void, ms: number) => unknown
  clear: (id: unknown) => void
}

const browserTimers: Timers = {
  now: () => new Date(),
  set: (run, ms) => setTimeout(run, ms),
  clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
}

/** Reports the day now, then again at each midnight and whenever the page is shown. Returns a stop function. */
export const watchDay = (
  renderedDay: string,
  onDay: (day: string) => void,
  page: Listens,
  view: Listens,
  timers: Timers = browserTimers,
) => {
  let timer: unknown
  const update = () => {
    const now = timers.now()
    onDay(rolloverDay(renderedDay, now))
    timers.clear(timer)
    // A second past midnight: timers can fire a little early.
    timer = timers.set(update, msToCapeTownMidnight(now) + 1000)
  }
  update()
  page.addEventListener('visibilitychange', update)
  view.addEventListener('pageshow', update)
  return () => {
    timers.clear(timer)
    page.removeEventListener('visibilitychange', update)
    view.removeEventListener('pageshow', update)
  }
}
