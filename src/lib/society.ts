// Pure helpers for the Saint Andrew Society section and page.

export const SOCIETY_PATH = '/saint-andrew-society'

export const JOIN_MESSAGE = 'Hello, I would like to ask about joining the Saint Andrew Society'

/** The statue photo the design crops into an upright arch (src/seed/media). */
export const ALTAR_PHOTO = 'hero-altar.jpg'

export const ALTAR_CROP_ALT = 'The statue of Our Lady beside the altar in the chapel, with blue hydrangeas'

/**
 * A WhatsApp link with the opening message filled in. A local South African
 * number ("064 …") gets the country code. Null when there is no usable number.
 */
export const whatsappHref = (phone?: string | null): string | null => {
  const digits = (phone ?? '').replace(/\D/g, '').replace(/^00/, '')
  const international = digits.startsWith('0') ? `27${digits.slice(1)}` : digits.replace(/^270/, '27')
  if (international.length < 10) return null
  return `https://wa.me/${international}?text=${encodeURIComponent(JOIN_MESSAGE)}`
}

/** The Society is separate from the chapel: all its enquiries go to its leader on WhatsApp. */
export const LEADER_PHONE = '064 880 2882'
export const LEADER_WHATSAPP = whatsappHref(LEADER_PHONE)!

/** The public wording never names the leader. */
export const CONTACT_LABEL = 'WhatsApp the SAS leader'

export const JOIN_TEXT = 'If you, or your daughter, would like to know more, send the SAS leader a message on WhatsApp.'

/** Where every Society contact link goes: the number in the CMS, or the leader's when it has none. */
export const contactHref = (phone?: string | null): string => whatsappHref(phone) ?? LEADER_WHATSAPP

const capeTownDay = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg' }).format(date)

/**
 * The date to show for the next meeting, or null when none is set or its day
 * (Cape Town time) is over, so an old meeting never stays up.
 */
export const upcomingMeeting = (startsAt?: string | null, now: Date = new Date()): string | null => {
  if (!startsAt) return null
  const start = new Date(startsAt)
  if (Number.isNaN(start.getTime()) || capeTownDay(start) < capeTownDay(now)) return null
  return startsAt
}

/** Only photos whose consent box is ticked are ever shown (drafts skip validation). */
export const consentedPhotos = <T extends { consentConfirmed?: boolean | null; image?: unknown }>(
  photos?: T[] | null,
): T[] => (photos ?? []).filter((p) => p.consentConfirmed === true && Boolean(p.image))

export const validateConsent = (value: unknown) =>
  value === true || 'Tick this box to confirm that parents agreed in writing, or remove the photo.'
