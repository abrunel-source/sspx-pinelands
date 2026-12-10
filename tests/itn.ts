// Run with: npm run test:itn  (needs DATABASE_URL pointing at a migrated Postgres; PayFast's confirm call is stubbed)
import { createHash, randomBytes } from 'node:crypto'

import { assert, check, finish } from './harness'

process.env.PAYFAST_MERCHANT_ID = '10000100'
process.env.PAYFAST_MERCHANT_KEY = 'merchant-key-for-tests'
process.env.PAYFAST_PASSPHRASE = 'pass phrase&test'
process.env.PAYFAST_MODE = 'sandbox'
process.env.NEXT_PUBLIC_SERVER_URL = 'https://fsspx.co.za'

const realFetch = globalThis.fetch
let validateAnswer = 'VALID'
let validateCalls = 0
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  if (String(input).includes('/eng/query/validate')) {
    validateCalls++
    return new Response(validateAnswer)
  }
  return realFetch(input, init)
}) as typeof fetch

const pf = await import('../src/lib/payfast')
const { POST } = await import('../src/app/payfast/notify/route')
const { getPayloadClient } = await import('../src/lib/payload')
const payload = await getPayloadClient()

const sent: { to: string; subject: string }[] = []
const realSend = payload.sendEmail.bind(payload)
payload.sendEmail = (async (msg: { to: string; subject: string }) => {
  sent.push({ to: String(msg.to), subject: msg.subject })
}) as typeof payload.sendEmail
void realSend

const md5 = (s: string) => createHash('md5').update(s).digest('hex')
const tag = randomBytes(3).toString('hex').toUpperCase()
let n = 0
// New gifts are monthly only. 'once' stands for a legacy record created before that change:
// the notification handler must keep treating such records correctly.
const newGift = async (frequency: 'once' | 'monthly', amount = 250) => {
  const reference = `T${tag}-${++n}`
  const doc = await payload.create({
    collection: 'donations',
    data: { reference, status: 'pending', frequency, amount, name: 'Test Giver', email: `giver${n}@example.test`, mode: 'sandbox' },
    overrideAccess: true,
  })
  return { reference, id: doc.id }
}

const notify = (fields: Record<string, string>, opts: { badSig?: boolean; merchant?: string } = {}) => {
  const pairs: [string, string][] = [
    ['m_payment_id', fields.m_payment_id],
    ['pf_payment_id', fields.pf_payment_id ?? `${Date.now()}${n++}`],
    ['payment_status', fields.payment_status ?? 'COMPLETE'],
    ['item_name', 'Gift'],
    ['amount_gross', fields.amount_gross ?? '250.00'],
    ['amount_fee', '-7.00'],
    ['amount_net', '243.00'],
    ...(fields.token ? ([['token', fields.token]] as [string, string][]) : []),
    ['merchant_id', opts.merchant ?? '10000100'],
  ]
  const signed = pairs.map(([k, v]) => `${k}=${pf.pfEncode(v)}`).join('&')
  const sig = md5(`${signed}&passphrase=${pf.pfEncode(process.env.PAYFAST_PASSPHRASE!)}`)
  return POST(
    new Request('https://fsspx.co.za/payfast/notify', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `${signed}&signature=${opts.badSig ? 'f'.repeat(32) : sig}`,
    }),
  )
}
const load = async (id: number) => payload.findByID({ collection: 'donations', id, depth: 0, overrideAccess: true })
const settle = () => new Promise((r) => setTimeout(r, 400))

await check('refused with 503 when PayFast is not configured', async () => {
  const key = process.env.PAYFAST_PASSPHRASE
  process.env.PAYFAST_PASSPHRASE = ''
  const g = await newGift('once')
  const res = await notify({ m_payment_id: g.reference })
  process.env.PAYFAST_PASSPHRASE = key
  assert.equal(res.status, 503)
})

await check('bad signature, wrong merchant and unconfirmed ITN never change a gift', async () => {
  const g = await newGift('once')
  assert.equal((await notify({ m_payment_id: g.reference }, { badSig: true })).status, 400)
  assert.equal((await notify({ m_payment_id: g.reference }, { merchant: '999' })).status, 400)
  validateAnswer = 'INVALID'
  assert.equal((await notify({ m_payment_id: g.reference })).status, 400)
  validateAnswer = 'VALID'
  const d = await load(g.id)
  assert.equal(d.status, 'pending')
  assert.equal((d.payments ?? []).length, 0)
})

await check('single gift: paid once, thank-you to giver and alert to chapel', async () => {
  sent.length = 0
  const g = await newGift('once')
  const res = await notify({ m_payment_id: g.reference, pf_payment_id: `S${tag}1` })
  assert.equal(res.status, 200)
  await settle()
  const d = await load(g.id)
  assert.equal(d.status === 'paid' || d.status === 'review', true)
  assert.equal(d.payments?.length, 1)
  assert.equal(d.totalReceived, 250)
  assert.ok(sent.some((m) => m.to.startsWith('giver') && m.subject.startsWith('Thank you')), 'donor email')
  assert.ok(sent.some((m) => !m.to.startsWith('giver') && m.subject.startsWith('New gift')), 'chapel alert')
})

await check('replayed ITN is recorded once and sends no second email', async () => {
  sent.length = 0
  const g = await newGift('once')
  for (let i = 0; i < 3; i++) assert.equal((await notify({ m_payment_id: g.reference, pf_payment_id: `R${tag}` })).status, 200)
  await settle()
  const d = await load(g.id)
  assert.equal(d.payments?.length, 1)
  assert.equal(d.totalReceived, 250)
  assert.equal(sent.length, 2)
})

