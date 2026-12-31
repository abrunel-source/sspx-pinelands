import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { MediaImage } from '@/components/site/MediaImage'
import { Divider } from '@/components/site/Ornament'
import { Crest, JoinLink, JoinNumber, LadyFrame, meetingText } from '@/components/site/Society'
import { getSaintAndrewSociety } from '@/lib/queries'
import { SOCIETY_PATH, consentedPhotos } from '@/lib/society'

// Cached indefinitely: refreshed when an editor publishes (src/hooks/revalidate.ts) and daily by
// /cron/daily, which is what takes a past meeting date down.
export const revalidate = false

const TITLE = 'The Saint Andrew Society'

export async function generateMetadata(): Promise<Metadata> {
  const society = await getSaintAndrewSociety()
  if (!society) return {}
  const image =society.meta?.image && typeof society.meta.image === 'object' ? society.meta.image : null
  return {
    title: society.meta?.title ? { absolute: society.meta.title } : society.hero?.heading || TITLE,
    description: society.meta?.description || society.hero?.intro || undefined,
    alternates: { canonical: SOCIETY_PATH },
    openGraph: image?.url ? { images: [{ url: image.url }] } : undefined,
  }
}

const Rose = ({ size }: { size: number }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src="/ornaments/rose-window.svg" alt="" aria-hidden="true" className="rose-window" width={size} height={size} />
)

