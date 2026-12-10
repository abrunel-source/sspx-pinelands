import type { Donation } from '@/payload-types'
import { brandedEmail, escapeHTML } from '@/lib/email'
import { getPayloadClient } from '@/lib/payload'
import {
  confirmWithPayfast,
  fromPayfast,
  parseNotification,
  payfastEnabled,
  validMerchant,
  validNotificationSignature,
} from '@/lib/payfast'
import { getServerSideURL } from '@/lib/url'

export const dynamic = 'force-dynamic'

const ok = () => new Response('OK', { status: 200 })
const rand = (value?: string) => Math.round(Number(value || 0) * 100) / 100

/**
 * PayFast's Instant Transaction Notification (ITN): called by PayFast for every
 * payment, every later monthly payment, and when a monthly gift is cancelled.
 * https://developers.payfast.co.za/docs#step_4_confirm_payment
 */
export async function POST(request: Request) {
  if (!payfastEnabled()) return new Response('Not configured', { status: 503 })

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
  const found = await payload.find({
    collection: 'donations',
    where: data.m_payment_id
      ? { reference: { equals: data.m_payment_id } }
      : { token: { equals: data.token || '__none__' } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const donation = found.docs[0]
  if (!donation) {
    console.warn('PayFast notification for an unknown gift', data.m_payment_id, data.pf_payment_id)
    return ok()
  }

  const notes: string[] = []
  const monthly = donation.frequency === 'monthly'

  if (data.payment_status === 'COMPLETE') {
    const payments = donation.payments ?? []
    // PayFast resends a notification until it gets a 200; record each payment once.
    if (payments.some((p) => p.pfPaymentId === data.pf_payment_id)) return ok()

    const gross = rand(data.amount_gross)
    let status: Donation['status'] = monthly ? 'active' : 'paid'
    if (Math.abs(gross - donation.amount) > 0.01) {
      status = 'review'
      notes.push(`PayFast reported R${gross.toFixed(2)}, the gift was for R${donation.amount.toFixed(2)}.`)
    }
    if (!trustedSource) {
      status = 'review'
      notes.push(`Notification came from ${ip ?? 'an unknown address'}, not a listed PayFast server (signature and PayFast confirmation were valid).`)
    }

    await payload.update({
      collection: 'donations',
      id: donation.id,
      data: {
        status,
        token: data.token || donation.token,
        totalReceived: rand(String((donation.totalReceived ?? 0) + gross)),
        payments: [
          ...payments,
          {
            date: new Date().toISOString(),
            gross,
            fee: rand(data.amount_fee),
            net: rand(data.amount_net),
            pfPaymentId: data.pf_payment_id,
          },
        ],
        notes: appendNotes(donation.notes, notes),
      },
      overrideAccess: true,
    })

    // Tell the chapel about each new gift (not every later monthly payment).
    if (payments.length === 0) await notifyChapel(donation, 'new', gross)
    return ok()
  }

  if (data.payment_status === 'CANCELLED' && monthly && donation.status !== 'cancelled') {
    await payload.update({
      collection: 'donations',
      id: donation.id,
      data: { status: 'cancelled', notes: appendNotes(donation.notes, [`Cancelled ${new Date().toISOString().slice(0, 10)}.`]) },
      overrideAccess: true,
    })
    await notifyChapel(donation, 'cancelled')
  }

  return ok()
}

const appendNotes = (existing: string | null | undefined, lines: string[]) =>
  lines.length ? [existing, ...lines].filter(Boolean).join('\n') : existing

async function notifyChapel(donation: Donation, kind: 'new' | 'cancelled', gross?: number) {
  const payload = await getPayloadClient()
  try {
    const settings = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
    const monthly = donation.frequency === 'monthly'
    const amount = `R${(gross ?? donation.amount).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}`
    const test = donation.mode === 'sandbox' ? ' (test payment)' : ''
    const subject =
      kind === 'new'
        ? `New ${monthly ? 'monthly ' : ''}gift of ${amount}${test}`
        : `Monthly gift cancelled${test}: ${donation.name || donation.email}`
    await payload.sendEmail({
      to: settings.formsRecipient,
      subject,
      html: brandedEmail({
        heading: kind === 'new' ? `A new ${monthly ? 'monthly ' : ''}gift` : 'A monthly gift was cancelled',
        body: [
          ['From', donation.name],
          ['Email', donation.email],
          ['Amount', monthly ? `${amount} a month` : amount],
          ['Reference', donation.reference],
        ]
          .filter(([, v]) => v)
          .map(([label, value]) => `<p style="margin:0 0 6px;"><strong>${label}:</strong> ${escapeHTML(String(value))}</p>`)
          .join(''),
        button: { label: 'Open in the admin panel', url: `${getServerSideURL()}/admin/collections/donations/${donation.id}` },
      }),
    })
  } catch (err) {
    // The gift is recorded either way.
    payload.logger.error({ err }, 'Could not send donation email')
  }
}
