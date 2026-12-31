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

// ---- Saint Andrew Society ------------------------------------------------------
const society = await import('../src/lib/society')
const sasSeed = await import('../src/seed/saint-andrew-society')

await check('WhatsApp link: local number, filled-in message, nothing without a number', () => {
  const expected =
    'https://wa.me/27648802882?text=Hello%2C%20I%20would%20like%20to%20ask%20about%20joining%20the%20Saint%20Andrew%20Society'
  assert.equal(society.whatsappHref('064 880 2882'), expected)
  assert.equal(society.whatsappHref('+27 64 880 2882'), expected)
  assert.equal(society.whatsappHref('+27 (0)64 880 2882'), expected)
  assert.equal(society.whatsappHref(''), null)
  assert.equal(society.whatsappHref(null), null)
  assert.equal(society.whatsappHref('ask at the door'), null)
})
await check('Society contact links go to Catherine on WhatsApp when the CMS has no usable number', () => {
  const catherine =
    'https://wa.me/27648802882?text=Hello%2C%20I%20would%20like%20to%20ask%20about%20joining%20the%20Saint%20Andrew%20Society'
  assert.equal(society.CATHERINE_WHATSAPP, catherine)
  for (const phone of ['', null, undefined, 'ask at the door']) assert.equal(society.contactHref(phone), catherine)
  assert.match(society.contactHref('082 123 4567'), /^https:\/\/wa\.me\/27821234567\?/)
})
await check('Society pages never link to the chapel contact form or visit section', async () => {
  const { readFile } = await import('node:fs/promises')
  const [page, parts] = await Promise.all(
    ['../src/app/(frontend)/saint-andrew-society/page.tsx', '../src/components/site/Society.tsx'].map((file) =>
      readFile(new URL(file, import.meta.url), 'utf8'),
    ),
  )
  assert.ok(!/#contact|#visit|\/contact\b|chapel contact|Contact the chapel|Find the chapel/i.test(page + parts))
  assert.match(page, /contactHref\(join\?\.contactPhone\)[^>]*>\s*Message Catherine on WhatsApp/)
})
await check('a past meeting date is dropped once its Cape Town day is over', () => {
  const startsAt = '2027-01-16T08:00:00.000Z'
  assert.equal(society.upcomingMeeting(startsAt, new Date('2027-01-01T00:00:00Z')), startsAt)
  assert.equal(society.upcomingMeeting(startsAt, new Date('2027-01-16T21:59:00Z')), startsAt)
  assert.equal(society.upcomingMeeting(startsAt, new Date('2027-01-16T22:00:00Z')), null)
  assert.equal(society.upcomingMeeting(null), null)
  assert.equal(society.upcomingMeeting('not a date'), null)
})
await check('gallery photos need the consent tick', () => {
  assert.equal(society.validateConsent(true), true)
  for (const value of [false, undefined, null, 'true']) assert.equal(typeof society.validateConsent(value), 'string')
  const photos = [
    { id: 'a', image: 1, consentConfirmed: true },
    { id: 'b', image: 2, consentConfirmed: false },
    { id: 'c', image: 3 },
    { id: 'd', image: null, consentConfirmed: true },
  ]
  assert.deepEqual(society.consentedPhotos(photos).map((p) => p.id), ['a'])
})
await check('seeded content: Sassians only, WhatsApp number, empty gallery, no extra photos', () => {
  const media = { 'hero-altar.jpg': 1, 'sas-crest.webp': 2, 'sas-crest.png': 3 }
  const content = sasSeed.societyContent(media)
  const text = JSON.stringify([content, sasSeed.societyHomeTab(media), sasSeed.CREST_MEDIA])
  assert.ok(!/jacinta|8 to 12/i.test(text))
  assert.deepEqual(content.groups?.items?.map((g) => [g.name, g.ages]), [['Sassians', '12 to 30']])
  assert.equal(content.meeting?.toBeConfirmedText, 'Dates shared on WhatsApp')
  assert.equal(content.join?.contactPhone, '064 880 2882')
  assert.equal(content.join?.text, society.JOIN_TEXT)
  assert.match(society.JOIN_TEXT, /send Catherine a message on WhatsApp/)
  assert.equal(content.join?.safeguarding, undefined)
  assert.equal(content.join?.image, undefined)
  assert.equal(content.aims?.photos, undefined)
  assert.equal(content.gallery?.photos, undefined)
  assert.equal(sasSeed.societyHomeTab(media).show, true)
})

// The content migration against a small stand-in for Payload.
const contentMigration = await import('../src/migrations/20261231_100100_saint_andrew_society_content')
const fakeSite = (homeSaved: boolean) => {
  const writes: string[] = []
  const media: { id: number; filename: string }[] = []
  const globals: Record<string, Record<string, unknown>> = {
    'home-page': homeSaved ? { updatedAt: '2026-12-20' } : {},
    'saint-andrew-society': {},
  }
  const roles = [{ id: 1, name: 'Editor', permissions: { homePage: { read: true } } as Record<string, unknown> }]
  type Args = { collection: string; slug: string; id: number; data: Record<string, unknown>; filePath: string; where: { filename?: { equals: string }; name?: { equals: string } } }
  const payload = {
    find: async ({ collection, where }: Args) => ({
      docs:
        collection === 'media'
          ? media.filter((m) => m.filename === where.filename!.equals)
          : roles.filter((r) => r.name === where.name!.equals),
    }),
    create: async ({ filePath }: Args) => {
      const doc = { id: media.length + 10, filename: filePath.split('/').at(-1)! }
      media.push(doc)
      writes.push(`media ${doc.filename}`)
      return doc
    },
    findGlobal: async ({ slug }: Args) => globals[slug],
    updateGlobal: async ({ slug, data }: Args) => {
      globals[slug] = { ...data, updatedAt: '2026-12-31' }
      writes.push(`global ${slug}`)
    },
    update: async ({ id, data }: Args) => {
      Object.assign(roles.find((r) => r.id === id)!, data)
      writes.push(`role ${id}`)
    },
  }
  let statements = 0
  const db = { execute: async () => void statements++ }
  const run = () => contentMigration.up({ db, payload, req: {} } as never)
  return { writes, roles, run, statements: () => statements }
}
await check('content migration: writes once, safe to repeat, never saves the home page', async () => {
  const site = fakeSite(true)
  await site.run()
  assert.deepEqual(site.writes, [
    'media hero-altar.jpg',
    'media sas-crest.webp',
    'media sas-crest.png',
    'global saint-andrew-society',
    'role 1',
  ])
  assert.deepEqual(site.roles[0].permissions.homePage, { read: true })
  assert.equal(site.statements(), 2)
  await site.run()
  assert.equal(site.writes.length, 5)
})
await check('content migration leaves an empty database to the seed', async () => {
  const site = fakeSite(false)
  await site.run()
  assert.deepEqual(site.writes, [])
  assert.equal(site.statements(), 0)
})

// No local Postgres: compare the hand-written SQL with the schema Payload builds from the config.
await check('schema migration matches the Payload config', async () => {
  process.env.PAYLOAD_SECRET ||= 'unit-test-only'
  const { readFile } = await import('node:fs/promises')
  const { getPayload } = await import('payload')
  const { default: config } = await import('../src/payload.config')
  const payload = await getPayload({ config, disableDBConnect: true, disableOnInit: true })
  type Column = { name: string; type: string; enumName?: string; default?: unknown; defaultNow?: boolean; notNull?: boolean; primaryKey?: boolean; reference?: { table: string; onDelete: string } }
  type Table = { columns: Record<string, Column>; indexes?: Record<string, { name: string; on: string | string[]; unique?: boolean }>; foreignKeys?: Record<string, { name: string; columns: string[]; foreignColumns: { table: string }[]; onDelete?: string }> }
  const tables = (payload.db as unknown as { rawTables: Record<string, Table> }).rawTables

  const source = await readFile(new URL('../src/migrations/20261231_100000_saint_andrew_society.ts', import.meta.url), 'utf8')
  const up = source.slice(source.indexOf('export async function up'), source.indexOf('export async function down'))
  const squash = (s: string) => s.replace(/"public"\./g, '').replace(/\s+/g, ' ').trim()

  const definition = (c: Column) => {
    const type =
      c.type === 'timestamp' ? 'timestamp(3) with time zone' : c.type === 'enum' ? `"${c.enumName}"` : c.type
    const value = typeof c.default === 'string' ? `'${c.default.replace(/'/g, "''")}'` : String(c.default)
    return [
      `"${c.name}" ${type}`,
      c.primaryKey && 'PRIMARY KEY',
      c.defaultNow ? 'DEFAULT now()' : c.default !== undefined && `DEFAULT ${value}`,
      (c.notNull || c.primaryKey) && 'NOT NULL',
    ]
      .filter(Boolean)
      .join(' ')
  }

  const wanted: string[] = []
  const inScope = /^_?saint_andrew_society(_|$)/
  const added = /^(version_)?saint_andrew_society_|^permissions_saint_andrew_society_/
  for (const [name, table] of Object.entries(tables)) {
    const whole = inScope.test(name)
    const columns = Object.values(table.columns).filter((c) => whole || added.test(c.name))
    if (!columns.length) continue
    const names = new Set(columns.map((c) => c.name))
    for (const c of columns) wanted.push(`column ${name}: ${definition(c)}`)
    for (const index of Object.values(table.indexes ?? {})) {
      const on = [index.on].flat().map((key) => table.columns[key]?.name ?? key)
      if (!on.some((n) => names.has(n))) continue
      wanted.push(`index ${index.unique ? 'UNIQUE ' : ''}"${index.name}" ON "${name}" (${on.map((n) => `"${n}"`).join(',')})`)
    }
    const key = (fkName: string, column: string, target: string, onDelete?: string) =>
      wanted.push(`fk "${name}" "${fkName}" ("${column}") "${target}" ${onDelete}`)
    for (const c of columns) {
      if (c.reference) key(`${name}_${c.name}_${c.reference.table}_id_fk`, c.name, c.reference.table, c.reference.onDelete)
    }
    for (const fk of Object.values(table.foreignKeys ?? {})) {
      const column = table.columns[fk.columns[0]].name
      if (names.has(column)) key(fk.name, column, fk.foreignColumns[0].table, fk.onDelete)
    }
  }

  const found: string[] = []
  for (const [, name, body] of up.matchAll(/CREATE TABLE "(\w+)" \(\n([\s\S]*?)\n\s*\);/g)) {
    for (const line of body.split('\n')) found.push(`column ${name}: ${squash(line).replace(/,$/, '')}`)
  }
  for (const [, name, column] of up.matchAll(/ALTER TABLE "(\w+)" ADD COLUMN (.*);/g)) {
    found.push(`column ${name}: ${squash(column)}`)
  }
  for (const [, unique, index, name, on] of up.matchAll(/CREATE (UNIQUE )?INDEX "(\w+)" ON "(\w+)" USING btree \((.*)\);/g)) {
    found.push(`index ${unique ?? ''}"${index}" ON "${name}" (${on.replace(/\s/g, '')})`)
  }
  for (const [, name, fk, column, target, onDelete] of up.matchAll(
    /ALTER TABLE "(\w+)" ADD CONSTRAINT "(\w+)" FOREIGN KEY \("(\w+)"\) REFERENCES "public"\."(\w+)"\("id"\) ON DELETE (cascade|set null) ON UPDATE no action;/g,
  )) {
    found.push(`fk "${name}" "${fk}" ("${column}") "${target}" ${onDelete}`)
  }

  // Later migrations only change column defaults: apply them on top.
  const later = await readFile(new URL('../src/migrations/20261231_100200_saint_andrew_society_whatsapp.ts', import.meta.url), 'utf8')
  const laterUp = later.slice(later.indexOf('export async function up'), later.indexOf('export async function down'))
  const defaults = [...laterUp.matchAll(/ALTER TABLE "(\w+)" ALTER COLUMN "(\w+)" SET DEFAULT ('(?:[^']|'')*');/g)]
  assert.equal(defaults.length, 4)
  for (const [, name, column, value] of defaults) {
    const prefix = `column ${name}: "${column}" varchar`
    const at = found.findIndex((f) => f === prefix || f.startsWith(`${prefix} DEFAULT `))
    assert.ok(at >= 0, `no ${prefix}`)
    found[at] = `${prefix} DEFAULT ${value}`
  }
  // The saved text is rewritten to the same words the config now starts with.
  assert.ok(laterUp.includes(`SET "join_text" = '${society.JOIN_TEXT}'`))
  assert.ok(laterUp.includes(`SET "version_join_text" = '${society.JOIN_TEXT}'`))

  const missing = wanted.filter((w) => !found.includes(w))
  const extra = found.filter((f) => !wanted.includes(f))
  if (missing.length || extra.length) console.log(['MISSING', ...missing, 'EXTRA', ...extra].join('\n'))
  assert.ok(wanted.length > 100, `only ${wanted.length} expected items`)
  assert.equal(missing.length + extra.length, 0, `${missing.length} missing, ${extra.length} extra`)
})

// ---- go-live seed ----------------------------------------------------------------
await import('./golive')

// ---- what visitors may read: drafts, Site settings, media ---------------------
await import('./drafts')

finish()
