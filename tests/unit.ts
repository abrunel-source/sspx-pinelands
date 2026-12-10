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
await check('giving is off on a Vercel Preview and without credentials', () => {
  assert.equal(pf.payfastEnabled(), true)
  process.env.VERCEL_ENV = 'preview'
  assert.equal(pf.payfastEnabled(), false)
  delete process.env.VERCEL_ENV
  const key = process.env.PAYFAST_MERCHANT_KEY
  process.env.PAYFAST_MERCHANT_KEY = ''
  assert.equal(pf.payfastEnabled(), false)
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

// ---- Fr Charnock's daily notes ----------------------------------------------------
const { parseCharnockEmail } = await import('../src/lib/charnock')
const notes = {
  subject: '10 December: St. Melchiades, Pope and Martyr - (1) From Dom Guéranger\'s The Liturgical Year (2) Chris Jackson writes.',
  date: '2026-12-10T18:09:16Z',
  body: [
    "(1) From Dom Guéranger's The Liturgical Year -",
    '',
    'The Church makes a commemoration, on this same day within the octave, of',
    'the holy Pope Melchiades. This illustrious Pontiff, whom St. Augustine',
    'calls the true child of peace.',
    '',
    '*Prayer*',
    'Infirmitatem nostram respice. Amen.',
    '(2) Chris Jackson writes -',
    'He Lived to See the Triumph of the Cross',
    '<https://substack.com/app-link/post?x=1>',
    'After the Roman persecutions, an African pope witnessed a victory.',
    '',
    '',
    '<https://substack.com/redirect/abc>',
    'Pope',
    'St. Melchiades, illustration from a book of 1911. The African pontiff',
    'governed the Church.',
    '',
    'In his *Ecclesiastical History*, Eusebius preserves a letter.',
    '',
    '*Sources*',
    '',
    '   -',
    '',
    '   Eusebius, *Ecclesiastical',
    '   History <https://substack.com/redirect/def>*,',
    '   Book X',
    '   <https://substack.com/redirect/def>',
    '   .',
  ].join('\r\n'),
}
await check('Charnock email: one post per part, in The Liturgical Year', () => {
  const posts = parseCharnockEmail(notes)
  assert.equal(posts.length, 2)
  assert.equal(posts[0].title, "St. Melchiades, Pope and Martyr: from Dom Guéranger's The Liturgical Year")
  assert.equal(posts[1].title, 'Chris Jackson writes: He Lived to See the Triumph of the Cross')
  for (const p of posts) {
    assert.equal(p.category, 'liturgical-year')
    assert.equal(p.author, 'Fr. Gregory Charnock')
    assert.equal(p.publishedAt.slice(0, 10), '2026-12-10')
    assert.ok(p.html.endsWith("<em>From Fr. Gregory Charnock's daily notes, 10 December 2026.</em></p>"))
  }
})
await check('Charnock email: lines unwrapped, headings bold, links and image words removed', () => {
  const [a, b] = parseCharnockEmail(notes)
  assert.ok(a.html.includes('<p>The Church makes a commemoration, on this same day within the octave, of the holy Pope Melchiades.'))
  assert.ok(a.html.includes('<h2>Prayer</h2>'))
  assert.ok(!/https?:|substack|<p>Pope<\/p>/.test(a.html + b.html))
  assert.ok(b.html.includes('<p><em>St. Melchiades, illustration from a book of 1911. The African pontiff governed the Church.</em></p>'))
  assert.ok(b.html.includes('In his <em>Ecclesiastical History</em>, Eusebius preserves a letter.'))
  assert.ok(b.html.includes('<li>Eusebius, <em>Ecclesiastical History</em>, Book X.</li>'))
  assert.ok(a.excerpt.startsWith('The Church makes a commemoration') && !a.excerpt.includes('<'))
  assert.equal(a.slug, 'st-melchiades-pope-and-martyr-from-dom-gueranger-s-the-liturgical-year')
})
const { substackPostId, substackImages } = await import('../src/lib/substack')
const { placeImages } = await import('../src/lib/charnock-images')
const { metaTitleOf, metaDescriptionOf } = await import('../src/lib/charnock')
const cdn = (file: string) => `https://substackcdn.com/image/fetch/$s_!x!,w_1456,c_limit,f_auto/https%3A%2F%2Fbucket.s3.amazonaws.com%2Fpublic%2Fimages%2F${file}`
const substackBody =
  `<figure><img src="${cdn('a_432x625.jpeg')}" alt=""><figcaption>St. Melchiades, illustration from a book of 1911. The African pontiff governed the Church. Public domain.</figcaption></figure>` +
  `<p>Text</p><figure><img src="${cdn('b_1426x1050.jpeg')}" alt="An arch"><figcaption>The Arch of Constantine in Rome, dedicated in 315 to commemorate the victory. Photo: X.</figcaption></figure>`
await check('Substack: post id from the email link, pictures with full-size URL and caption', () => {
  assert.equal(substackPostId('<https://substack.com/app-link/post?publication_id=4940692&post_id=228643095&utm=x>'), '228643095')
  assert.equal(substackPostId('no link'), null)
  const imgs = substackImages(substackBody)
  assert.equal(imgs.length, 2)
  assert.equal(imgs[0].url, 'https://bucket.s3.amazonaws.com/public/images/a_432x625.jpeg')
  assert.ok(imgs[0].caption.endsWith('Public domain.'))
  assert.equal(imgs[0].alt, 'St. Melchiades') // no alt on Substack: first clause of the caption
  assert.equal(imgs[1].alt, 'An arch')
})
await check('Charnock email: pictures go to the "writes" part only; first is the cover, the rest replace their caption', () => {
  const pics = substackImages(substackBody)
  const [a, b] = parseCharnockEmail(notes, pics)
  assert.equal(a.images?.length, 0)
  assert.equal(b.images?.length, 2)
  const para = (t: string) => ({ type: 'paragraph', children: [{ type: 'text', text: t }] })
  const content = { root: { children: [para('Intro text that is long enough to be a paragraph of its own.'), para(b.images![0].caption.replace(' Public domain.', '')), para('Other'), para(b.images![1].caption.replace(' Photo: X.', ''))] } }
  const { content: out, unplaced } = placeImages(content, b.images!, { [b.images![0].name]: 11, [b.images![1].name]: 12 })
  const kinds = out.root.children.map((n) => n.type)
  assert.deepEqual(kinds, ['paragraph', 'paragraph', 'upload']) // cover caption removed, second replaced
  assert.equal((out.root.children[2] as { value?: number }).value, 12)
  assert.equal(unplaced.length, 0)
  // Run again on the result: nothing left to replace.
  assert.deepEqual(placeImages(out, b.images!, { [b.images![0].name]: 11, [b.images![1].name]: 12 }).content.root.children.length, 3)
})
await check('Charnock meta: title at most 60 with the site name, description 120 to 160', () => {
  assert.equal(metaTitleOf('Chris Jackson writes: He Lived to See the Triumph of the Cross'), 'He Lived to See the Triumph of the Cross · SSPX Cape Town')
  assert.equal(metaTitleOf("St. Melchiades, Pope and Martyr: from Dom Guéranger's The Liturgical Year"), 'St. Melchiades, Pope and Martyr · SSPX Cape Town')
  const long = metaTitleOf('A very long title that goes on and on well past the limit of sixty characters')
  assert.ok(long.length <= 60 && long.endsWith(' · SSPX Cape Town'))
  for (const t of ['Short.', 'word '.repeat(60)]) {
    const d = metaDescriptionOf(t)
    assert.ok(d.length >= 120 || t === 'Short.', d)
    assert.ok(d.length <= 160)
  }
  assert.ok(metaDescriptionOf(notes.body.slice(0, 99)).length >= 120)
})
await check('Charnock email: a message that is not the daily notes is refused', () => {
  assert.throws(() => parseCharnockEmail({ subject: 'Hello', body: 'No parts here.' }), /daily notes/)
})

finish()
