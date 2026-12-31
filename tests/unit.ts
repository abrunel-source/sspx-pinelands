// Run with: npm run test:unit  (no database or network needed)
import { createHash } from 'node:crypto'

import { assert, check, finish } from './harness'

// Fake, obviously non-secret values built at run time.
process.env.PAYFAST_MERCHANT_ID = '10000100'
process.env.PAYFAST_MERCHANT_KEY = 'merchant-key-for-tests'
process.env.PAYFAST_PASSPHRASE = 'pass phrase&test'
process.env.PAYFAST_MODE = 'sandbox'
process.env.NEXT_PUBLIC_SERVER_URL = 'https://fsspx.co.za/'

const giving = await import('../src/lib/giving')
const pf = await import('../src/lib/payfast')
const csv = await import('../src/lib/donations-csv')
const mail = await import('../src/lib/donation-mail')

const md5 = (s: string) => createHash('md5').update(s).digest('hex')

// ---- validation (item 7) ----------------------------------------------------
const good = { amount: '250', frequency: 'monthly', firstName: 'Mary', lastName: 'Smith', email: 'Mary@Example.com' }
await check('valid gift passes and is normalised', () => {
  const r = giving.validateGift(good)
  assert.ok(r.ok)
  if (r.ok) assert.deepEqual(r.gift, { amount: 250, frequency: 'monthly', firstName: 'Mary', lastName: 'Smith', email: 'mary@example.com' })
})
await check('amount: minimum, maximum, decimals, junk', () => {
  const bad = (amount: unknown) => !giving.validateGift({ ...good, amount }).ok
  assert.ok(bad('9.99'))
  assert.ok(bad('100000.01'))
  assert.ok(bad('10.123'))
  assert.ok(bad('-50'))
  assert.ok(bad('1e3'))
  assert.ok(bad('NaN'))
  assert.ok(bad(''))
  assert.ok(bad(undefined))
  assert.ok(bad('12.5.5'))
  assert.ok(!bad('10'))
  assert.ok(!bad('100000'))
  assert.ok(!bad('R 1 000,50'))
})
await check('frequency must be exactly monthly: once-off and anything else is rejected', () => {
  for (const frequency of ['once', 'weekly', 'Monthly', ' monthly', '', undefined, null, 1, ['monthly']]) {
    const r = giving.validateGift({ ...good, frequency })
    assert.ok(!r.ok, String(frequency))
    if (!r.ok) assert.ok(r.errors.frequency)
  }
  assert.ok(giving.validateGift({ ...good, frequency: 'monthly' }).ok)
})
await check('name and email are checked', () => {
  assert.ok(!giving.validateGift({ ...good, firstName: '  ' }).ok)
  assert.ok(!giving.validateGift({ ...good, firstName: '<script>' }).ok)
  assert.ok(!giving.validateGift({ ...good, email: 'a@b' }).ok)
  assert.ok(!giving.validateGift({ ...good, email: 'a b@c.com' }).ok)
  assert.ok(!giving.validateGift({ ...good, email: 'a@c.com,d@e.com' }).ok)
  assert.ok(!giving.validateGift({ ...good, email: 123 }).ok)
})

