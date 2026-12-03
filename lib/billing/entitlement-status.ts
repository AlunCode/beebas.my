/**
 * R-06: shared billing-status mapping (H1/H2 containment foundation).
 *
 * Pure functions — no DB, no Stripe client (Blueprint §12.5 / plan R-06).
 * The webhook, checkout-success (R-07) and sync (R-08) must all write through
 * these so there is exactly one place that decides what a status transition means.
 *
 * Status values (V-01): free | pro | cancelled | pro_lifetime |
 *                       planner_monthly | planner_annual
 */

export type SubscriptionStatus =
  | 'free'
  | 'pro'
  | 'cancelled'
  | 'pro_lifetime'
  | 'planner_monthly'
  | 'planner_annual'

/** Statuses that grant paid access (V-01 / isPro in lib/auth/get-user.ts). */
export const PAID_STATUSES: readonly SubscriptionStatus[] = [
  'pro',
  'pro_lifetime',
  'planner_monthly',
  'planner_annual',
] as const

export function isPaidStatus(status: string): status is SubscriptionStatus {
  return (PAID_STATUSES as readonly string[]).includes(status)
}

/**
 * R-10 / AP-07 (2): a Stripe event that PROPOSES a paid status proves the
 * user has their own purchase — the webhook must clear couple_invitee in
 * the same write (or a flag-only write when the status is unchanged) so
 * unlink_couple() can never revoke a purchased entitlement.
 */
export function clearsCoupleFlag(proposed: SubscriptionStatus | null): boolean {
  return proposed !== null && isPaidStatus(proposed)
}

/** Minimal structural view of a Stripe subscription (keeps this module pure). */
export interface SubscriptionLike {
  status: string
  metadata?: Record<string, string | undefined>
}

/** Minimal structural view of a Stripe Checkout session. */
export interface CheckoutSessionLike {
  mode: string
  payment_status?: string | null
}

/**
 * Map a Stripe subscription → app status.
 * Characterised against the current webhook (R-06):
 *   active/trialing + planner plan_type → planner_* ; active/trialing → pro
 *   canceled → cancelled (was: updated→free then deleted→cancelled; same end state)
 *   past_due → free   (current webhook maps every non-active to free)
 *   incomplete → null (no write — equivalent to today's no-op on a free user)
 *   other (unpaid/paused/incomplete_expired/unknown) → free (current behaviour)
 */
export function statusFromSubscription(sub: SubscriptionLike): SubscriptionStatus | null {
  const planType = sub.metadata?.plan_type
  switch (sub.status) {
    case 'active':
    case 'trialing':
      if (planType === 'planner_annual' || planType === 'planner_monthly') {
        return planType
      }
      return 'pro'
    case 'canceled':
      return 'cancelled'
    case 'past_due':
      return 'free'
    case 'incomplete':
      return null
    default:
      return 'free'
  }
}

/**
 * Map a Checkout session → app status.
 *   mode=payment + paid → pro_lifetime (the only path to lifetime)
 *   mode=payment + not paid → null
 *   mode=subscription → null (customer.subscription.* events own that path —
 *     matches current webhook, which only handles mode==='payment' here)
 */
export function statusFromCheckoutSession(session: CheckoutSessionLike): SubscriptionStatus | null {
  if (session.mode === 'payment') {
    return session.payment_status === 'paid' ? 'pro_lifetime' : null
  }
  return null
}

export interface ResolveContext {
  /** plan_type on the triggering Stripe object, if any (protects planner status). */
  planType?: string | null
  /**
   * Explicit refund/dispute path (R-12). The only way to downgrade pro_lifetime.
   * Not set by any handler until R-12 lands → lifetime downgrades are fully blocked.
   */
  authoritativeDowngrade?: boolean
}

function isPlannerStatus(status: string): boolean {
  return status === 'planner_monthly' || status === 'planner_annual'
}

/**
 * Decide whether a proposed status write may proceed.
 * Returns the status to write, or null meaning "do not write".
 *
 * - null / same-as-current → null (idempotent)
 * - pro_lifetime: only an authoritative refund/dispute may change it (R-12);
 *   until that path exists, every transition away is blocked (H1/H2 fix).
 * - planner_*: only events carrying a planner plan_type may change it —
 *   a non-planner subscription event can never downgrade a planner (test 9).
 * - everything else: allowed (free↔pro↔cancelled flow, upgrades allowed).
 */
export function resolveStatusChange(
  current: SubscriptionStatus,
  proposed: SubscriptionStatus | null,
  ctx?: ResolveContext
): SubscriptionStatus | null {
  if (proposed === null) return null
  if (proposed === current) return null

  if (current === 'pro_lifetime') {
    if (ctx?.authoritativeDowngrade) return proposed
    return null
  }

  if (isPlannerStatus(current)) {
    const plannerEvent =
      ctx?.planType === 'planner_monthly' || ctx?.planType === 'planner_annual'
    if (!plannerEvent) return null
    return proposed
  }

  return proposed
}