await check('8 simultaneous copies of the same ITN are recorded once (race safe)', async () => {
  sent.length = 0
  const g = await newGift('once')
  const results = await Promise.all(Array.from({ length: 8 }, () => notify({ m_payment_id: g.reference, pf_payment_id: `C${tag}` })))
  assert.ok(results.every((r) => r.status === 200), results.map((r) => r.status).join(','))
  await settle()
  const d = await load(g.id)
  assert.equal(d.payments?.length, 1)
  assert.equal(d.totalReceived, 250)
  assert.equal(sent.length, 2)
})

await check('amount different from the gift goes to review, no donor thank-you', async () => {
  sent.length = 0
  const g = await newGift('once', 250)
  await notify({ m_payment_id: g.reference, pf_payment_id: `M${tag}`, amount_gross: '25.00' })
  await settle()
  const d = await load(g.id)
  assert.equal(d.status, 'review')
  assert.ok(!sent.some((m) => m.to.startsWith('giver')))
})

await check('unknown gift answers 200 and creates nothing', async () => {
  const before = (await payload.count({ collection: 'donations', overrideAccess: true })).totalDocs
  assert.equal((await notify({ m_payment_id: 'NOPE-1' })).status, 200)
  assert.equal((await payload.count({ collection: 'donations', overrideAccess: true })).totalDocs, before)
})

await check('monthly: payments add up, failed is flagged and alerted once, recovery, cancel', async () => {
  sent.length = 0
  const g = await newGift('monthly')
  const token = `tok-${tag}`
  await notify({ m_payment_id: g.reference, pf_payment_id: `P${tag}1`, token })
  await settle()
  let d = await load(g.id)
  assert.ok(d.status === 'active' || d.status === 'review')
  assert.equal(d.token, token)

  // Next month's payment: same gift, no new "new gift" alert.
  sent.length = 0
  await notify({ m_payment_id: g.reference, pf_payment_id: `P${tag}2`, token })
  await settle()
  d = await load(g.id)
  assert.equal(d.payments?.length, 2)
  assert.equal(d.totalReceived, 500)
  assert.equal(sent.length, 0)

  // A failed payment, sent twice by PayFast.
  for (let i = 0; i < 2; i++) await notify({ m_payment_id: g.reference, pf_payment_id: `P${tag}3`, payment_status: 'FAILED', token })
  await settle()
  d = await load(g.id)
  assert.equal(d.status, 'failed')
  assert.equal(d.events?.length, 1)
  assert.equal(sent.filter((m) => m.subject.includes('FAILED')).length, 1)

  // Recovers on the next successful payment.
  await notify({ m_payment_id: g.reference, pf_payment_id: `P${tag}4`, token })
  d = await load(g.id)
  assert.ok(d.status === 'active' || d.status === 'review')
  assert.equal(d.payments?.length, 3)

  // Cancelled (twice): one alert, status cancelled.
  sent.length = 0
  for (let i = 0; i < 2; i++) await notify({ m_payment_id: g.reference, pf_payment_id: `P${tag}5`, payment_status: 'CANCELLED', token })
  await settle()
  d = await load(g.id)
  assert.equal(d.status, 'cancelled')
  assert.equal(sent.filter((m) => m.subject.startsWith('Monthly gift cancelled')).length, 1)
})

await check('a later payment found by token when the reference is missing', async () => {
  const g = await newGift('monthly')
  const token = `tk2-${tag}`
  await notify({ m_payment_id: g.reference, pf_payment_id: `T${tag}1`, token })
  await notify({ m_payment_id: 'OTHER-REF', pf_payment_id: `T${tag}2`, token })
  const d = await load(g.id)
  assert.equal(d.payments?.length, 2)
})

await check('single gift pending/failed is recorded as an event, stays "Started"', async () => {
  const g = await newGift('once')
  await notify({ m_payment_id: g.reference, pf_payment_id: `F${tag}`, payment_status: 'FAILED' })
  const d = await load(g.id)
  assert.equal(d.status, 'pending')
  assert.equal(d.events?.length, 1)
})

await check('database refuses a duplicate PayFast payment id', async () => {
  const a = await newGift('once')
  const b = await newGift('once')
  const dup = `D${tag}`
  await payload.update({ collection: 'donations', id: a.id, data: { payments: [{ gross: 1, pfPaymentId: dup }] }, overrideAccess: true })
  await assert.rejects(() =>
    payload.update({ collection: 'donations', id: b.id, data: { payments: [{ gross: 1, pfPaymentId: dup }] }, overrideAccess: true }),
  )
})

await check('CSV export: signed-out refused', async () => {
  const { donationsCsvHandler } = await import('../src/lib/donations-csv')
  const res = await donationsCsvHandler({ user: null, payload, url: 'https://x/api/donations/export.csv' } as never)
  assert.equal((res as Response).status, 401)
})
await check('CSV export: user without permission refused, super admin allowed', async () => {
  const { donationsCsvHandler } = await import('../src/lib/donations-csv')
  const base = { payload, url: 'https://x/api/donations/export.csv?mode=sandbox', context: {} }
  const denied = await donationsCsvHandler({ ...base, user: { id: 1, collection: 'users', superAdmin: false, roles: [] } } as never)
  assert.equal((denied as Response).status, 403)
  const allowed = (await donationsCsvHandler({ ...base, user: { id: 1, collection: 'users', superAdmin: true } } as never)) as Response
  assert.equal(allowed.status, 200)
  const text = await allowed.text()
  assert.ok(text.startsWith('Date,Reference,Name,Email'))
  assert.ok(text.includes(`T${tag}-`))
})

// Remove this run's rows so the test database stays clean.
await payload.delete({ collection: 'donations', where: { reference: { like: `T${tag}-` } }, overrideAccess: true })
console.log(`confirm call stub used ${validateCalls} times`)
finish()