// ---- signatures (the PayFast algorithm) ---------------------------------------
await check('pfEncode matches PHP urlencode', () => {
  assert.equal(pf.pfEncode('a b&c/d~e(f)!'), 'a+b%26c%2Fd%7Ee%28f%29%21')
})
await check('checkout signature = md5 of ordered encoded fields + passphrase', () => {
  const fields = { merchant_id: '10000100', merchant_key: 'merchant-key-for-tests', amount: '250.00', item_name: 'Gift', return_url: 'https://fsspx.co.za/x' }
  // Order is PayFast's field order, not alphabetical.
  const expected = md5(
    'merchant_id=10000100&merchant_key=merchant-key-for-tests&return_url=https%3A%2F%2Ffsspx.co.za%2Fx&amount=250.00&item_name=Gift&passphrase=pass+phrase%26test',
  )
  assert.equal(pf.checkoutSignature(fields), expected)
})
await check('signCheckout appends signature last and omits blanks', () => {
  const pairs = pf.signCheckout({ amount: '10.00', item_name: 'x', name_last: '' })
  assert.equal(pairs.at(-1)![0], 'signature')
  assert.ok(!pairs.some(([k]) => k === 'name_last'))
})
const itnBody = (pairs: [string, string][]) => {
  const signed = pairs.map(([k, v]) => `${k}=${pf.pfEncode(v)}`).join('&')
  return `${signed}&signature=${md5(`${signed}&passphrase=${pf.pfEncode(process.env.PAYFAST_PASSPHRASE!)}`)}`
}
await check('ITN signature: valid, tampered, missing', () => {
  const body = itnBody([['m_payment_id', 'G1'], ['payment_status', 'COMPLETE'], ['amount_gross', '250.00']])
  assert.ok(pf.validNotificationSignature(pf.parseNotification(body)))
  assert.ok(!pf.validNotificationSignature(pf.parseNotification(body.replace('250.00', '999.00'))))
  assert.ok(!pf.validNotificationSignature(pf.parseNotification('m_payment_id=G1&payment_status=COMPLETE')))
})
await check('parseNotification tolerates malformed escapes and = in values', () => {
  const n = pf.parseNotification('a=%E0%A4%A&b=x=y&c')
  assert.equal(n.data.b, 'x=y')
  assert.equal(n.data.c, '')
})

// ---- return/notify URLs (item 5) ----------------------------------------------
await check('site URL is the canonical https www production domain', () => {
  assert.equal(pf.payfastSiteURL('live'), 'https://www.fsspx.co.za')
  // apex setting, www setting and a trailing slash all give the same canonical origin
  process.env.NEXT_PUBLIC_SERVER_URL = 'https://www.fsspx.co.za/'
  assert.equal(pf.payfastSiteURL('live'), 'https://www.fsspx.co.za')
  process.env.NEXT_PUBLIC_SERVER_URL = 'https://fsspx.co.za/'
})
await check('notify_url is exactly the canonical www address in production', () => {
  const site = pf.payfastSiteURL('live')
  assert.equal(`${site}/payfast/notify`, 'https://www.fsspx.co.za/payfast/notify')
  assert.equal(pf.PAYFAST_CANONICAL_ORIGIN, 'https://www.fsspx.co.za')
})
await check('site URL refuses vercel preview hosts and http (live)', () => {
  process.env.NEXT_PUBLIC_SERVER_URL = 'https://sspx-pinelands-git-x.vercel.app'
  assert.equal(pf.payfastSiteURL('live'), null)
  process.env.NEXT_PUBLIC_SERVER_URL = 'http://fsspx.co.za'
  assert.equal(pf.payfastSiteURL('live'), null)
  process.env.NEXT_PUBLIC_SERVER_URL = 'http://localhost:3000'
  assert.equal(pf.payfastSiteURL('live'), null)
  assert.equal(pf.payfastSiteURL('sandbox'), 'http://localhost:3000')
  process.env.NEXT_PUBLIC_SERVER_URL = 'https://fsspx.co.za'
})
await check('online giving stays off while it is not released, even with all three credentials set', () => {
  assert.equal(pf.ONLINE_GIVING_RELEASED, false)
  assert.ok(process.env.PAYFAST_MERCHANT_ID && process.env.PAYFAST_MERCHANT_KEY && process.env.PAYFAST_PASSPHRASE)
  delete process.env.VERCEL_ENV
  assert.equal(pf.payfastEnabled(), false)
  process.env.VERCEL_ENV = 'production'
  assert.equal(pf.payfastEnabled(), false)
  delete process.env.VERCEL_ENV
})
await check('giving credentials are still checked: off on a Vercel Preview and without credentials', () => {
  assert.equal(pf.payfastConfigured(), true)
  process.env.VERCEL_ENV = 'preview'
  assert.equal(pf.payfastConfigured(), false)
  delete process.env.VERCEL_ENV
  const key = process.env.PAYFAST_MERCHANT_KEY
  process.env.PAYFAST_MERCHANT_KEY = ''
  assert.equal(pf.payfastConfigured(), false)
  process.env.PAYFAST_MERCHANT_KEY = key
})
await check('payment outcomes', () => {
  assert.equal(pf.paymentOutcome('COMPLETE'), 'complete')
  assert.equal(pf.paymentOutcome('FAILED'), 'failed')
  assert.equal(pf.paymentOutcome('PENDING'), 'pending')
  assert.equal(pf.paymentOutcome('CANCELLED'), 'cancelled')
  assert.equal(pf.paymentOutcome('weird'), 'unknown')
})
await check('manage-subscription link uses the matching PayFast host', () => {
  assert.equal(pf.manageSubscriptionURL('tok', 'https://x.y/z', 'live'), 'https://www.payfast.co.za/eng/recurring/update/tok?return=https%3A%2F%2Fx.y%2Fz')
  assert.ok(pf.manageSubscriptionURL('tok', 'https://x.y/z', 'sandbox').startsWith('https://sandbox.payfast.co.za/'))
})

