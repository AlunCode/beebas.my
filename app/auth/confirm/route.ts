import { type NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { EmailOtpType } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { safeRedirectPath } from '@/lib/auth/redirect'
import { getCurrentLocale } from '@/lib/i18n/locale-server'
import { localizePath } from '@/lib/i18n/path'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const next = searchParams.get('next')
  const redirectToQuery = searchParams.get('redirect_to')
  const token_hash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null

  // Check for stored redirect from signup flow (e.g., invite link)
  const cookieStore = await cookies()
  const storedRedirect = cookieStore.get('beebas_post_signup_redirect')?.value

  // Priority: cookie (same browser) > redirect_to (from email {{ .RedirectTo }})
  // > next (legacy template) > recovery default (R-25: password-reset links
  // land on /reset-password even if the template carries no target) > default.
  // Normalise through safeRedirectPath so an external absolute URL
  // (open-redirect) is dropped back to /dashboard.
  const recoveryFallback = type === 'recovery' ? '/reset-password' : undefined
  const locale = await getCurrentLocale()
  const target = localizePath(
    locale,
    safeRedirectPath(storedRedirect || redirectToQuery || next || recoveryFallback)
  )
  const redirectTo = new URL(target, origin)
  const errorRedirect = new URL(localizePath(locale, '/login'), origin)

  const supabase = await createClient()

  // Token hash flow (production email template) — no PKCE required
  if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash, type })
    if (!error) {
      // Clear the redirect cookie
      cookieStore.delete('beebas_post_signup_redirect')
      return NextResponse.redirect(redirectTo)
    }
    errorRedirect.searchParams.set('error', error.message)
    return NextResponse.redirect(errorRedirect)
  }

  // PKCE code flow (fallback for local dev / Supabase default template)
  const code = searchParams.get('code')
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      // Clear the redirect cookie
      cookieStore.delete('beebas_post_signup_redirect')
      return NextResponse.redirect(redirectTo)
    }
    errorRedirect.searchParams.set('error', error.message)
    return NextResponse.redirect(errorRedirect)
  }

  errorRedirect.searchParams.set('error', 'Missing confirmation parameters')
  return NextResponse.redirect(errorRedirect)
}
