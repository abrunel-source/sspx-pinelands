import { type NextRequest, NextResponse } from 'next/server'

import { AS_OF_PARAM, AS_OF_PATH, asOfDay } from './lib/as-of'

export function proxy(request: NextRequest) {
  // The dated route is reached only through the rewrite below.
  if (request.nextUrl.pathname !== '/') return NextResponse.redirect(new URL('/', request.url))

  const day = asOfDay(request.nextUrl.searchParams.get(AS_OF_PARAM))
  // Off, or not a date: the normal cached homepage.
  if (!day) return NextResponse.next()

  const response = NextResponse.rewrite(new URL(`${AS_OF_PATH}/${day}`, request.url))
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  return response
}

// Runs only for "/?asOf=…" and direct visits to the dated route: the plain
// homepage is served from the cache without passing through here.
export const config = {
  matcher: [{ source: '/', has: [{ type: 'query', key: 'asOf' }] }, '/as-of/:path*'],
}
