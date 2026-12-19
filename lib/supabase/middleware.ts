import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import type { Database } from '@/types/database'

function localeForPath(pathname: string): 'ms' | 'en' {
  return pathname === '/ms' || pathname.startsWith('/ms/') ? 'ms' : 'en'
}

function pathWithoutLocale(pathname: string): string {
  const locale = localeForPath(pathname)
  if (locale === 'ms' && (pathname === '/ms' || pathname.startsWith('/ms/'))) {
    return pathname.slice(3) || '/'
  }
  return pathname
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refresh session — required for Server Components to read auth state
  const { data: { user } } = await supabase.auth.getUser()

  const protectedPaths = ['/dashboard', '/onboarding', '/checkout/success']
  const path = pathWithoutLocale(request.nextUrl.pathname)
  const isProtected = protectedPaths.some(p => path === p || path.startsWith(p + '/'))

  if (!user && isProtected) {
    const locale = localeForPath(request.nextUrl.pathname)
    const url = request.nextUrl.clone()
    url.pathname = locale === 'ms' ? '/ms/login' : '/login'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}