import { createHash, timingSafeEqual } from 'crypto'
import { resolve4 } from 'dns/promises'

import { getServerSideURL } from '@/lib/url'

/**
 * PayFast (https://developers.payfast.co.za/docs) for online giving.
 *
 * Online giving switches itself on once PAYFAST_MERCHANT_ID, PAYFAST_MERCHANT_KEY
 * and PAYFAST_PASSPHRASE are set. PAYFAST_MODE chooses the sandbox (default) or
 * the live site: set it to "live" together with the real credentials.
 */

export type PayfastMode = 'sandbox' | 'live'

export const payfastMode = (): PayfastMode => (process.env.PAYFAST_MODE === 'live' ? 'live' : 'sandbox')

const host = (mode: PayfastMode = payfastMode()) => (mode === 'live' ? 'www.payfast.co.za' : 'sandbox.payfast.co.za')

export const payfastURLs = (mode: PayfastMode = payfastMode()) => ({
  /** Redirect checkout (form POST). */
  process: `https://${host(mode)}/eng/process`,
  /** Onsite (modal) checkout: returns a payment uuid. */
  onsite: `https://${host(mode)}/onsite/process`,
  /** Script that opens the PayFast payment modal. */
  engine: `https://${host(mode)}/onsite/engine.js`,
  /** Server-to-server confirmation of a notification. */
  validate: `https://${host(mode)}/eng/query/validate`,
})

const credentials = () => ({
  merchantId: (process.env.PAYFAST_MERCHANT_ID || '').trim(),
  merchantKey: (process.env.PAYFAST_MERCHANT_KEY || '').trim(),
  // A passphrase is required for subscriptions (monthly gifts), so it is required here too.
  passphrase: (process.env.PAYFAST_PASSPHRASE || '').trim(),
})

/**
 * Code-side release switch for online giving. Kept false (the site shows "Online
 * giving coming soon") until PayFast accepts payments for this merchant account
 * and Arnaud says go, whatever the PAYFAST_* environment variables are set to.
 */
export const ONLINE_GIVING_RELEASED = false

/**
 * True once ONLINE_GIVING_RELEASED is true and all three PayFast secrets are set, and never on a Vercel Preview
 * deployment: previews sit behind Vercel's login (which blocks PayFast's
 * notifications) and their gifts would be reported to the production address.
 */
export const payfastConfigured = () => {
  if (process.env.VERCEL_ENV === 'preview') return false
  const { merchantId, merchantKey, passphrase } = credentials()
  return Boolean(merchantId && merchantKey && passphrase)
}

/** Whether the site offers online giving: released, and PayFast configured. */
export const payfastEnabled = () => ONLINE_GIVING_RELEASED && payfastConfigured()

const PAYFAST_APEX_HOST = 'fsspx.co.za'
/** The one origin PayFast is given for production return, cancel and notify URLs. */
export const PAYFAST_CANONICAL_ORIGIN = 'https://www.fsspx.co.za'

/**
 * The address PayFast is given for return, cancel and notify URLs: the production
 * domain from NEXT_PUBLIC_SERVER_URL. Null (so giving refuses to start) when it is
 * not https, or is a Vercel preview host. Plain http on localhost is allowed in sandbox only.
 */
export const payfastSiteURL = (mode: PayfastMode = payfastMode()): string | null => {
  const base = getServerSideURL()
  try {
    const url = new URL(base)
    if (url.hostname.endsWith('.vercel.app')) return null
    // The apex 308-redirects to www and PayFast does not follow redirects, so its
    // notifications to the apex are lost. Always hand PayFast the canonical www host.
    if (url.protocol === 'https:') {
      return url.hostname === PAYFAST_APEX_HOST ? PAYFAST_CANONICAL_ORIGIN : url.origin
    }
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    return url.protocol === 'http:' && local && mode === 'sandbox' ? url.origin : null
  } catch {
    return null
  }
}

/** PayFast's own page where a giver updates the card on, or cancels, their monthly gift. */
export const manageSubscriptionURL = (token: string, returnURL: string, mode: PayfastMode = payfastMode()) =>
  `https://${host(mode)}/eng/recurring/update/${encodeURIComponent(token)}?return=${encodeURIComponent(returnURL)}`

/** What a notification means for our records. */
export type PaymentOutcome = 'complete' | 'failed' | 'pending' | 'cancelled' | 'unknown'
export const paymentOutcome = (status?: string): PaymentOutcome => {
  switch ((status ?? '').toUpperCase()) {
    case 'COMPLETE':
      return 'complete'
    case 'FAILED':
      return 'failed'
    case 'PENDING':
      return 'pending'
    case 'CANCELLED':
      return 'cancelled'
    default:
      return 'unknown'
  }
}

