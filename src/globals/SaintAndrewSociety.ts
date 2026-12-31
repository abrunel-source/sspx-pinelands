import type { Field, GlobalConfig } from 'payload'

import { enforceGlobalPublish, globalAccess, publishedOrNotFound } from '../access/permissions'
import { revalidateGlobal } from '../hooks/revalidate'
import { SOCIETY_PATH, validateConsent } from '../lib/society'
import { TAGS } from '../lib/tags'
import { previewPath } from '../lib/url'

const image = (name: string, label: string, description?: string): Field => ({
  name,
  label,
  type: 'upload',
  relationTo: 'media',
  admin: description ? { description } : undefined,
})

export const SaintAndrewSociety: GlobalConfig = {
  slug: 'saint-andrew-society',
  label: 'Saint Andrew Society',
  admin: {
    group: 'Content',
    description:
      'The Saint Andrew Society’s own page. The home page section reads the meeting date, ages and crest from here. Changes autosave as a draft; press Publish to put them live.',
    livePreview: { url: () => previewPath(SOCIETY_PATH) },
    preview: () => previewPath(SOCIETY_PATH),
  },
  access: globalAccess('saint-andrew-society', 'published'),
  hooks: {
    beforeOperation: [publishedOrNotFound('saint-andrew-society')],
    beforeChange: [enforceGlobalPublish('saint-andrew-society')],
    afterChange: [revalidateGlobal(TAGS.saintAndrewSociety)],
  },
  versions: { drafts: { autosave: { interval: 800 } }, max: 30 },
  fields: [
    {
      type: 'tabs',
      tabs: [
        // First because it is the only part that changes every month.
        {
          name: 'meeting',
          label: 'Next meeting',
          fields: [
            {
              name: 'startsAt',
              label: 'Date and time of the next meeting',
              type: 'date',
              admin: {
                date: { pickerAppearance: 'dayAndTime', displayFormat: 'd MMMM yyyy, HH:mm' },
                description:
                  'When this date has passed, the website shows the “no date” text instead. Nobody has to remove it.',
              },
            },
            { name: 'place', type: 'text', defaultValue: '2A St Stephens Road, Pinelands' },
            {
              name: 'note',
              label: 'Note under the date',
              type: 'textarea',
              defaultValue: 'If you are interested, ask about this month’s meeting, or just come along.',
            },
            {
              name: 'toBeConfirmedText',
              label: 'Text when no date is set',
              type: 'text',
              defaultValue: 'Dates shared on WhatsApp',
            },
          ],
        },
        {
          name: 'hero',
          label: 'Welcome',
          fields: [
            { name: 'motto', label: 'Line above the heading', type: 'text', defaultValue: 'Ave Cor Mariae' },
            { name: 'heading', type: 'text', required: true, defaultValue: 'The Saint Andrew Society' },
            {
              name: 'intro',
              label: 'Introduction',
              type: 'textarea',
              defaultValue:
                'A worldwide Marian association of young women, meeting each month at our chapel in Pinelands.',
            },
            image('image', 'Photo in the arch (upright)'),
          ],
        },
        {
          name: 'requests',
          label: 'The two requests',
          fields: [
            image('crest', 'Crest'),
            image('crestFallback', 'Crest, PNG copy', 'Optional. Only used by very old browsers.'),
            { name: 'intro', label: 'Introduction', type: 'textarea' },
            { name: 'firstRequest', label: 'First request', type: 'textarea' },
            { name: 'secondRequest', label: 'Second request', type: 'textarea' },
          ],
        },
        {
          name: 'aims',
          label: 'Aims',
          fields: [
            { name: 'heading', type: 'text', required: true, defaultValue: 'To grow holy, together' },
            { name: 'mainEnd', label: 'Main aim', type: 'textarea' },
            { name: 'secondaryIntro', label: 'Line above the list', type: 'text' },
            {
              name: 'items',
              label: 'Other aims',
              labels: { singular: 'Aim', plural: 'Aims' },
              type: 'array',
              maxRows: 8,
              fields: [
                { name: 'title', label: 'Aim', type: 'text', required: true },
                { name: 'examples', label: 'Examples (optional)', type: 'text' },
              ],
            },
            {
              name: 'photos',
              labels: { singular: 'Photo', plural: 'Photos' },
              type: 'array',
              maxRows: 4,
              admin: { description: 'Optional. No photos of children here: use the Pictures tab.' },
              fields: [image('image', 'Photo'), { name: 'caption', type: 'text' }],
            },
          ],
        },
        {
          name: 'groups',
          label: 'Ages',
          fields: [
            { name: 'heading', type: 'text', required: true, defaultValue: 'For young women' },
            { name: 'intro', label: 'Introduction', type: 'textarea' },
            {
              name: 'items',
              label: 'Age groups',
              labels: { singular: 'Age group', plural: 'Age groups' },
              type: 'array',
              maxRows: 2,
              fields: [
                { name: 'name', type: 'text', required: true },
                { name: 'ages', type: 'text', required: true },
                { name: 'text', label: 'Short description', type: 'textarea' },
              ],
            },
          ],
        },
        {
          name: 'origins',
          label: 'Origins and mottoes',
          fields: [
            { name: 'heading', type: 'text', defaultValue: 'From Argentina to the world' },
            { name: 'text', type: 'textarea' },
            {
              name: 'mottoes',
              labels: { singular: 'Motto', plural: 'Mottoes' },
              type: 'array',
              maxRows: 5,
              fields: [
                { name: 'text', label: 'Motto', type: 'text', required: true },
                {
                  name: 'translation',
                  label: 'Translation (optional)',
                  type: 'text',
                  admin: { description: 'Fill in when the motto is in Latin.' },
                },
              ],
            },
          ],
        },
        {
          name: 'gallery',
          label: 'Pictures',
          fields: [
            { name: 'heading', type: 'text', defaultValue: 'In pictures' },
            { name: 'intro', label: 'Introduction', type: 'textarea' },
            {
              name: 'photos',
              labels: { singular: 'Photo', plural: 'Photos' },
              type: 'array',
              maxRows: 12,
              admin: { description: 'With no photos the whole section is hidden.' },
              fields: [
                image('image', 'Photo'),
                { name: 'caption', label: 'Caption. Do not name children', type: 'text' },
                {
                  name: 'consentConfirmed',
                  label: 'I confirm that parents have agreed in writing to every child in this photo being shown',
                  type: 'checkbox',
                  required: true,
                  defaultValue: false,
                  validate: validateConsent,
                },
              ],
            },
          ],
        },
        {
          name: 'join',
          label: 'Come along',
          fields: [
            { name: 'heading', type: 'text', defaultValue: 'Come along' },
            {
              name: 'text',
              type: 'textarea',
              defaultValue: 'If you, or your daughter, would like to know more, send the chapel a message.',
            },
            { name: 'buttonLabel', type: 'text', defaultValue: 'Ask about joining' },
            {
              name: 'contactPhone',
              label: 'WhatsApp number for the Society (optional)',
              type: 'text',
              admin: {
                description:
                  'The “Ask about joining” buttons open WhatsApp to this number. Only with the consent of the person it belongs to. Left empty, they lead to the contact form.',
              },
            },
            image('image', 'Wide photo at the bottom'),
            {
              name: 'safeguarding',
              label: 'Safeguarding note (optional)',
              type: 'textarea',
              admin: { description: 'Shown under “Come along” only when filled in.' },
            },
          ],
        },
      ],
    },
  ],
}
