import { sql } from '@payloadcms/db-postgres'
import { after } from 'next/server'
import type { Payload } from 'payload'

import { sendChapelAlert, sendDonorThanks, type AlertKind } from '@/lib/donation-mail'
import { getPayloadClient } from '@/lib/payload'
import {
  confirmWithPayfast,
  fromPayfast,
  parseNotification,
  paymentOutcome,
  payfastConfigured,
  validMerchant,
  validNotificationSignature,
} from '@/lib/payfast'
import type { Donation } from '@/payload-types'

export const dynamic = 'force-dynamic'

const ok = () => new Response('OK', { status: 200 })
const rand = (value?: string) => Math.round(Number(value || 0) * 100) / 100
const appendNotes = (existing: string | null | undefined, lines: string[]) =>
  lines.length ? [existing, ...lines].filter(Boolean).join('\n') : existing

/** Runs after the 200 is sent (or straight away outside a request, as in tests). */
const later = (work: () => Promise<unknown>) => {
  const run = () => work().catch((err) => console.error('PayFast follow-up failed', err))
  try {
    after(run)
  } catch {
    void run()
  }
}

type Followup = { kind: AlertKind; gross?: number; thanks?: boolean } | null

/**
 * PayFast's Instant Transaction Notification (ITN): called by PayFast for every
 * payment, every later monthly payment, failures, and when a monthly gift is cancelled.
 * https://developers.payfast.co.za/docs#step_4_confirm_payment
 */
export async function POST(request: Request) {
  // Configured, not "released": a late notification for an earlier gift must still be recorded.
  if (!payfastConfigured()) return new Response('Not configured', { status: 503 })

  const notification = parseNotification(await request.text())
  const { data } = notification

  // Security checks from PayFast's guide. A forged notification never changes a record.
  if (!validNotificationSignature(notification)) {
    console.warn('PayFast notification refused: bad signature', data.m_payment_id)
    return new Response('Bad signature', { status: 400 })
  }
  if (!validMerchant(notification)) {
    console.warn('PayFast notification refused: wrong merchant', data.merchant_id)
    return new Response('Wrong merchant', { status: 400 })
  }
  if (!(await confirmWithPayfast(notification))) {
    console.warn('PayFast notification refused: PayFast did not confirm it', data.m_payment_id)
    return new Response('Not confirmed', { status: 400 })
  }
  const ip = request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null
  const trustedSource = await fromPayfast(ip)

  const payload = await getPayloadClient()
  let result: { donation: Donation; followup: Followup } | null
  try {
    result = await record(payload, data, ip, trustedSource)
  } catch (err) {
    // Not recorded: let PayFast retry the notification later.
    console.error('PayFast notification could not be recorded', err)
    return new Response('Try again', { status: 500 })
  }
  if (result?.followup) {
    const { donation, followup } = result
    later(async () => {
      if (followup.thanks) await sendDonorThanks(payload, donation, followup.gross ?? donation.amount, data.token || donation.token)
      await sendChapelAlert(payload, donation, followup.kind, followup.gross)
    })
  }
  return ok()
}

/**
 * Updates the gift inside one database transaction that first takes a lock on that gift,
 * so two copies of the same notification arriving together are recorded once.
 */
