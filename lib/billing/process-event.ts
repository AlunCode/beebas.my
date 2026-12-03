/**
 * R-11: Stripe webhook event processor — extracted from the route so the
 * idempotency / ordering / email rules are unit-testable.
 *
 * Flow (plan R-11): signature verified in the route → claim the event row
 * (INSERT … ON CONFLICT DO NOTHING) → already processed/ignored → 200
 * duplicate; failed / stale 'received' rows are reprocessed; success →
 * processed; any exception → failed + 5xx so Stripe retries.
 *
 * Email (AP-08): payment confirmation is sent only from this module, only
 * when billing_events.email_sent = false, then flipped to true. The success
 * page never emails (AP-04).
 *
 * Ordering: subscription events re-fetch the subscription from Stripe and
 * derive status from the fetched object — fresh state wins over the
 * possibly stale event payload (plan test 4).
 *
 * No card / PII / debt data is stored in billing_events (Blueprint §11.3).
 */
import type Stripe from 'stripe'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { getResend, buildPaymentConfirmationHtml } from '@/lib/email'
import {
  statusFromSubscription,
  statusFromCheckoutSession,
  resolveStatusChange,
  clearsCoupleFlag,
  type SubscriptionStatus,
} from '@/lib/billing/entitlement-status'

/** A 'received' row younger than this is assumed to be an in-flight delivery. */
const IN_FLIGHT_MS = 60_000

export type AdminClient = SupabaseClient<Database>

// ---------- billing_events ----------

export type BillingEventRow = {
  stripe_event_id: string
  type: string
  livemode: boolean
  object_id: string | null
  received_at: string
  processed_at: string | null
  status: 'received' | 'processed' | 'failed' | 'ignored'
  error: string | null
  email_sent: boolean
}

export interface BillingEventStore {
  /** INSERT … ON CONFLICT DO NOTHING. true = first delivery (we inserted). */
  claim(e: { id: string; type: string; livemode: boolean; objectId: string | null }): Promise<boolean>
  get(id: string): Promise<BillingEventRow | null>
  /** Atomic claim of a 'failed' row for reprocessing. */
  reclaimFailed(id: string): Promise<boolean>
  /** Atomic claim of a stale 'received' row (crashed attempt older than cutoff). */
  reclaimStale(id: string, olderThan: Date): Promise<boolean>
  markProcessed(id: string): Promise<void>
  markIgnored(id: string): Promise<void>
  markFailed(id: string, error: string): Promise<void>
  isEmailSent(id: string): Promise<boolean>
  markEmailSent(id: string): Promise<void>
}

// ---------- users (R-06 single-writer path) ----------

export type UserPatch = {
  subscription_status?: SubscriptionStatus
  role?: 'planner'
  couple_invitee?: boolean
}

export interface UserStore {
  findByCustomerId(customerId: string): Promise<string | null>
  getStatus(userId: string): Promise<SubscriptionStatus | null>
  patch(userId: string, fields: UserPatch): Promise<void>
  getEmail(userId: string): Promise<string | null>
}

// ---------- email (AP-08: webhook-only sender) ----------

export type PaymentConfirmationInput = {
  to: string
  amount: number
  planName: string
  planType: 'subscription' | 'lifetime'
  nextBillingDate?: string
}

export type SendPaymentConfirmation = (input: PaymentConfirmationInput) => Promise<void>

export const defaultSendPaymentConfirmation: SendPaymentConfirmation = async (input) => {
  await getResend().emails.send({
    from: 'Beebas <noreply@beebas.my>',
    to: input.to,
    subject: 'Payment Confirmation — Welcome to Beebas Pro!',
    html: buildPaymentConfirmationHtml({
      email: input.to,
      amount: input.amount,
      planName: input.planName,
      planType: input.planType,
      nextBillingDate: input.nextBillingDate,
    }),
  })
}

// ---------- deps ----------