// ---- alert recipient (item 3) --------------------------------------------------
await check('alert recipient: CMS field, then env, then forms address', () => {
  delete process.env.DONATIONS_ALERT_EMAIL
  assert.equal(mail.alertRecipient({ formsRecipient: 'forms@example.test' }), 'forms@example.test')
  process.env.DONATIONS_ALERT_EMAIL = 'env@example.test'
  assert.equal(mail.alertRecipient({ formsRecipient: 'forms@example.test' }), 'env@example.test')
  assert.equal(mail.alertRecipient({ formsRecipient: 'forms@example.test', donationsRecipient: ' cms@example.test ' }), 'cms@example.test')
  delete process.env.DONATIONS_ALERT_EMAIL
})

// ---- emails (items 1, 2) -------------------------------------------------------
const donation = {
  id: 7, reference: 'G20261210-ABCD1234', frequency: 'monthly', amount: 250, name: 'Mary <b>Smith', email: 'm@example.test',
  mode: 'sandbox', status: 'active', updatedAt: '', createdAt: '',
} as never
await check('donor thank-you: escapes, mentions receipt, has manage link for monthly', () => {
  const m = mail.donorThanks(donation, 250, 'tok-1')
  assert.ok(m.html.includes('manage my monthly gift'))
  assert.ok(m.html.includes('sandbox.payfast.co.za/eng/recurring/update/tok-1'))
  assert.ok(!m.html.includes('<b>Smith'))
  assert.ok(m.html.includes('not a tax certificate'))
  assert.ok(m.subject.includes('(test)'))
})
await check('donor thank-you without a token still gives cancel instructions', () => {
  const m = mail.donorThanks(donation, 250, null)
  assert.ok(m.html.includes('link in your PayFast email'))
})
await check('chapel alerts per kind', () => {
  for (const kind of ['new', 'cancelled', 'failed', 'pending'] as const) assert.ok(mail.chapelAlert(donation, kind, 250).subject.length > 5)
  assert.ok(mail.chapelAlert(donation, 'failed').subject.includes('FAILED'))
})

// ---- CSV (item 9) --------------------------------------------------------------
await check('CSV quoting and formula defusing', () => {
  assert.equal(csv.csvCell('a,b'), '"a,b"')
  assert.equal(csv.csvCell('say "hi"'), '"say ""hi"""')
  assert.equal(csv.csvCell('=1+1'), "'=1+1")
  assert.equal(csv.csvCell('-5'), "'-5")
  assert.equal(csv.csvCell(null), '')
  const out = csv.donationsToCsv([{ createdAt: '2026-12-10T08:00:00Z', reference: 'G1', name: '=cmd', email: 'a@b.co', frequency: 'once', amount: 100, totalReceived: 100, status: 'paid', mode: 'live', payments: [{ pfPaymentId: '11' }, { pfPaymentId: '12' }] }])
  const lines = out.trim().split('\r\n')
  assert.equal(lines.length, 2)
  assert.ok(lines[1].includes("'=cmd"))
  assert.ok(lines[1].endsWith('11 12'))
})

// ---- home page Mass grouping -----------------------------------------------
await check('groupMasses merges same-day Masses and keeps all of them', async () => {
  const { groupMasses } = await import('../src/lib/format')
  const rows = [
    { id: 'a', day: 'Thursday', time: '8:00', description: '24 Dec: Low Mass' },
    { id: 'b', day: 'Thursday', time: '00:00', description: '24 Dec: 1st Mass at Midnight' },
    { id: 'c', day: 'Sunday', time: '9:00', description: '27 Dec: Sung Mass' },
    { id: 'd', day: 'Sunday', time: '9:00', description: '' },
  ]
  const groups = groupMasses(rows)
  assert.equal(groups.length, 3)
  assert.equal(groups[0].items.length, 2)
  assert.equal(groups[0].date, '24 Dec')
  assert.equal(groups[0].items[1].label, '1st Mass at Midnight')
  assert.equal(groups.reduce((n, g) => n + g.items.length, 0), rows.length)
})

