import { NextRequest, NextResponse } from 'next/server'
import { stripe } from '@/lib/stripe'
import { createClient } from '@supabase/supabase-js'
import { getResend, buildPaymentConfirmationHtml } from '@/lib/email'
import type { Database } from '@/types/database'
import type Stripe from 'stripe'
import {
  statusFromSubscription,
  statusFromCheckoutSession,
  resolveStatusChange,
  clearsCoupleFlag,
  type SubscriptionStatus,
} from '@/lib/billing/entitlement-status'

// Use service role to bypass RLS in webhook context
function getAdminClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * Look up the Supabase user ID for a Stripe customer.
 * Tries subscription metadata first, then falls back to
 * querying the `users` table by `stripe_customer_id`.
 */
async function resolveUserId(
  sub: Stripe.Subscription,
  supabase: ReturnType<typeof getAdminClient>
): Promise<string | null> {
  // 1. Try subscription metadata
  if (sub.metadata.supabase_user_id) {
    return sub.metadata.supabase_user_id
  }

  // 2. Fall back: look up by customer ID
  const customerId =
    typeof sub.customer === 'string' ? sub.customer : sub.customer?.id

  if (!customerId) return null

  const { data } = await supabase
    .from('users')
    .select('id')
    .eq('stripe_customer_id', customerId)
    .single<{ id: string }>()

  return data?.id ?? null
}

/** Read the user's current subscription_status (R-06: needed by resolveStatusChange). */
async function getCurrentStatus(
  supabase: ReturnType<typeof getAdminClient>,
  userId: string
): Promise<SubscriptionStatus | null> {
  const { data } = await supabase
    .from('users')
    .select('subscription_status')
    .eq('id', userId)
    .single<{ subscription_status: SubscriptionStatus }>()
  return data?.subscription_status ?? null
}

/**
 * R-06: single write path for webhook status changes.
 * Returns false if the write was suppressed (resolveStatusChange → null).
 */
async function applyStatusChange(
  supabase: ReturnType<typeof getAdminClient>,
  userId: string,
  proposed: SubscriptionStatus | null,
  ctx?: { planType?: string | null; authoritativeDowngrade?: boolean }
): Promise<{ applied: boolean; status: SubscriptionStatus | null }> {
  const current = await getCurrentStatus(supabase, userId)
  if (!current) {
    console.warn(`[webhook] No status found for user ${userId}`)
    return { applied: false, status: null }
  }

  const resolved = resolveStatusChange(current, proposed, ctx)
  // R-10 / AP-07 (2): a paid event proves the user's own purchase — clear
  // the couple-grant flag so unlink_couple() can never revoke it.
  const clearFlag = clearsCoupleFlag(proposed)

  if (resolved === null) {
    if (clearFlag) {
      // Status unchanged (already paid) but the flag may still be set from a
      // couple grant — clear it with a flag-only write.
      const { error } = await supabase
        .from('users')
        .update({ couple_invitee: false })
        .eq('id', userId)
        .eq('couple_invitee', true)
      if (error) {
        console.error(`[webhook] Failed to clear couple flag for ${userId}:`, error)
        throw new Error('Database update failed')
      }
      console.log(`[webhook] Cleared couple_invitee for ${userId} (paid event, status already ${current})`)
    } else if (proposed !== null && proposed !== current) {
      console.log(
        `[webhook] Suppressed status change for ${userId}: ${current} → ${proposed} (protected)`
      )
    }
    return { applied: false, status: current }
  }

  const roleUpdate =
    resolved === 'planner_monthly' || resolved === 'planner_annual'
      ? { role: 'planner' as const }
      : {}

  const { error } = await supabase
    .from('users')
    .update({
      subscription_status: resolved,
      ...roleUpdate,
      ...(clearFlag ? { couple_invitee: false } : {}),
    })
    .eq('id', userId)

  if (error) {
    console.error(`[webhook] Failed to update user ${userId}:`, error)
    throw new Error('Database update failed')
  }

  console.log(`[webhook] User ${userId}: ${current} → ${resolved}`)
  return { applied: true, status: resolved }
}