export type ProcessDeps = {
  store: BillingEventStore
  userStore: UserStore
  stripe: { subscriptions: { retrieve(id: string): Promise<Stripe.Subscription> } }
  sendPaymentConfirmation?: SendPaymentConfirmation
}

export type ProcessOutcome = {
  httpStatus: number
  outcome: 'processed' | 'duplicate' | 'ignored' | 'failed'
}

// ---------- R-06 single write path ----------

/**
 * R-06: single write path for webhook status changes.
 * Returns false if the write was suppressed (resolveStatusChange → null).
 */
export async function applyStatusChange(
  userStore: UserStore,
  userId: string,
  proposed: SubscriptionStatus | null,
  ctx?: { planType?: string | null; authoritativeDowngrade?: boolean }
): Promise<{ applied: boolean; status: SubscriptionStatus | null }> {
  const current = await userStore.getStatus(userId)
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
      await userStore.patch(userId, { couple_invitee: false })
      console.log(`[webhook] Cleared couple_invitee for ${userId} (paid event, status already ${current})`)
    } else if (proposed !== null && proposed !== current) {
      console.log(
        `[webhook] Suppressed status change for ${userId}: ${current} → ${proposed} (protected)`
      )
    }
    return { applied: false, status: current }
  }

  await userStore.patch(userId, {
    subscription_status: resolved,
    ...(resolved === 'planner_monthly' || resolved === 'planner_annual'
      ? { role: 'planner' as const }
      : {}),
    ...(clearFlag ? { couple_invitee: false } : {}),
  })

  console.log(`[webhook] User ${userId}: ${current} → ${resolved}`)
  return { applied: true, status: resolved }
}

/**
 * Look up the Supabase user ID for a Stripe customer.
 * Tries subscription metadata first, then falls back to the users table.
 */
async function resolveUserId(
  sub: Stripe.Subscription,
  userStore: UserStore
): Promise<string | null> {
  if (sub.metadata.supabase_user_id) {
    return sub.metadata.supabase_user_id
  }
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id
  if (!customerId) return null
  return userStore.findByCustomerId(customerId)
}

// ---------- email payload helpers ----------

function subscriptionAmount(sub: Stripe.Subscription): number {
  const unit = sub.items.data[0]?.price?.unit_amount
  return unit ? unit / 100 : 0
}

function subscriptionPlanName(sub: Stripe.Subscription): string {
  return sub.items.data[0]?.price?.nickname || 'Pro'
}