// ---- past Masses and the agenda (Cape Town dates) -------------------------------
const masses = await import('../src/lib/masses')
/** Noon in Cape Town on 31 December 2026, a Thursday. */
const newYearsEve = new Date('2026-12-31T10:00:00Z')
type Row = Parameters<typeof masses.buildAgenda>[0][number]
const row = (day: Row['day'], description: string, rest: Partial<Row> = {}): Row => ({ day, time: '9:00', description, ...rest })
const kept = (rows: Row[], now = newYearsEve) => masses.upcomingMasses(rows, now).map((r) => r.description)

await check('past dated Masses are dropped; today and later are kept', () => {
  const rows = [
    row('Sunday', '27 Dec: Sung Mass'),
    row('Wednesday', '30 Dec: Low Mass'),
    row('Thursday', '31 Dec: Low Mass'),
    row('Friday', '1 Jan: Sung Mass'),
  ]
  assert.deepEqual(kept(rows), ['31 Dec: Low Mass', '1 Jan: Sung Mass'])
})
await check('year boundary: the weekday picks the year, both ways', () => {
  assert.equal(masses.massDate(row('Sunday', '3 Jan: Sung Mass'), newYearsEve), '2027-01-03')
  assert.equal(masses.massDate(row('Thursday', '31 Dec: Low Mass'), new Date('2027-01-02T10:00:00Z')), '2026-12-31')
  assert.deepEqual(kept([row('Thursday', '31 Dec: Low Mass')], new Date('2027-01-02T10:00:00Z')), [])
  // No year matches the weekday (a typing slip): the nearest date is used.
  assert.equal(masses.massDate(row('Monday', '3 Jan: Low Mass'), newYearsEve), '2027-01-03')
  assert.equal(masses.massDate(row('Sunday', '3 January: Sung Mass'), newYearsEve), '2027-01-03')
})
await check('undated rows are kept, after the dated ones, in the editor order', () => {
  const rows = [row('Monday', 'Low Mass'), row('Sunday', '27 Dec: Sung Mass'), row('Sunday', 'Sung Mass'), row('Friday', '1 Jan: Low Mass')]
  assert.deepEqual(kept(rows), ['1 Jan: Low Mass', 'Low Mass', 'Sung Mass'])
  assert.equal(masses.massDate(row('Sunday', '2 Priests: Sung Mass'), newYearsEve), null)
  assert.equal(masses.massDate(row('Sunday', '31 Feb: Sung Mass'), newYearsEve), null)
})
await check('the day turns over at midnight in Johannesburg, not in UTC', () => {
  const rows = [row('Thursday', '31 Dec: Low Mass')]
  assert.deepEqual(kept(rows, new Date('2026-12-31T21:30:00Z')), ['31 Dec: Low Mass'])
  assert.deepEqual(kept(rows, new Date('2026-12-31T22:30:00Z')), [])
})
await check('agenda: weeks start on Monday, one day holds all its Masses, weekly times last', () => {
  const agenda = masses.buildAgenda(
    [
      row('Sunday', 'Sung Mass', { note: 'Confessions from 8:00' }),
      row('Monday', 'Low Mass'),
      row('Friday', '8 Jan: Low Mass'),
      row('Thursday', '31 Dec: Low Mass', { time: '8:00' }),
      row('Thursday', '31 Dec: Mass at Midnight', { time: '00:00', highlight: true }),
      row('Sunday', '3 Jan: Sung Mass'),
    ],
    newYearsEve,
  )
  assert.deepEqual(agenda.map((g) => g.heading), ['Week of 28 Dec', 'Week of 4 Jan', 'Every week'])
  const [today, sunday] = agenda[0].days
  assert.deepEqual(today.masses.map((m) => [m.time, m.type]), [['8:00', 'Low Mass'], ['00:00', 'Mass at Midnight']])
  assert.equal(today.accent, true)
  assert.equal(sunday.date, '2027-01-03')
  assert.equal(sunday.accent, true)
  assert.equal(agenda[1].days[0].accent, false)
  assert.deepEqual(agenda[2].days.map((d) => d.weekday), ['Sunday', 'Monday'])
  assert.equal(agenda[2].days[0].masses[0].notes, 'Confessions from 8:00')
})
await check('the note is split into the feast and the practical notices', () => {
  assert.deepEqual(masses.splitNote('4th Sunday of Advent · Confessions 8:00-8:45 · Rosary 8:20'), {
    feast: '4th Sunday of Advent',
    notes: 'Confessions 8:00-8:45 · Rosary 8:20',
  })
  assert.deepEqual(masses.splitNote('St Thomas, Apostle, Martyr'), { feast: 'St Thomas, Apostle, Martyr', notes: '' })
  assert.deepEqual(masses.splitNote('Rosary in the Chapel 10:30 · Decorating the Chapel'), {
    feast: '',
    notes: 'Rosary in the Chapel 10:30 · Decorating the Chapel',
  })
  assert.deepEqual(masses.splitNote(null), { feast: '', notes: '' })
})
await check('notice bar: never a past date; a custom notice lasts until its day', () => {
  const schedule = {
    id: 1,
    masses: [
      row('Sunday', '20 Dec: Sung Mass', { highlight: true }),
      row('Friday', '1 Jan: Low Mass'),
      row('Sunday', '3 Jan: Sung Mass', { highlight: true }),
    ],
  }
  assert.equal(masses.noticeText(schedule, newYearsEve), 'This Sunday 3 Jan: Sung Mass at 9:00')
  assert.equal(masses.noticeText({ ...schedule, masses: schedule.masses.slice(0, 1) }, newYearsEve), null)
  assert.equal(masses.noticeText({ ...schedule, masses: [row('Sunday', 'Sung Mass')] }, newYearsEve), 'This Sunday: Sung Mass at 9:00')
  const custom = { ...schedule, notice: 'No Mass on Monday', noticeUntil: '2026-12-31T12:00:00.000Z' }
  assert.equal(masses.noticeText(custom, newYearsEve), 'No Mass on Monday')
  assert.equal(masses.noticeText(custom, new Date('2026-12-31T22:30:00Z')), 'This Sunday 3 Jan: Sung Mass at 9:00')
})