/** PHP's urlencode(), which PayFast's signature is defined by: spaces as "+", upper-case hex. */
export const pfEncode = (value: string) =>
  encodeURIComponent(value)
    .replace(/[!'()*~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%20/g, '+')

const md5 = (value: string) => createHash('md5').update(value).digest('hex')

/**
 * The order PayFast lists its fields in. The checkout signature is computed over the
 * fields in this order (not alphabetical), skipping blank ones.
 */
const FIELD_ORDER = [
  'merchant_id',
  'merchant_key',
  'return_url',
  'cancel_url',
  'notify_url',
  'name_first',
  'name_last',
  'email_address',
  'cell_number',
  'm_payment_id',
  'amount',
  'item_name',
  'item_description',
  'custom_int1',
  'custom_int2',
  'custom_int3',
  'custom_int4',
  'custom_int5',
  'custom_str1',
  'custom_str2',
  'custom_str3',
  'custom_str4',
  'custom_str5',
  'email_confirmation',
  'confirmation_address',
  'payment_method',
  'subscription_type',
  'billing_date',
  'recurring_amount',
  'frequency',
  'cycles',
  'subscription_notify_email',
  'subscription_notify_webhook',
  'subscription_notify_buyer',
] as const

type Field = (typeof FIELD_ORDER)[number]
export type CheckoutFields = Partial<Record<Field, string>>

/** Name-value pairs in PayFast's order, blanks dropped, values trimmed. */
const orderedPairs = (fields: CheckoutFields) =>
  FIELD_ORDER.flatMap((key) => {
    const value = fields[key]?.trim()
    return value ? [[key, value] as [string, string]] : []
  })

const paramString = (pairs: [string, string][]) => pairs.map(([k, v]) => `${k}=${pfEncode(v)}`).join('&')

const withPassphrase = (params: string, passphrase: string) =>
  passphrase ? `${params}&passphrase=${pfEncode(passphrase)}` : params

/** Checkout signature: MD5 of the ordered, encoded fields plus the passphrase. */
export const checkoutSignature = (fields: CheckoutFields, passphrase = credentials().passphrase) =>
  md5(withPassphrase(paramString(orderedPairs(fields)), passphrase))

/** Adds the merchant credentials and the signature; returns the fields to POST, in order. */
export const signCheckout = (fields: Omit<CheckoutFields, 'merchant_id' | 'merchant_key'>) => {
  const { merchantId, merchantKey, passphrase } = credentials()
  const all: CheckoutFields = { merchant_id: merchantId, merchant_key: merchantKey, ...fields }
  const pairs = orderedPairs(all)
  pairs.push(['signature', md5(withPassphrase(paramString(pairs), passphrase))])
  return pairs
}

/**
 * Asks PayFast for an Onsite (modal) payment id. Returns null when Onsite is
 * unavailable, so the caller can fall back to the redirect checkout.
 */
export const createOnsitePayment = async (pairs: [string, string][]): Promise<string | null> => {
  try {
    const res = await fetch(payfastURLs().onsite, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: paramString(pairs),
      signal: AbortSignal.timeout(10_000),
      cache: 'no-store',
    })
    const text = await res.text()
    if (!res.ok) {
      console.error('PayFast onsite refused the payment:', res.status, summariseError(text))
      return null
    }
    const uuid = (JSON.parse(text) as { uuid?: string }).uuid
    return typeof uuid === 'string' && uuid ? uuid : null
  } catch (error) {
    console.error('PayFast onsite request failed:', error)
    return null
  }
}

/** PayFast's error pages are HTML; keep only the sentence that says what was wrong. */
const summariseError = (html: string) => {
  const text = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
  return text.match(/invalid:.{0,200}/)?.[0] ?? text.slice(0, 200)
}

// ---------------------------------------------------------------------------
// Payment notifications (ITN)
// ---------------------------------------------------------------------------

export type Notification = {
  /** Fields as PayFast posted them, in the order posted. */
  pairs: [string, string][]
  data: Record<string, string>
}

/** Parses the raw ITN body, keeping the order PayFast sent the fields in. */
export const parseNotification = (rawBody: string): Notification => {
  const pairs: [string, string][] = []
  const decode = (s: string) => {
    try {
      return decodeURIComponent(s.replace(/\+/g, ' '))
    } catch {
      return s
    }
  }
  for (const part of rawBody.split('&')) {
    if (!part) continue
    const eq = part.indexOf('=')
    pairs.push(eq === -1 ? [decode(part), ''] : [decode(part.slice(0, eq)), decode(part.slice(eq + 1))])
  }
  return { pairs, data: Object.fromEntries(pairs) }
}

/** Every field before "signature", in the order posted (what PayFast signed). */
const signedPart = (pairs: [string, string][]) => {
  const end = pairs.findIndex(([k]) => k === 'signature')
  return paramString(end === -1 ? pairs : pairs.slice(0, end))
}

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export const validNotificationSignature = ({ pairs, data }: Notification, passphrase = credentials().passphrase) =>
  Boolean(data.signature) && safeEqual(md5(withPassphrase(signedPart(pairs), passphrase)), data.signature.toLowerCase())

export const validMerchant = ({ data }: Notification) => data.merchant_id === credentials().merchantId

const PAYFAST_HOSTS = ['www.payfast.co.za', 'w1w.payfast.co.za', 'w2w.payfast.co.za', 'sandbox.payfast.co.za']

/** Whether the request came from one of PayFast's servers (by their published host names). */
export const fromPayfast = async (ip: string | null) => {
  if (!ip) return false
  const lists = await Promise.all(PAYFAST_HOSTS.map((h) => resolve4(h).catch(() => [] as string[])))
  return lists.flat().includes(ip)
}

/** Asks PayFast to confirm it really sent this notification. */
export const confirmWithPayfast = async (notification: Notification) => {
  try {
    const res = await fetch(payfastURLs().validate, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: signedPart(notification.pairs),
      signal: AbortSignal.timeout(10_000),
      cache: 'no-store',
    })
    return (await res.text()).trim() === 'VALID'
  } catch (error) {
    console.error('PayFast validation request failed:', error)
    return false
  }
}

/** Amounts as PayFast wants them: two decimals, no thousands separator. */
export const formatAmount = (rand: number) => rand.toFixed(2)

/** Today's date in Cape Town, YYYY-MM-DD (the day a monthly gift recurs on). */
export const capeTownDate = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg' }).format(date)
