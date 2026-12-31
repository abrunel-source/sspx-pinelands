// Starting content of the Saint Andrew Society, used by the seed (empty
// database) and by the content migration (existing database).
import type { HomePage, SaintAndrewSociety } from '@/payload-types'

import { ALTAR_PHOTO } from '../lib/society'

export const CREST_ALT =
  'Official crest of the Saint Andrew Society: a gold crown over a blue and white shield with the Sacred Heart, a dark saltire and the motto Ave Cor Mariae'

/** The crest files uploaded for the Society; the statue photo is the chapel's existing one. */
export const CREST_MEDIA = [
  { file: 'sas-crest.webp', alt: CREST_ALT },
  { file: 'sas-crest.png', alt: CREST_ALT },
]

export const societyContent = (media: Record<string, number>): Partial<SaintAndrewSociety> => ({
  meeting: {
    place: '2A St Stephens Road, Pinelands',
    note: 'If you are interested, ask about this month’s meeting, or just come along.',
    toBeConfirmedText: 'Dates shared on WhatsApp',
  },
  hero: {
    motto: 'Ave Cor Mariae',
    heading: 'The Saint Andrew Society',
    intro: 'A worldwide Marian association of young women, meeting each month at our chapel in Pinelands.',
    image: media[ALTAR_PHOTO],
  },
  requests: {
    crest: media['sas-crest.webp'],
    crestFallback: media['sas-crest.png'],
    intro:
      'The Saint Andrew Society (S.A.S.) is a moral union of young women who wish to respond to Our Lord’s two pressing requests made by Our Lady in Fatima:',
    firstRequest: 'God wishes to establish in the world the devotion to my Immaculate Heart.',
    secondRequest: 'You at least try to console me.',
  },
  aims: {
    heading: 'To grow holy, together',
    mainEnd:
      'The main end of the Society is the sanctification of its members, by way of imitating the Blessed Virgin.',
    secondaryIntro: 'Its secondary ends are friendship among young women, and:',
    items: [
      { title: 'Monthly meetings' },
      { title: 'Helping with parish functions', examples: 'processions, Christmas projects, bake sales' },
      { title: 'Amusements', examples: 'walks, camps and other activities' },
      { title: 'Spiritual conferences by the chaplain' },
      { title: 'Special intentions and sacrifices for each month' },
    ],
  },
  groups: {
    heading: 'For young women',
    intro: 'The Sassians, the members of the Society, are aged 12 to 30.',
    items: [{ name: 'Sassians', ages: '12 to 30', text: 'Young women, with the guidance of the chaplain.' }],
  },
  origins: {
    heading: 'From Argentina to the world',
    text: 'The Society was founded in Argentina in 1986. It keeps five mottoes, one for each letter of the name of Mary in Spanish, María.',
    mottoes: [
      { text: 'Ave Cor Mariae', translation: 'Hail, Heart of Mary' },
      { text: 'Omnia per Mariam', translation: 'All things through Mary' },
      { text: 'Keep from me, Mother, whatever would take me from you' },
      { text: 'Mother, may whoever looks at me see you' },
      { text: 'Persevere, and you will triumph' },
    ],
  },
  gallery: { heading: 'In pictures' },
  join: {
    heading: 'Come along',
    text: 'If you, or your daughter, would like to know more, send the chapel a message.',
    buttonLabel: 'Ask about joining',
    contactPhone: '064 880 2882',
  },
  meta: {
    title: 'The Saint Andrew Society · SSPX Cape Town',
    description:
      'A worldwide Marian association of young women aged 12 to 30, meeting each month at the chapel of Our Lady of the Blessed Sacrament in Pinelands, Cape Town.',
  },
})

export const societyHomeTab = (media: Record<string, number>): NonNullable<HomePage['saintAndrewSociety']> => ({
  show: true,
  heading: 'The Saint Andrew Society',
  text: 'A worldwide Marian association of young women who wish to respond to Our Lord’s two requests, made by Our Lady in Fatima. They meet each month at our chapel.',
  image: media[ALTAR_PHOTO],
  buttonLabel: 'Meet the Society',
})