// ---- preview date override (/?asOf=) ------------------------------------------
const asOf = await import('../src/lib/as-of')
const preview = { VERCEL_ENV: 'preview', NODE_ENV: 'production' }

await check('asOf: a real YYYY-MM-DD date is accepted on a Preview and in local development', () => {
  assert.equal(asOf.asOfDay('2026-12-14', preview), '2026-12-14')
  assert.equal(asOf.asOfDay('2028-02-29', preview), '2028-02-29')
  assert.equal(asOf.asOfDay('2026-12-14', { NODE_ENV: 'development' }), '2026-12-14')
})
await check('asOf: anything but a real YYYY-MM-DD date is ignored', () => {
  const bad = ['2026-02-30', '2027-02-29', '2026-13-01', '2026-00-10', '2026-12-00', '2026-12-32', '2026-1-5', '14-12-2026']
  bad.push('2026/12/14', ' 2026-12-14', '2026-12-14 ', '2026-12-14T10:00:00Z', '1999-12-31', 'tomorrow', '')
  for (const value of [...bad, undefined, null, 20261214, ['2026-12-14']]) {
    assert.equal(asOf.asOfDay(value, preview), null, String(value))
  }
})
await check('asOf: production, and a production build without VERCEL_ENV, ignore it', () => {
  for (const env of [
    { VERCEL_ENV: 'production', NODE_ENV: 'production' },
    { VERCEL_ENV: 'production', NODE_ENV: 'development' },
    { VERCEL_ENV: 'development', NODE_ENV: 'production' },
    { NODE_ENV: 'production' },
    {},
  ]) {
    assert.equal(asOf.asOfDay('2026-12-14', env), null, JSON.stringify(env))
  }
})
await check('asOf proxy: rewrites on a Preview only, and never serves the dated route directly', async () => {
  const { NextRequest } = await import('next/server.js')
  const { proxy } = await import('../src/proxy')
  const run = (path: string) => proxy(new NextRequest(`https://chapel.example.test${path}`)).headers
  process.env.VERCEL_ENV = 'preview'
  const rewritten = run('/?asOf=2026-12-14')
  assert.equal(rewritten.get('x-middleware-rewrite'), 'https://chapel.example.test/as-of/2026-12-14')
  assert.equal(rewritten.get('cache-control'), 'private, no-store')
  assert.equal(run('/?asOf=2026-02-30').get('x-middleware-rewrite'), null)
  assert.equal(run('/as-of/2026-12-14').get('location'), 'https://chapel.example.test/')
  process.env.VERCEL_ENV = 'production'
  assert.equal(run('/?asOf=2026-12-14').get('x-middleware-rewrite'), null)
  assert.equal(run('/?asOf=2026-12-14').get('cache-control'), null)
  delete process.env.VERCEL_ENV
})

