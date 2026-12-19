import { redirect } from 'next/navigation'
import { stripe } from '@/lib/stripe'
import { getAuthUser } from '@/lib/auth/get-user'
import { isPaidStatus } from '@/lib/billing/entitlement-status'
import { sessionBelongsToUser } from '@/lib/billing/checkout-success'
import { CheckoutTransition } from './_components/checkout-transition'
import { localizedPath, type Locale } from '@/lib/i18n/path'

/**
 * Checkout Success — READ-ONLY transition page (R-07 / AP-04 Option A).
 *
 * The webhook is the sole trusted writer of subscription_status (§7.5).
 * This page never writes the database and never sends email. It:
 *   1. verifies the Checkout session belongs to this user,
 *   2. reads the user's current status,
 *   3. shows "Confirming your payment…" until the webhook lands the update.
 *
 * Stripe sends us here with `?session_id={CHECKOUT_SESSION_ID}`.
 */
export default async function CheckoutSuccessPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ session_id?: string }>
}) {
  const { locale: localeParam } = await params
  const locale = localeParam as Locale
  const user = await getAuthUser(locale) // redirects to /login when unauthenticated
  const params2 = await searchParams

  const isPaid = isPaidStatus(user.subscription_status)

  // Plan case 1/2: missing session_id → neutral confirming page, no write.
  if (!params2.session_id) {
    return <CheckoutTransition status={isPaid ? 'paid' : 'pending'} />
  }

  // Retrieve OUTSIDE a try/catch that could swallow Next.js redirect() errors.
  let session: Awaited<ReturnType<typeof stripe.checkout.sessions.retrieve>> | null = null
  try {
    session = await stripe.checkout.sessions.retrieve(params2.session_id)
  } catch {
    session = null
  }

  if (!session) {
    // Invalid session id — neutral page, no write, no reveal.
    return <CheckoutTransition status={isPaid ? 'paid' : 'pending'} />
  }

  // Plan cases 3–4: mismatch → no write, no email, neutral redirect.
  if (!sessionBelongsToUser(session, user.id, user.stripe_customer_id)) {
    redirect(localizedPath(locale, '/dashboard'))
  }

  // Plan case 5: unpaid → back to pricing, no write.
  if (session.payment_status !== 'paid') {
    redirect(localizedPath(locale, '/pricing'))
  }

  // Plan case 6 (Option A): paid + owned → confirming UI until webhook updates.
  return <CheckoutTransition status={isPaid ? 'paid' : 'pending'} />
}
