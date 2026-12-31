import { notFound } from 'next/navigation'
import { connection } from 'next/server'

import { asOfDay } from '@/lib/as-of'

/**
 * The date in the address, checked again here in case the proxy is bypassed:
 * 404 in production or for anything but a real date. Always rendered on request.
 */
export const requireDay = async (params: Promise<{ date: string }>) => {
  await connection()
  const day = asOfDay((await params).date)
  if (!day) notFound()
  return day
}
