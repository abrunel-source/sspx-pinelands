// Preview-only date override: /?asOf=2026-12-14 shows the published CMS entries
// as the home page would on that day. It fails closed: a Vercel Preview or local
// development only, never production.

export const AS_OF_PARAM = 'asOf'

/** The route the proxy rewrites to, so an overridden page never shares the homepage's cache entry. */
export const AS_OF_PATH = '/as-of'

type Env = Partial<Record<'VERCEL_ENV' | 'NODE_ENV', string>>

export const asOfEnabled = (env: Env = process.env) =>
  env.VERCEL_ENV !== 'production' && (env.VERCEL_ENV === 'preview' || env.NODE_ENV === 'development')

/** A real calendar date written exactly as YYYY-MM-DD (years 2000 to 2099), otherwise null. */
export const parseAsOf = (value: unknown): string | null => {
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00Z`)
  // "2026-02-30" parses as 2 March, so compare it with what was asked for.
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null
}

/** The day to show instead of today, or null when the override is off or the value is not a date. */
export const asOfDay = (value: unknown, env?: Env) => (asOfEnabled(env) ? parseAsOf(value) : null)
