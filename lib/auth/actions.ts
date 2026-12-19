'use server'

import { redirect } from 'next/navigation'
import { cookies, headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { safeRedirectPath } from '@/lib/auth/redirect'
import { rateLimit, getClientIp, rateLimitMessage } from '@/lib/security/rate-limit'
import { validatePassword } from '@/lib/auth/password'
import { getCurrentLocale } from '@/lib/i18n/locale-server'
import { localizePath } from '@/lib/i18n/path'

export async function login(formData: FormData) {
  const locale = await getCurrentLocale()
  // R-17 (AP-13): IP + email, 10 / 15 min, fail-closed.
  const rl = await rateLimit('login', [
    getClientIp(await headers()),
    String(formData.get('email') ?? ''),
  ])
  if (!rl.ok) {
    redirect(`${localizePath(locale, '/login')}?error=${encodeURIComponent(rateLimitMessage(rl.retryAfter))}`)
  }

  const supabase = await createClient()

  const { error } = await supabase.auth.signInWithPassword({
    email: formData.get('email') as string,
    password: formData.get('password') as string,
  })

  if (error) {
    redirect(`${localizePath(locale, '/login')}?error=${encodeURIComponent(error.message)}`)
  }

  const redirectTo = localizePath(
    locale,
    safeRedirectPath(formData.get('redirect') as string)
  )
  redirect(redirectTo)
}

export async function signup(formData: FormData) {
  const locale = await getCurrentLocale()
  // R-17 (AP-13): IP, 5 / hour, fail-closed.
  const rl = await rateLimit('signup', [getClientIp(await headers())])
  if (!rl.ok) {
    redirect(`${localizePath(locale, '/signup')}?error=${encodeURIComponent(rateLimitMessage(rl.retryAfter))}`)
  }

  const supabase = await createClient()

  const redirectTo = localizePath(
    locale,
    safeRedirectPath(formData.get('redirect') as string)
  )

  const { data, error } = await supabase.auth.signUp({
    email: formData.get('email') as string,
    password: formData.get('password') as string,
    options: {
      // Keep the confirm endpoint as the base so no Supabase Redirect URL
      // allow-list change is required.
      emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/confirm`,
      // Carry the post-confirmation target (e.g. /ms/invite/CODE) in user_metadata
      // so the email template's {{ .Data.post_signup_redirect }} can render it
      // into the link as `next=...`. This survives the email being opened in a
      // different browser/device, without relying on the browser cookie.
      data: { post_signup_redirect: redirectTo },
    },
  })

  if (error) {
    redirect(`${localizePath(locale, '/signup')}?error=${encodeURIComponent(error.message)}`)
  }

  // If email confirmation is disabled, session is returned immediately
  if (data.session) {
    redirect(redirectTo)
  }

  // If email confirmation required, store redirect in cookie as a same-browser
  // fallback (besides the {{ .RedirectTo }} in the email link).
  if (redirectTo !== localizePath(locale, '/dashboard')) {
    const cookieStore = await cookies()
    cookieStore.set('beebas_post_signup_redirect', redirectTo, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7, // 7 days
      path: '/',
    })
    redirect(
      `${localizePath(locale, '/login')}?message=Check your email to confirm your account&redirect=${encodeURIComponent(redirectTo)}`
    )
  }

  redirect(`${localizePath(locale, '/login')}?message=Check your email to confirm your account`)
}

export async function logout() {
  const locale = await getCurrentLocale()
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect(localizePath(locale, '/login'))
}

// ── R-25: password reset flow (H11; AP-19 policy = signup) ──────────────

export async function requestPasswordReset(formData: FormData) {
  const locale = await getCurrentLocale()
  const email = String(formData.get('email') ?? '').trim().toLowerCase()

  // R-17 (AP-13): IP + email, 5 / hour, fail-closed.
  const rl = await rateLimit('forgotPassword', [getClientIp(await headers()), email])
  if (!rl.ok) {
    redirect(`${localizePath(locale, '/forgot-password')}?error=${encodeURIComponent(rateLimitMessage(rl.retryAfter))}`)
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}${localizePath(locale, '/reset-password')}`,
  })
  // Never reveal whether the account exists (Blueprint §11.1): the response
  // is identical either way; infrastructure errors are logged, not shown.
  if (error) console.error('[auth] resetPasswordForEmail failed:', error.message)

  redirect(
    `${localizePath(locale, '/forgot-password')}?message=${encodeURIComponent(
      "If an account exists, we've sent a link to reset your password."
    )}`
  )
}

export async function updatePassword(formData: FormData) {
  const locale = await getCurrentLocale()
  const password = String(formData.get('password') ?? '')
  const confirm = String(formData.get('confirm') ?? '')

  const policyError = validatePassword(password)
  if (policyError) redirect(`${localizePath(locale, '/reset-password')}?error=${encodeURIComponent(policyError)}`)
  if (password !== confirm) {
    redirect(`${localizePath(locale, '/reset-password')}?error=${encodeURIComponent('Passwords do not match')}`)
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  // No recovery (or any) session → back to the request form (plan R-25).
  if (!user) redirect(localizePath(locale, '/forgot-password'))

  const { error } = await supabase.auth.updateUser({ password })
  if (error) redirect(`${localizePath(locale, '/reset-password')}?error=${encodeURIComponent(error.message)}`)

  // Sign out every OTHER session, keep this one (plan R-25).
  await supabase.auth.signOut({ scope: 'others' })

  redirect(
    `${localizePath(locale, '/login')}?message=${encodeURIComponent(
      'Password updated. Please log in with your new password.'
    )}`
  )
}