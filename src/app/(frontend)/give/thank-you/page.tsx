import type { Metadata } from 'next'
import Link from 'next/link'

import { Divider } from '@/components/site/Ornament'
import { getHomePage } from '@/lib/queries'

export const revalidate = 3600

export const metadata: Metadata = {
  title: 'Thank you',
  robots: { index: false },
}

/** Where PayFast returns people after the full-page checkout. */
export default async function ThankYou() {
  const home = await getHomePage()
  return (
    <div className="pat-cream">
      <div className="container section notice" style={{ margin: '0 auto' }}>
        <p className="eyebrow">Support the chapel</p>
        <h1 className="display">Thank you</h1>
        <Divider />
        <p className="lede">
          {home.give?.thankYou || 'Thank you for your generosity. May God reward you. PayFast will email you a receipt.'}
        </p>
        <Link href="/" className="btn btn-wine">Back to the home page</Link>
      </div>
    </div>
  )
}
