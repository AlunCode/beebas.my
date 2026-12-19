import { NextRequest } from 'next/server'
import createMiddleware from 'next-intl/middleware'

import { updateSession } from '@/lib/supabase/middleware'
import { routing } from './i18n/routing'

const intl = createMiddleware(routing)

// next-intl handles locale rewriting; Supabase refreshes the session and
// enforces auth redirects. When Supabase redirects (unauthenticated protected
// route) that response wins. The locale cookie is set here (next-intl does not
// know about it) so server code outside the [locale] segment can read it.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const needsIntl =
    !pathname.startsWith('/api/') &&
    pathname !== '/auth/confirm' &&
    pathname !== '/sitemap.xml' &&
    pathname !== '/robots.txt'

  const locale = pathname === '/ms' || pathname.startsWith('/ms/') ? 'ms' : 'en'

  // Expose the active locale to the tree (request config / server components)
  // via header, since the proxy composes the rewrite itself.
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-intl-locale', locale)
  const intlRequest = new NextRequest(request.url, { headers: requestHeaders })

  const intlResponse = needsIntl ? intl(intlRequest) : null
  const supabaseResponse = await updateSession(intlRequest)

  if (supabaseResponse.status !== 200) return supabaseResponse

  if (intlResponse) {
    const rewrite = intlResponse.headers.get('x-middleware-rewrite')
    if (rewrite) supabaseResponse.headers.set('x-middleware-rewrite', rewrite)
  }

  if (supabaseResponse.cookies.get('beebas_locale')?.value !== locale) {
    supabaseResponse.cookies.set('beebas_locale', locale, {
      path: '/',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 365,
      secure: process.env.NODE_ENV === 'production',
    })
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}