export default async function SaintAndrewSocietyPage() {
  const society = await getSaintAndrewSociety()
  if (!society) notFound()
  const { meeting, hero, requests, aims, groups, origins, gallery, join } = society
  const aimPhotos = (aims?.photos ?? []).filter((p) => p.image && typeof p.image === 'object')
  const ages = groups?.items ?? []
  const pictures = consentedPhotos(gallery?.photos)
  const joinImage = join?.image && typeof join.image === 'object' ? join.image : null

  return (
    <div className="sas-page">
      {/* Welcome */}
      <div className="sas-hero-wrap">
        <section className="sas-hero pat-navy on-dark" aria-labelledby="sas-title">
          <div className="rose-clip">
            <Rose size={900} />
          </div>
          <div className="container">
            <div className="sas-hero-copy">
              {hero?.motto && (
                <p className="sas-motto" lang="la">
                  {hero.motto}
                </p>
              )}
              <h1 id="sas-title">{hero?.heading || TITLE}</h1>
              <Divider light />
              {hero?.intro && <p className="sas-hero-sub">{hero.intro}</p>}
              <div className="actions">
                <a href="#meeting" className="btn btn-gold">
                  Next meeting
                </a>
                <JoinLink join={join} className="btn btn-outline-gold" />
              </div>
            </div>
            <LadyFrame image={hero?.image} priority />
          </div>
        </section>
      </div>

      {/* The two requests */}
      <section className="sas-requests pat-cream" aria-label="The two requests of Fatima">
        <div className="container">
          <Crest requests={requests} sizes="(max-width: 640px) 176px, 300px" />
          <div>
            {requests?.intro && <p className="sas-requests-lead">{requests.intro}</p>}
            {(requests?.firstRequest || requests?.secondRequest) && (
              <blockquote>
                {requests.firstRequest && <p>“{requests.firstRequest}”</p>}
                {requests.secondRequest && <p>“{requests.secondRequest}”</p>}
              </blockquote>
            )}
          </div>
        </div>
      </section>

      {/* Aims */}
      <section id="aims" className="sas-aims" aria-labelledby="aims-heading">
        <div className={`container${aimPhotos.length ? '' : ' no-photos'}`}>
          <div>
            <h2 id="aims-heading" className="display">
              {aims?.heading}
            </h2>
            <Divider />
            {aims?.mainEnd && <p className="sas-main-end">{aims.mainEnd}</p>}
            {aims?.secondaryIntro && <p className="sas-ends-lead">{aims.secondaryIntro}</p>}
            {aims?.items && aims.items.length > 0 && (
              <ul className="sas-ends">
                {aims.items.map((item) => (
                  <li key={item.id}>
                    {item.title}
                    {item.examples && <small>{item.examples}</small>}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {aimPhotos.length > 0 && (
            <div className="sas-photos">
              {aimPhotos.map((photo, i) => (
                <figure key={photo.id} className={`p-${i + 1}`}>
                  <MediaImage
                    media={photo.image}
                    sizes="(max-width: 640px) 50vw, 300px"
                  />
                  {photo.caption && <figcaption>{photo.caption}</figcaption>}
                </figure>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Ages */}
      <section id="groups" className="sas-ages" aria-labelledby="ages-heading">
        <div className="container">
          <div>
            <h2 id="ages-heading" className="display">
              {groups?.heading}
            </h2>
            <Divider />
            {groups?.intro && <p className="lede">{groups.intro}</p>}
          </div>
          <div className={`sas-arches${ages.length === 1 ? ' is-single' : ''}`}>
            {ages.map((group, i) => {
              const first = i === 0 && ages.length > 1
              return (
                <div key={group.id} className={`sas-arch ${first ? 'is-first' : 'is-main pat-navy'}`}>
                  <p className="age">
                    <small>ages</small>
                    {group.ages}
                  </p>
                  <h3>{group.name}</h3>
                  {group.text && <p>{group.text}</p>}
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Next meeting */}
      <div className="sas-meeting-wrap" id="meeting">
        <section className="sas-meeting pat-navy on-dark" aria-labelledby="meeting-heading">
          <Rose size={860} />
          <div className="sas-meeting-inner">
            <h2 id="meeting-heading">Next meeting</h2>
            <Divider light />
            <p className="sas-date">{meetingText(meeting)}</p>
            {meeting?.place && <p className="sas-where">{meeting.place}</p>}
            {meeting?.note && <p className="sas-meeting-note">{meeting.note}</p>}
            <div className="actions">
              <a href="/#contact" className="btn btn-gold">
                Contact the chapel
              </a>
            </div>
          </div>
        </section>
      </div>

      {/* Origins and mottoes */}
      <section className="sas-origins" aria-labelledby="origins-heading">
        <div className="container">
          <h2 id="origins-heading" className="display">
            {origins?.heading}
          </h2>
          <Divider />
          {origins?.text && <p className="lede">{origins.text}</p>}
          {origins?.mottoes && origins.mottoes.length > 0 && (
            <ul className="sas-mottoes">
              {origins.mottoes.map((motto) => (
                <li key={motto.id}>
                  {motto.translation ? (
                    <>
                      <i lang="la">{motto.text}</i>
                      <span>{motto.translation}</span>
                    </>
                  ) : (
                    motto.text
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Pictures: hidden until there is a photo with consent */}
      {pictures.length > 0 && (
        <section className="sas-gallery" aria-labelledby="gallery-heading">
          <div className="container">
            <div>
              <h2 id="gallery-heading" className="display">
                {gallery?.heading}
              </h2>
              <Divider />
              {gallery?.intro && <p className="lede">{gallery.intro}</p>}
            </div>
            <div className="sas-frames">
              {pictures.map((photo) => (
                <figure key={photo.id} className="sas-frame">
                  <MediaImage media={photo.image} sizes="(max-width: 640px) 50vw, 240px" />
                  {photo.caption && <figcaption>{photo.caption}</figcaption>}
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Come along */}
      <section className={`sas-join${joinImage ? '' : ' no-photo'}`} aria-labelledby="join-heading">
        <div className="sas-join-copy">
          <h2 id="join-heading" className="display">
            {join?.heading}
          </h2>
          <Divider />
          {join?.text && <p className="lede">{join.text}</p>}
          <div className="actions">
            <JoinLink join={join} className="btn btn-wine" />
            <a href="/#visit" className="text-link">
              Find the chapel
            </a>
          </div>
          <JoinNumber join={join} />
          {join?.safeguarding && <p className="sas-safeguarding">{join.safeguarding}</p>}
        </div>
        {joinImage && <MediaImage media={joinImage} className="sas-join-photo" sizes="100vw" />}
      </section>
    </div>
  )
}
