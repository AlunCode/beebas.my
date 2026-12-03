/**
 * R-07 (AP-04): pure helpers for the checkout success page.
 * The page is READ-ONLY — it never writes subscription_status and never
 * sends email; the webhook is the sole trusted writer (Blueprint §7.5).
 */

/** Minimal structural view of a Stripe Checkout session (keeps this pure). */
export interface CheckoutSessionLike {
  metadata?: Record<string, string | undefined> | null
  customer?: string | { id?: string | null } | null
  payment_status?: string | null
}

/**
 * A Checkout session belongs to the user only if:
 *  1. session.metadata.supabase_user_id === userId, AND
 *  2. when the user already has a Stripe customer id, session.customer matches it.
 *
 * On false: the page must not write, not email, and must not reveal that the
 * session exists (redirect to /dashboard).
 */
export function sessionBelongsToUser(
  session: CheckoutSessionLike,
  userId: string,
  userCustomerId: string | null | undefined
): boolean {
  if (session.metadata?.supabase_user_id !== userId) return false

  if (userCustomerId) {
    const customerId =
      typeof session.customer === 'string'
        ? session.customer
        : session.customer?.id ?? null
    if (customerId !== userCustomerId) return false
  }

  return true
}
