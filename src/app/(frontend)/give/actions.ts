'use server'

import { randomBytes } from 'crypto'
import { headers } from 'next/headers'

import { type Frequency, validateGift } from '@/lib/giving'
import { getPayloadClient } from '@/lib/payload'
import {
  capeTownDate,
  createOnsitePayment,
  formatAmount,
  payfastEnabled,
  payfastMode,
  payfastSiteURL,
  payfastURLs,
  signCheckout,
} from '@/lib/payfast'
import { checkTicket, hashIP } from '@/lib/spam'

export type { Frequency }

export type DonationStart =
  | { status: 'error'; message: string; errors?: Partial<Record<'amount' | 'name' | 'email' | 'frequency', string>> }
  /** Open the PayFast modal with this payment id. */
  | { status: 'onsite'; uuid: string; engine: string; reference: string }
  /** Post these fields to PayFast (full-page checkout), used when the modal is unavailable. */
  | { status: 'redirect'; action: string; fields: [string, string][]; reference: string }

// At most this many giving windows opened per visitor in 10 minutes.
const PER_SENDER = { max: 8, windowMs: 10 * 60 * 1000 }
const MIN_FILL_MS = 1500

const field = (data: FormData, name: string, max: number) =>
  String(data.get(name) ?? '')
    .trim()
    .slice(0, max)

export async function startDonation(data: FormData): Promise<DonationStart> {
  if (!payfastEnabled()) return { status: 'error', message: 'Online giving is not available yet.' }

  // Hidden field that people never see; bots tend to fill it in.
  if (field(data, 'website', 200)) return { status: 'error', message: 'Please try again.' }

  // Every value is checked here again; the browser's checks are only a convenience.
  const checked = validateGift({
    amount: field(data, 'amount', 20),
    frequency: field(data, 'frequency', 10),
    firstName: field(data, 'firstName', 100),
    lastName: field(data, 'lastName', 100),
    email: field(data, 'email', 100),
  })
  if (!checked.ok) return { status: 'error', message: 'Please check the highlighted fields.', errors: checked.errors }
  const { amount, frequency, firstName, lastName, email } = checked.gift

  // PayFast's return, cancel and notify addresses must be the https production domain.
  const site = payfastSiteURL()
  if (!site) {
    console.error('PayFast giving refused: NEXT_PUBLIC_SERVER_URL must be the https production address.')
    return { status: 'error', message: 'Online giving is not available right now. Please try again later.' }
  }

  // Signed ticket fetched when the window opened (see lib/spam.ts).
  switch (checkTicket(field(data, 'ticket', 200), MIN_FILL_MS)) {
    case 'ok':
      break
    case 'expired':
      return { status: 'error', message: 'This page was open for a long time. Please reload it and try again.' }
    default:
      return { status: 'error', message: 'The page had not finished loading. Please try again.' }
  }

  const requestHeaders = await headers()
  const ipHash = hashIP(requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown')

  const payload = await getPayloadClient()
  const recent = await payload.count({
    collection: 'donations',
    where: {
      ipHash: { equals: ipHash },
      createdAt: { greater_than: new Date(Date.now() - PER_SENDER.windowMs).toISOString() },
    },
    overrideAccess: true,
  })
  if (recent.totalDocs >= PER_SENDER.max) {
    return { status: 'error', message: 'Too many attempts in a short time. Please try again in a few minutes.' }
  }

  const home = await payload.findGlobal({ slug: 'home-page', depth: 0 })
  if (frequency === 'monthly' && home.give?.allowMonthly === false) {
    return { status: 'error', message: 'Monthly giving is not available. Please choose a single gift.' }
  }

  const reference = `G${capeTownDate().replace(/-/g, '')}-${randomBytes(4).toString('hex').toUpperCase()}`
  const name = [firstName, lastName].filter(Boolean).join(' ')

  await payload.create({
    collection: 'donations',
    data: { reference, status: 'pending', frequency, amount, name, email, mode: payfastMode(), ipHash },
    overrideAccess: true,
  })

  const monthly = frequency === 'monthly'
  const pairs = signCheckout({
    return_url: `${site}/give/thank-you?ref=${reference}`,
    cancel_url: `${site}/#give`,
    notify_url: `${site}/payfast/notify`,
    name_first: firstName,
    name_last: lastName,
    email_address: email,
    m_payment_id: reference,
    amount: formatAmount(amount),
    item_name: monthly ? 'Monthly gift to SSPX Cape Town' : 'Gift to SSPX Cape Town',
    item_description: 'Chapel of Our Lady of the Blessed Sacrament, Pinelands',
    custom_str1: frequency,
    ...(monthly
      ? {
          subscription_type: '1',
          // The first gift is taken today and then on the same day each month, until cancelled.
          billing_date: capeTownDate(),
          recurring_amount: formatAmount(amount),
          frequency: '3',
          cycles: '0',
        }
      : {}),
  })

  // The modal only works on https; locally (http) go straight to the full-page checkout.
  const uuid = site.startsWith('https://') ? await createOnsitePayment(pairs) : null
  if (uuid) return { status: 'onsite', uuid, engine: payfastURLs().engine, reference }
  return { status: 'redirect', action: payfastURLs().process, fields: pairs, reference }
}
