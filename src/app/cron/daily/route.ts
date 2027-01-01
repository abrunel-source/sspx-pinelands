import { revalidatePath, revalidateTag } from 'next/cache'

import { expireBanner } from '@/lib/banner'
import { isAuthorisedCron } from '@/lib/cron'
import { getPayloadClient } from '@/lib/payload'
import { TAGS } from '@/lib/tags'
import { syncLatestHomily } from '@/lib/sync/youtube'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Runs every day at 07:00 Cape Town time (see vercel.json): fetches the newest
// homily, and switches off the announcement banner once its last day has passed.
export async function GET(request: Request) {
  if (!isAuthorisedCron(request)) return new Response('Unauthorised', { status: 401 })

  const payload = await getPayloadClient()
  const results: Record<string, unknown> = {}

  try {
    results.homily = await syncLatestHomily(payload)
  } catch (err) {
    payload.logger.error({ err }, '[cron] latest homily failed')
    results.homily = { error: (err as Error).message }
  }

  try {
    results.banner = { removed: await expireBanner(payload) }
  } catch (err) {
    payload.logger.error({ err }, '[cron] banner check failed')
    results.banner = { error: (err as Error).message }
  }

  // Always refresh: the Mass times, feasts, next event, banner and the Saint Andrew Society's next
  // meeting depend on today's date. The layout refresh covers every page, /saint-andrew-society
  // included. (Banner and homily changes also expire their own tags through the Payload hooks.)
  revalidatePath('/', 'layout')
  for (const tag of [TAGS.massSchedule, TAGS.events, TAGS.feasts]) revalidateTag(tag, { expire: 0 })
  payload.logger.info({ results }, '[cron] daily')
  const failed = Object.values(results).some((r) => typeof r === 'object' && r && 'error' in r)
  return Response.json({ ok: !failed, ...results }, { status: failed ? 502 : 200 })
}
