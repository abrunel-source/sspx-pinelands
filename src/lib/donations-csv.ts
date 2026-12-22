import type { PayloadHandler, Where } from 'payload'

import { can } from '../access/permissions'

export const CSV_COLUMNS = [
  'Date',
  'Reference',
  'Name',
  'Email',
  'Frequency',
  'Amount',
  'Total received',
  'Status',
  'Mode',
  'PayFast payment IDs',
] as const

/** One CSV cell. Quotes when needed, and defuses spreadsheet formulas (=, +, -, @). */
export const csvCell = (value: unknown): string => {
  let s = value === null || value === undefined ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

type Row = {
  createdAt?: string
  reference?: string
  name?: string | null
  email?: string
  frequency?: string
  amount?: number
  totalReceived?: number | null
  status?: string
  mode?: string | null
  payments?: { pfPaymentId?: string | null }[] | null
}

export const donationsToCsv = (rows: Row[]): string =>
  [
    CSV_COLUMNS.join(','),
    ...rows.map((r) =>
      [
        r.createdAt?.slice(0, 10),
        r.reference,
        r.name,
        r.email,
        r.frequency,
        r.amount?.toFixed(2),
        (r.totalReceived ?? 0).toFixed(2),
        r.status,
        r.mode,
        (r.payments ?? []).map((p) => p.pfPaymentId).filter(Boolean).join(' '),
      ]
        .map(csvCell)
        .join(','),
    ),
  ].join('\r\n') + '\r\n'

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** GET /api/donations/export.csv?from=YYYY-MM-DD&to=YYYY-MM-DD&status=&mode= : admin-only. */
export const donationsCsvHandler: PayloadHandler = async (req) => {
  if (!req.user) return new Response('Sign in to the admin panel first.', { status: 401 })
  if ((await can(req, 'donations', 'read')) !== true) return new Response('Not allowed.', { status: 403 })

  const q = new URL(req.url ?? 'http://x').searchParams
  const and: Where[] = []
  const from = q.get('from')
  const to = q.get('to')
  if (from && DATE.test(from)) and.push({ createdAt: { greater_than_equal: `${from}T00:00:00+02:00` } })
  if (to && DATE.test(to)) and.push({ createdAt: { less_than_equal: `${to}T23:59:59+02:00` } })
  for (const key of ['status', 'mode', 'frequency'] as const) {
    const v = q.get(key)
    if (v && /^[a-z]+$/.test(v)) and.push({ [key]: { equals: v } })
  }

  const rows: Row[] = []
  for (let page = 1; page <= 200; page++) {
    const res = await req.payload.find({
      collection: 'donations',
      where: { and },
      sort: 'createdAt',
      limit: 500,
      page,
      depth: 0,
      overrideAccess: true,
    })
    rows.push(...(res.docs as Row[]))
    if (!res.hasNextPage) break
  }

  return new Response(donationsToCsv(rows), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="donations-${new Date().toISOString().slice(0, 10)}.csv"`,
      'cache-control': 'no-store',
    },
  })
}
