// Pieces shared by the home page section and the Saint Andrew Society page.
import { getImageProps } from 'next/image'

import type { Media, SaintAndrewSociety } from '@/payload-types'
import { ALTAR_CROP_ALT, ALTAR_PHOTO, upcomingMeeting, whatsappHref } from '@/lib/society'
import { formatEventWhen } from '@/lib/format'

import { MediaImage, toSrc } from './MediaImage'

const asMedia = (value: unknown): Media | null =>
  value && typeof value === 'object' && (value as Media).url ? (value as Media) : null

/** The crest: WebP where the browser takes it, the PNG copy otherwise. */
export const Crest = ({
  requests,
  sizes,
  alt,
  eager = false,
}: {
  requests: SaintAndrewSociety['requests']
  sizes: string
  alt?: string
  eager?: boolean
}) => {
  const crest = asMedia(requests?.crest)
  if (!crest) return null
  const fallback = asMedia(requests?.crestFallback) ?? crest
  const props = (media: Media) =>
    getImageProps({
      src: toSrc(media.url!),
      alt: alt ?? media.alt,
      width: media.width ?? 432,
      height: media.height ?? 590,
      sizes,
      loading: eager ? 'eager' : 'lazy',
    }).props
  const main = props(crest)
  const { alt: fallbackAlt, ...img } = props(fallback)
  return (
    <picture>
      <source type={crest.mimeType ?? 'image/webp'} srcSet={main.srcSet} sizes={sizes} />
      <img {...img} alt={fallbackAlt} className="crest" />
    </picture>
  )
}

/** The photo in the arch. The chapel's altar photo is cropped to the statue of Our Lady. */
export const LadyFrame = ({ image, priority }: { image: unknown; priority?: boolean }) => {
  const media = asMedia(image)
  if (!media) return null
  const altar = media.filename === ALTAR_PHOTO
  return (
    <figure className="lady-frame">
      <div className={`lady${altar ? ' is-altar' : ''}`}>
        <MediaImage
          media={media}
          alt={altar ? ALTAR_CROP_ALT : undefined}
          priority={priority}
          // The crop shows under a fifth of the altar photo's width, so ask for a large file.
          sizes={altar ? '(max-width: 640px) 1300px, 2400px' : '(max-width: 640px) 270px, 490px'}
        />
      </div>
    </figure>
  )
}

export const meetingText = (meeting: SaintAndrewSociety['meeting'], now?: Date): string => {
  const date = upcomingMeeting(meeting?.startsAt, now)
  return date ? formatEventWhen(date) : meeting?.toBeConfirmedText || 'Dates shared on WhatsApp'
}

/** “Ask about joining”: WhatsApp with the message filled in, or the contact form without a number. */
export const JoinLink = ({ join, className }: { join: SaintAndrewSociety['join']; className: string }) => (
  <a href={whatsappHref(join?.contactPhone) ?? '/#contact'} className={className}>
    {join?.buttonLabel || 'Ask about joining'}
  </a>
)

export const JoinNumber = ({ join }: { join: SaintAndrewSociety['join'] }) => {
  const href = whatsappHref(join?.contactPhone)
  if (!href) return null
  return (
    <p className="sas-phone">
      WhatsApp <a href={href}>{join?.contactPhone}</a>
    </p>
  )
}
