'use server'

import { redirect } from 'next/navigation'
import { cookies, headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { safeRedirectPath } from '@/lib/auth/redirect'
import { rateLimit, getClientIp, rateLimitMessage } from '@/lib/security/rate-limit'

export async function login(formData: FormData) {
  // R-17 (AP-13): IP + email, 10 / 15 min, fail-closed.
  const rl = await rateLimit('login', [
    getClientIp(await headers()),
    String(formData.get('email') ?? ''),
  ])
  if (!rl.ok) {
    redirect(`/login?error=${encodeURIComponent(rateLimitMessage(rl.retryAfter))}`)
  }

  const supabase = await createClient()

  const { error } = await supabase.auth.signInWithPassword({
    email: formData.get('email') as string,
    password: formData.get('password') as string,
  })

  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`)
  }

  const redirectTo = safeRedirectPath(formData.get('redirect') as string)
  redirect(redirectTo)
}

export async function signup(formData: FormData) {
  // R-17 (AP-13): IP, 5 / hour, fail-closed.
  const rl = await rateLimit('signup', [getClientIp(await headers())])
  if (!rl.ok) {
    redirect(`/signup?error=${encodeURIComponent(rateLimitMessage(rl.retryAfter))}`)
  }

  const supabase = await createClient()

  const redirectTo = safeRedirectPath(formData.get('redirect') as string)

  const { data, error } = await supabase.auth.signUp({
    email: formData.get('email') as string,
    password: formData.get('password') as string,
    options: {
      // Keep the confirm endpoint as the base so no Supabase Redirect URL
      // allow-list change is required.
      emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/confirm`,
      // Carry the post-confirmation target (e.g. /invite/CODE) in user_metadata
      // so the email template's {{ .Data.post_signup_redirect }} can render it
      // into the link as `next=...`. This survives the email being opened in a
      // different browser/device, without relying on the browser cookie.
      data: { post_signup_redirect: redirectTo },
    },
  })

  if (error) {
    redirect(`/signup?error=${encodeURIComponent(error.message)}`)
  }

  // If email confirmation is disabled, session is returned immediately
  if (data.session) {
    redirect(redirectTo)
  }

  // If email confirmation required, store redirect in cookie as a same-browser
  // fallback (besides the {{ .RedirectTo }} in the email link).
  if (redirectTo !== '/dashboard') {
    const cookieStore = await cookies()
    cookieStore.set('beebas_post_signup_redirect', redirectTo, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7, // 7 days
      path: '/',
    })
    redirect(`/login?message=Check your email to confirm your account&redirect=${encodeURIComponent(redirectTo)}`)
  }

  redirect('/login?message=Check your email to confirm your account')
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
