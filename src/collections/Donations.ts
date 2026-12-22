import type { CollectionConfig } from 'payload'

import { collectionAccess } from '../access/permissions'
import { donationsCsvHandler } from '../lib/donations-csv'

export const DONATION_STATUSES = [
  { label: 'Started (not paid)', value: 'pending' },
  { label: 'Paid', value: 'paid' },
  { label: 'Monthly: active', value: 'active' },
  { label: 'Monthly: cancelled', value: 'cancelled' },
  { label: 'Needs checking', value: 'review' },
  { label: 'Monthly: last payment failed', value: 'failed' },
] as const

const readOnly = (width?: string) => ({ readOnly: true, ...(width ? { width } : {}) })

export const Donations: CollectionConfig = {
  slug: 'donations',
  labels: { singular: 'Donation', plural: 'Donations' },
  admin: {
    group: 'Inbox',
    useAsTitle: 'email',
    defaultColumns: ['createdAt', 'name', 'email', 'frequency', 'amount', 'totalReceived', 'status', 'mode', 'reference'],
    listSearchableFields: ['email', 'name', 'reference'],
    description:
      'Gifts made with the Give button on the website, recorded from PayFast’s payment notifications. Monthly gifts list every payment received. Refunds and cancellations are done in the PayFast dashboard. Use Filters to narrow the list (status, frequency, date, test or live) and the CSV link below for the treasurer.',
    components: { beforeList: ['@/components/admin/DonationsExport#DonationsExport'] },
  },
  endpoints: [
    {
      path: '/export.csv',
      method: 'get',
      handler: donationsCsvHandler,
    },
  ],
  // Created and updated by the website's server code only, never through the public API.
  access: { ...collectionAccess('donations', 'none'), create: () => false },
  defaultSort: '-createdAt',
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'status',
          type: 'select',
          required: true,
          defaultValue: 'pending',
          options: [...DONATION_STATUSES],
          admin: { width: '50%' },
        },
        {
          name: 'frequency',
          type: 'select',
          required: true,
          options: [
            { label: 'Once', value: 'once' },
            { label: 'Monthly', value: 'monthly' },
          ],
          admin: readOnly('50%'),
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'amount', label: 'Amount (R)', type: 'number', required: true, admin: readOnly('50%') },
        {
          name: 'totalReceived',
          label: 'Total received (R)',
          type: 'number',
          defaultValue: 0,
          admin: { ...readOnly('50%'), description: 'Before PayFast fees. Grows with every monthly payment.' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'name', type: 'text', admin: readOnly('50%') },
        { name: 'email', type: 'email', required: true, admin: readOnly('50%') },
      ],
    },
    {
      name: 'notes',
      label: 'Internal notes',
      type: 'textarea',
      admin: { description: 'Only visible here.' },
    },
    {
      name: 'payments',
      type: 'array',
      admin: { readOnly: true, description: 'Every payment PayFast confirmed for this gift.' },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'date', type: 'date', admin: { width: '25%', date: { pickerAppearance: 'dayAndTime' } } },
            { name: 'gross', label: 'Amount (R)', type: 'number', admin: { width: '25%' } },
            { name: 'fee', label: 'Fee (R)', type: 'number', admin: { width: '25%' } },
            { name: 'net', label: 'Net (R)', type: 'number', admin: { width: '25%' } },
          ],
        },
        // Unique across all gifts: the database itself refuses to record one PayFast payment twice.
        { name: 'pfPaymentId', label: 'PayFast payment ID', type: 'text', unique: true },
      ],
    },
    {
      name: 'events',
      label: 'Payment events',
      type: 'array',
      admin: {
        readOnly: true,
        description: 'Failed, pending and cancelled notifications from PayFast (successful payments are listed above).',
      },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'date', type: 'date', admin: { width: '30%', date: { pickerAppearance: 'dayAndTime' } } },
            { name: 'kind', type: 'text', admin: { width: '30%' } },
            { name: 'pfPaymentId', label: 'PayFast payment ID', type: 'text', admin: { width: '40%' } },
          ],
        },
      ],
    },
    // Sidebar
    {
      name: 'reference',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { position: 'sidebar', readOnly: true, description: 'Our reference, sent to PayFast as m_payment_id.' },
    },
    {
      name: 'token',
      label: 'PayFast subscription token',
      type: 'text',
      index: true,
      admin: { position: 'sidebar', readOnly: true, description: 'Monthly gifts only. Find the subscription in PayFast with it.' },
    },
    {
      name: 'mode',
      type: 'select',
      options: [
        { label: 'Live', value: 'live' },
        { label: 'Sandbox (test)', value: 'sandbox' },
      ],
      admin: { position: 'sidebar', readOnly: true },
    },
    // One-way code for the giver's IP address, used only for rate limits.
    { name: 'ipHash', type: 'text', index: true, admin: { hidden: true } },
  ],
}