// ---- midnight rollover -----------------------------------------------------------
const rollover = await import('../src/lib/rollover')

await check('rollover: today stays all day, and goes at midnight in Cape Town', () => {
  const rows = [row('Thursday', '31 Dec: Low Mass'), row('Friday', '1 Jan: Sung Mass')]
  const on = (instant: string) => kept(rows, rollover.capeTownNoon(rollover.rolloverDay('2026-12-31', new Date(instant))))
  assert.deepEqual(on('2026-12-31T21:59:59Z'), ['31 Dec: Low Mass', '1 Jan: Sung Mass'])
  assert.deepEqual(on('2026-12-31T22:00:00Z'), ['1 Jan: Sung Mass'])
  assert.deepEqual(on('2027-01-01T22:00:00Z'), [])
})
await check('rollover: a device clock that is behind never brings a past Mass back', () => {
  assert.equal(rollover.rolloverDay('2027-01-01', new Date('2026-12-20T10:00:00Z')), '2027-01-01')
})
await check('rollover: time left until the next midnight in Cape Town', () => {
  assert.equal(rollover.msToCapeTownMidnight(new Date('2026-12-31T21:59:00Z')), 60_000)
  assert.equal(rollover.msToCapeTownMidnight(new Date('2026-12-31T22:00:00Z')), 24 * 60 * 60 * 1000)
})
await check('rollover: reports on opening, at midnight and when the page is shown again, until stopped', () => {
  const page = new EventTarget()
  const view = new EventTarget()
  let now = new Date('2026-12-31T21:59:00Z')
  let pending: { run: () => void; ms: number } | null = null
  const seen: string[] = []
  const stop = rollover.watchDay('2026-12-30', (day) => seen.push(day), page, view, {
    now: () => now,
    set: (run, ms) => (pending = { run, ms }),
    clear: () => (pending = null),
  })
  const timer = () => pending as unknown as { run: () => void; ms: number }
  // A page cached yesterday moves on as soon as it is opened.
  assert.deepEqual(seen, ['2026-12-31'])
  assert.equal(timer().ms, 61_000)
  now = new Date('2026-12-31T22:00:01Z')
  timer().run()
  now = new Date('2027-01-02T08:00:00Z')
  page.dispatchEvent(new Event('visibilitychange'))
  view.dispatchEvent(new Event('pageshow'))
  assert.deepEqual(seen, ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-02'])
  stop()
  view.dispatchEvent(new Event('pageshow'))
  assert.equal(pending, null)
  assert.equal(seen.length, 4)
})
await check('rollover cron: only the secret gets in, and no secret means nobody', async () => {
  const { isAuthorisedMidnightCron } = await import('../src/lib/cron')
  const request = (headers: Record<string, string>) => new Request('https://chapel.example.test/cron/rollover', { headers })
  delete process.env.CRON_SECRET
  assert.equal(isAuthorisedMidnightCron(request({ 'user-agent': 'vercel-cron/1.0' })), false)
  process.env.CRON_SECRET = 'value-for-tests'
  assert.equal(isAuthorisedMidnightCron(request({ 'user-agent': 'vercel-cron/1.0' })), false)
  assert.equal(isAuthorisedMidnightCron(request({ authorization: 'Bearer wrong-value' })), false)
  assert.equal(isAuthorisedMidnightCron(request({ authorization: `Bearer ${process.env.CRON_SECRET}` })), true)
  delete process.env.CRON_SECRET
})

// ---- what visitors may read: drafts, Site settings, media ---------------------
await import('./drafts')

finish()
