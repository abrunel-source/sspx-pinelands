import { revalidatePath } from 'next/cache'

import { isAuthorisedMidnightCron } from '@/lib/cron'

export const dynamic = 'force-dynamic'

// Runs just after midnight Cape Town time (see vercel.json) so the cached pages
// are rendered again without yesterday's Masses. It only marks them as stale.
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    console.error('[cron] rollover refused: CRON_SECRET is not set')
    return new Response('CRON_SECRET is not set', { status: 503 })
  }
  if (!isAuthorisedMidnightCron(request)) return new Response('Unauthorised', { status: 401 })

  revalidatePath('/', 'layout')
  return Response.json({ ok: true })
}