export async function POST(request: NextRequest) {
  const body = await request.text()
  const signature = request.headers.get('stripe-signature')

  if (!signature) {
    console.warn('[webhook] Missing stripe-signature header')
    return NextResponse.json({ error: 'Missing stripe-signature' }, { status: 400 })
  }

  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET!)
  } catch (err) {
    console.error('[webhook] Signature verification failed:', err)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  console.log(`[webhook] Received event: ${event.type} (${event.id})`)

  const supabase = getAdminClient()

  switch (event.type) {
    case 'customer.subscription.created':
    case 'customer.subscription.updated': {
      const subscription = event.data.object as Stripe.Subscription
      const userId = await resolveUserId(subscription, supabase)

      if (!userId) {
        console.warn(`[webhook] No user found for subscription ${subscription.id} (customer: ${subscription.customer})`)
        break
      }

      // R-06: mapping + protection live in lib/billing/entitlement-status
      const planType = subscription.metadata?.plan_type ?? null
      const proposed = statusFromSubscription(subscription)

      let result: { applied: boolean; status: SubscriptionStatus | null }
      try {
        result = await applyStatusChange(supabase, userId, proposed, { planType })
      } catch {
        return NextResponse.json({ error: 'Database update failed' }, { status: 500 })
      }

      // Send payment confirmation email when subscription becomes active
      // (only when the status write actually applied — avoids duplicate emails
      //  on protected/no-op transitions; full idempotency lands in R-11)
      if (result.applied && subscription.status === 'active') {
        try {
          const { data: userData } = await supabase
            .from('users')
            .select('email')
            .eq('id', userId)
            .single()

          if (userData?.email) {
            const firstItem = subscription.items.data[0]
            const amount = firstItem?.price?.unit_amount
              ? firstItem.price.unit_amount / 100
              : 0

            const planName = firstItem?.price?.nickname || 'Pro'
            const nextBilling = new Date(
              Math.max(...subscription.items.data.map((item) => item.current_period_end)) * 1000
            )
            const nextBillingDate = nextBilling.toLocaleDateString('en-MY', {
              year: 'numeric',
              month: 'long',
              day: 'numeric'
            })

            const resend = getResend()
            await resend.emails.send({
              from: 'Beebas <noreply@beebas.my>',
              to: userData.email,
              subject: 'Payment Confirmation — Welcome to Beebas Pro!',
              html: buildPaymentConfirmationHtml({
                email: userData.email,
                amount,
                planName,
                planType: 'subscription',
                nextBillingDate
              })
            })
            console.log(`[webhook] Sent payment confirmation email to ${userData.email}`)
          }
        } catch (emailError) {
          console.error(`[webhook] Failed to send email for user ${userId}:`, emailError)
          // Don't fail the webhook if email fails
        }
      }
      break
    }

    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session
      const userId = session.metadata?.supabase_user_id

      if (!userId) {
        console.warn(`[webhook] No user found in checkout session metadata for session ${session.id}`)
        break
      }

      // Only handle one-time payments; subscriptions are handled by customer.subscription.* events
      if (session.mode === 'payment') {
        // R-06: only paid sessions map to pro_lifetime; blocked transitions suppressed
        const proposed = statusFromCheckoutSession(session)
        let result: { applied: boolean; status: SubscriptionStatus | null }
        try {
          result = await applyStatusChange(supabase, userId, proposed)
        } catch {
          return NextResponse.json({ error: 'Database update failed' }, { status: 500 })
        }

        if (result.applied) {
          console.log(`[webhook] One-time payment completed for user ${userId} → ${result.status}`)
        }

        // Send payment confirmation email (only on first successful write)
        if (result.applied) {
          try {
            const { data: userData } = await supabase
              .from('users')
              .select('email')
              .eq('id', userId)
              .single()

            if (userData?.email) {
              const amount = session.amount_total ? session.amount_total / 100 : 0
              const planName = 'Lifetime Pro'

              const resend = getResend()
              await resend.emails.send({
                from: 'Beebas <noreply@beebas.my>',
                to: userData.email,
                subject: 'Payment Confirmation — Welcome to Beebas Pro!',
                html: buildPaymentConfirmationHtml({
                  email: userData.email,
                  amount,
                  planName,
                  planType: 'lifetime',
                  nextBillingDate: 'Lifetime access'
                })
              })
              console.log(`[webhook] Sent payment confirmation email to ${userData.email}`)
            }
          } catch (emailError) {
            console.error(`[webhook] Failed to send email for user ${userId}:`, emailError)
            // Don't fail the webhook if email fails
          }
        }
      }
      break
    }

    case 'customer.subscription.deleted': {
      const subscription = event.data.object as Stripe.Subscription
      const userId = await resolveUserId(subscription, supabase)

      if (!userId) {
        console.warn(`[webhook] No user found for deleted subscription ${subscription.id}`)
        break
      }

      // R-06: deleted → cancelled via shared mapping; protected statuses suppressed
      const proposed = statusFromSubscription(subscription)
      const planType = subscription.metadata?.plan_type ?? null
      try {
        await applyStatusChange(supabase, userId, proposed ?? 'cancelled', { planType })
      } catch {
        return NextResponse.json({ error: 'Database update failed' }, { status: 500 })
      }
      break
    }

    default:
      // Unhandled event type — just acknowledge
      break
  }

  return NextResponse.json({ received: true })
}