function nextBillingDate(sub: Stripe.Subscription): string {
  const end = Math.max(...sub.items.data.map((item) => item.current_period_end)) * 1000
  return new Date(end).toLocaleDateString('en-MY', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

// ---------- Supabase-backed stores ----------

function dbError(what: string, error: { message: string }): Error {
  return new Error(`billing_events ${what} failed: ${error.message}`)
}

export function createSupabaseEventStore(supabase: AdminClient): BillingEventStore {
  return {
    async claim(e) {
      const { data, error } = await supabase
        .from('billing_events')
        .upsert(
          { stripe_event_id: e.id, type: e.type, livemode: e.livemode, object_id: e.objectId },
          { onConflict: 'stripe_event_id', ignoreDuplicates: true }
        )
        .select('stripe_event_id')
      if (error) throw dbError('claim', error)
      // On conflict PostgREST returns no row → another delivery owns it.
      return (data?.length ?? 0) > 0
    },
    async get(id) {
      const { data, error } = await supabase
        .from('billing_events')
        .select('*')
        .eq('stripe_event_id', id)
        .maybeSingle()
      if (error) throw dbError('get', error)
      return (data as BillingEventRow | null) ?? null
    },
    async reclaimFailed(id) {
      const { data, error } = await supabase
        .from('billing_events')
        .update({ received_at: new Date().toISOString(), error: null })
        .eq('stripe_event_id', id)
        .eq('status', 'failed')
        .select('stripe_event_id')
      if (error) throw dbError('reclaimFailed', error)
      return (data?.length ?? 0) > 0
    },
    async reclaimStale(id, olderThan) {
      const { data, error } = await supabase
        .from('billing_events')
        .update({ received_at: new Date().toISOString() })
        .eq('stripe_event_id', id)
        .eq('status', 'received')
        .lt('received_at', olderThan.toISOString())
        .select('stripe_event_id')
      if (error) throw dbError('reclaimStale', error)
      return (data?.length ?? 0) > 0
    },
    async markProcessed(id) {
      const { error } = await supabase
        .from('billing_events')
        .update({ status: 'processed', processed_at: new Date().toISOString(), error: null })
        .eq('stripe_event_id', id)
      if (error) throw dbError('markProcessed', error)
    },
    async markIgnored(id) {
      const { error } = await supabase
        .from('billing_events')
        .update({ status: 'ignored', processed_at: new Date().toISOString() })
        .eq('stripe_event_id', id)
      if (error) throw dbError('markIgnored', error)
    },
    async markFailed(id, message) {
      const { error } = await supabase
        .from('billing_events')
        .update({ status: 'failed', error: message.slice(0, 1000) })
        .eq('stripe_event_id', id)
      if (error) throw dbError('markFailed', error)
    },
    async isEmailSent(id) {
      const { data, error } = await supabase
        .from('billing_events')
        .select('email_sent')
        .eq('stripe_event_id', id)
        .maybeSingle()
      if (error) throw dbError('isEmailSent', error)
      return data?.email_sent ?? false
    },
    async markEmailSent(id) {
      const { error } = await supabase
        .from('billing_events')
        .update({ email_sent: true })
        .eq('stripe_event_id', id)
      if (error) throw dbError('markEmailSent', error)
    },
  }
}

export function createSupabaseUserStore(supabase: AdminClient): UserStore {
  return {
    async findByCustomerId(customerId) {
      const { data, error } = await supabase
        .from('users')
        .select('id')
        .eq('stripe_customer_id', customerId)
        .maybeSingle()
      if (error) throw new Error(`user lookup failed: ${error.message}`)
      return data?.id ?? null
    },
    async getStatus(userId) {
      const { data, error } = await supabase
        .from('users')
        .select('subscription_status')
        .eq('id', userId)
        .maybeSingle()
      // Transient read errors must fail the delivery (5xx → Stripe retries)
      // rather than silently acknowledging the event.
      if (error) throw new Error(`status read failed: ${error.message}`)
      return data?.subscription_status ?? null
    },
    async patch(userId, fields) {
      const { error } = await supabase.from('users').update(fields).eq('id', userId)
      if (error) throw new Error('Database update failed')
    },
    async getEmail(userId) {
      const { data, error } = await supabase
        .from('users')
        .select('email')
        .eq('id', userId)
        .maybeSingle()
      if (error) throw new Error(`email read failed: ${error.message}`)
      return data?.email ?? null
    },
  }
}

// ---------- orchestrator ----------

/**
 * Process one Stripe event with idempotency (plan R-11 tests 1–7).
 * Never throws: claim/processing failures become {500,'failed'} so the route
 * answers 5xx and Stripe retries; duplicates answer 200 immediately.
 */
export async function processStripeEvent(
  event: Stripe.Event,
  deps: ProcessDeps
): Promise<ProcessOutcome> {
  const { store } = deps
  const rawId = (event.data.object as { id?: unknown } | null | undefined)?.id
  const objectId = typeof rawId === 'string' ? rawId : null

  let inserted: boolean
  try {
    inserted = await store.claim({ id: event.id, type: event.type, livemode: event.livemode, objectId })
  } catch (err) {
    // Row may not exist yet — nothing safe to mark; let Stripe retry.
    console.error(`[webhook] Failed to claim event ${event.id}:`, err)
    return { httpStatus: 500, outcome: 'failed' }
  }

  try {
    if (!inserted) {
      const row = await store.get(event.id)
      if (row && (row.status === 'processed' || row.status === 'ignored')) {
        console.log(`[webhook] Duplicate delivery of ${event.id} already ${row.status} — acknowledged`)
        return { httpStatus: 200, outcome: 'duplicate' }
      }
      // failed → always reprocess; received → only when stale (a fresh
      // 'received' row means another delivery is processing it right now).
      const reclaimed =
        row && row.status === 'failed'
          ? await store.reclaimFailed(event.id)
          : await store.reclaimStale(event.id, new Date(Date.now() - IN_FLIGHT_MS))
      if (!reclaimed) {
        console.log(`[webhook] Event ${event.id} in flight elsewhere — acknowledged without processing`)
        return { httpStatus: 200, outcome: 'duplicate' }
      }
      console.log(`[webhook] Reprocessing ${row?.status ?? 'unknown'} event ${event.id}`)
    }

    return await handleEvent(event, deps, { firstDelivery: inserted })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error(`[webhook] Event ${event.id} failed:`, err)
    try {
      await store.markFailed(event.id, message)
    } catch (markErr) {
      console.error(`[webhook] Could not mark ${event.id} failed:`, markErr)
    }
    return { httpStatus: 500, outcome: 'failed' }
  }
}

async function handleEvent(
  event: Stripe.Event,
  deps: ProcessDeps,
  opts: { firstDelivery: boolean }
): Promise<ProcessOutcome> {
  const { store, userStore } = deps
  let confirmation: PaymentConfirmationInput | null = null
  let confirmationUserId: string | null = null

  switch (event.type) {
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      const payload = event.data.object as Stripe.Subscription
      // R-11 ordering rule: fresh state from Stripe wins over the payload.
      const subscription = await deps.stripe.subscriptions.retrieve(payload.id)
      const userId = await resolveUserId(subscription, userStore)
      if (!userId) {
        console.warn(`[webhook] No user for subscription ${subscription.id} — event recorded only`)
        break
      }
      const proposed = statusFromSubscription(subscription)
      const planType = subscription.metadata?.plan_type ?? null
      const result = await applyStatusChange(userStore, userId, proposed, { planType })

      // Fresh delivery emails only on an applied upgrade (routine active→active
      // updates must not email); a reprocessed row may email as long as the
      // email_sent guard has not flipped yet.
      if (subscription.status === 'active' && (opts.firstDelivery ? result.applied : true)) {
        confirmationUserId = userId
        confirmation = {
          to: '',
          amount: subscriptionAmount(subscription),
          planName: subscriptionPlanName(subscription),
          planType: 'subscription',
          nextBillingDate: nextBillingDate(subscription),
        }
      }
      break
    }

    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session
      const userId = session.metadata?.supabase_user_id
      if (!userId) {
        console.warn(`[webhook] No user in checkout session ${session.id} — event recorded only`)
        break
      }
      // Subscriptions are owned by customer.subscription.* events.
      if (session.mode !== 'payment') break

      const proposed = statusFromCheckoutSession(session)
      const result = await applyStatusChange(userStore, userId, proposed)
      if (opts.firstDelivery ? result.applied : true) {
        confirmationUserId = userId
        confirmation = {
          to: '',
          amount: session.amount_total ? session.amount_total / 100 : 0,
          planName: 'Lifetime Pro',
          planType: 'lifetime',
          nextBillingDate: 'Lifetime access',
        }
      }
      break
    }

    default:
      console.log(`[webhook] Ignoring unhandled event type ${event.type}`)
      await store.markIgnored(event.id)
      return { httpStatus: 200, outcome: 'ignored' }
  }

  // AP-08: single email path — only when email_sent = false, then flip.
  if (confirmation && confirmationUserId && !(await store.isEmailSent(event.id))) {
    const to = await userStore.getEmail(confirmationUserId)
    if (to) {
      const send = deps.sendPaymentConfirmation ?? defaultSendPaymentConfirmation
      await send({ ...confirmation, to })
      await store.markEmailSent(event.id)
      console.log(`[webhook] Sent payment confirmation to ${to}`)
    }
  }

  await store.markProcessed(event.id)
  return { httpStatus: 200, outcome: 'processed' }
}