async function record(payload: Payload, data: Record<string, string>, ip: string | null, trustedSource: boolean) {
  const transactionID = await payload.db.beginTransaction()
  if (!transactionID) throw new Error('no transaction')
  const req = { transactionID }
  try {
    const key = data.m_payment_id || data.token || data.pf_payment_id || 'unknown'
    // Postgres advisory lock, released at commit or rollback.
    await (payload.db as unknown as { sessions: Record<string, { db: { execute: (q: unknown) => Promise<unknown> } }> }).sessions[
      transactionID
    ].db.execute(sql`select pg_advisory_xact_lock(hashtext(${'donation:' + key}))`)

    const found = await payload.find({
      collection: 'donations',
      where: data.m_payment_id ? { reference: { equals: data.m_payment_id } } : { token: { equals: data.token || '__none__' } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
      req,
    })
    let donation = found.docs[0]
    // Later monthly payments may arrive without our reference: find them by token.
    if (!donation && data.token) {
      donation = (
        await payload.find({ collection: 'donations', where: { token: { equals: data.token } }, limit: 1, depth: 0, overrideAccess: true, req })
      ).docs[0]
    }
    if (!donation) {
      console.warn('PayFast notification for an unknown gift', data.m_payment_id, data.pf_payment_id)
      await payload.db.commitTransaction(transactionID)
      return null
    }

    const outcome = paymentOutcome(data.payment_status)
    const monthly = donation.frequency === 'monthly'
    const notes: string[] = []
    const events = donation.events ?? []
    let followup: Followup = null
    let update: Partial<Donation> = {}

    if (outcome === 'complete') {
      const payments = donation.payments ?? []
      // PayFast resends a notification until it gets a 200; record each payment once.
      if (payments.some((p) => p.pfPaymentId === data.pf_payment_id)) {
        await payload.db.commitTransaction(transactionID)
        return { donation, followup: null }
      }
      const gross = rand(data.amount_gross)
      let status: Donation['status'] = monthly ? 'active' : 'paid'
      const mismatch = Math.abs(gross - donation.amount) > 0.01
      if (mismatch) {
        status = 'review'
        notes.push(`PayFast reported R${gross.toFixed(2)}, the gift was for R${donation.amount.toFixed(2)}.`)
      }
      if (!trustedSource) {
        status = 'review'
        notes.push(`Notification came from ${ip ?? 'an unknown address'}, not a listed PayFast server (signature and PayFast confirmation were valid).`)
      }
      update = {
        status,
        token: data.token || donation.token,
        totalReceived: rand(String((donation.totalReceived ?? 0) + gross)),
        payments: [
          ...payments,
          { date: new Date().toISOString(), gross, fee: rand(data.amount_fee), net: rand(data.amount_net), pfPaymentId: data.pf_payment_id },
        ],
        notes: appendNotes(donation.notes, notes),
      }
      // Tell the chapel about each new gift (not every later monthly payment); thank the giver once.
      if (payments.length === 0) followup = { kind: 'new', gross, thanks: !mismatch }
    } else if (outcome === 'failed' || outcome === 'pending') {
      const kind = outcome
      if (!events.some((e) => e.kind === kind && e.pfPaymentId === (data.pf_payment_id || null))) {
        update = {
          events: [...events, { date: new Date().toISOString(), kind, pfPaymentId: data.pf_payment_id || null }],
          // A failed monthly payment is flagged; an unpaid single gift just stays "Started".
          ...(kind === 'failed' && monthly && donation.status !== 'cancelled' ? { status: 'failed' as const } : {}),
          notes: appendNotes(donation.notes, [`${kind === 'failed' ? 'Payment failed' : 'Payment pending'} ${new Date().toISOString().slice(0, 10)}.`]),
        }
        if (kind === 'failed' || monthly) followup = { kind }
      }
    } else if (outcome === 'cancelled') {
      if (monthly && donation.status !== 'cancelled') {
        update = {
          status: 'cancelled',
          events: [...events, { date: new Date().toISOString(), kind: 'cancelled', pfPaymentId: data.pf_payment_id || null }],
          notes: appendNotes(donation.notes, [`Cancelled ${new Date().toISOString().slice(0, 10)}.`]),
        }
        followup = { kind: 'cancelled' }
      }
    } else {
      console.warn('PayFast notification with an unknown payment_status', data.payment_status)
    }

    if (Object.keys(update).length) {
      donation = await payload.update({ collection: 'donations', id: donation.id, data: update, overrideAccess: true, req })
    }
    await payload.db.commitTransaction(transactionID)
    return { donation, followup }
  } catch (err) {
    await payload.db.rollbackTransaction(transactionID)
    throw err
  }
}
