import type { Payload } from 'payload'

import type { Donation, SiteSetting } from '@/payload-types'
import { brandedEmail, escapeHTML } from '@/lib/email'
import { manageSubscriptionURL } from '@/lib/payfast'
import { getServerSideURL } from '@/lib/url'

/** Who hears about gifts: the Site settings field, then DONATIONS_ALERT_EMAIL, then the forms address. */
export const alertRecipient = (settings: Pick<SiteSetting, 'donationsRecipient' | 'formsRecipient'>) =>
  settings.donationsRecipient?.trim() || process.env.DONATIONS_ALERT_EMAIL?.trim() || settings.formsRecipient

export const rands = (n: number) => `R${n.toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const lines = (rows: [string, string | undefined | null][]) =>
  rows
    .filter(([, v]) => v)
    .map(([label, value]) => `<p style="margin:0 0 6px;"><strong>${escapeHTML(label)}:</strong> ${escapeHTML(String(value))}</p>`)
    .join('')

export type AlertKind = 'new' | 'cancelled' | 'failed' | 'pending'

export const chapelAlert = (donation: Donation, kind: AlertKind, gross?: number) => {
  const monthly = donation.frequency === 'monthly'
  const amount = rands(gross ?? donation.amount)
  const test = donation.mode === 'sandbox' ? ' (test payment)' : ''
  const who = donation.name || donation.email
  const subject = {
    new: `New ${monthly ? 'monthly ' : ''}gift of ${amount}${test}`,
    cancelled: `Monthly gift cancelled${test}: ${who}`,
    failed: `Gift payment FAILED${test}: ${who}`,
    pending: `Gift payment pending${test}: ${who}`,
  }[kind]
  const heading = {
    new: `A new ${monthly ? 'monthly ' : ''}gift`,
    cancelled: 'A monthly gift was cancelled',
    failed: 'A gift payment failed',
    pending: 'A gift payment is pending',
  }[kind]
  const extra =
    kind === 'failed'
      ? '<p style="margin:12px 0 0;">PayFast could not take this payment. For a monthly gift PayFast retries and emails the giver; you may wish to contact them.</p>'
      : ''
  const html = brandedEmail({
    heading,
    body:
      lines([
        ['From', donation.name],
        ['Email', donation.email],
        ['Amount', monthly ? `${amount} a month` : amount],
        ['Reference', donation.reference],
      ]) + extra,
    button: { label: 'Open in the admin panel', url: `${getServerSideURL()}/admin/collections/donations/${donation.id}` },
  })
  return { subject, html }
}

/** Our own thank-you to the giver. PayFast also emails its own payment receipt; this is not a tax certificate. */
export const donorThanks = (donation: Donation, gross: number, token?: string | null) => {
  const monthly = donation.frequency === 'monthly'
  const site = getServerSideURL()
  const first = (donation.name || '').split(' ')[0]
  const manage = monthly && token ? manageSubscriptionURL(token, `${site}/give/thank-you?ref=${donation.reference}`, donation.mode === 'live' ? 'live' : 'sandbox') : null
  const body =
    `<p style="margin:0 0 12px;">${first ? `Dear ${escapeHTML(first)}, t` : 'T'}hank you for your ${monthly ? 'monthly ' : ''}gift of <strong>${escapeHTML(rands(gross))}</strong>${monthly ? ' a month' : ''} to the chapel. May God reward you.</p>` +
    lines([['Reference', donation.reference]]) +
    '<p style="margin:12px 0 0;">PayFast sends its own payment receipt separately. This email is a thank-you and is not a tax certificate.</p>' +
    (monthly
      ? `<p style="margin:12px 0 0;"><strong>Your monthly gift.</strong> It is charged on the same day each month until you stop it. ` +
        (manage
          ? `To change the card or cancel it, use your PayFast email, or this PayFast page: <a href="${escapeHTML(manage)}">manage my monthly gift</a>. `
          : 'To change the card or cancel it, use the link in your PayFast email. ') +
        `You can also write to us and we will cancel it for you.</p>`
      : '')
  return {
    subject: `Thank you for your gift${donation.mode === 'sandbox' ? ' (test)' : ''}`,
    html: brandedEmail({ heading: 'Thank you', body }),
  }
}

export const sendChapelAlert = async (payload: Payload, donation: Donation, kind: AlertKind, gross?: number) => {
  try {
    const settings = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
    await payload.sendEmail({ to: alertRecipient(settings), ...chapelAlert(donation, kind, gross) })
  } catch (err) {
    // The gift is recorded either way.
    payload.logger.error({ err }, 'Could not send donation alert')
  }
}

export const sendDonorThanks = async (payload: Payload, donation: Donation, gross: number, token?: string | null) => {
  try {
    const settings = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
    await payload.sendEmail({
      to: donation.email,
      replyTo: settings.email,
      ...donorThanks(donation, gross, token),
    })
  } catch (err) {
    payload.logger.error({ err }, 'Could not send donor thank-you')
  }
}
