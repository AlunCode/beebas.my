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
import { getResend, buildPaymentConfirmationHtml, buildWelcomeHtml, buildTrialEndingHtml, buildAdminAlertHtml } from '@/lib/email'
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

// R-44 (D-01): welcome + trial-ending customer emails.

export type WelcomeEmailInput = {
  to: string
  planName: string
  trialEndDate: string
  trialDays: number
}

export type SendWelcomeEmail = (input: WelcomeEmailInput) => Promise<void>

export const defaultSendWelcomeEmail: SendWelcomeEmail = async (input) => {
  await getResend().emails.send({
    from: 'Beebas <noreply@beebas.my>',
    to: input.to,
    subject: `Welcome to Beebas Pro! Your ${dataTrialDays(input.trialDays)}-day trial starts now`,
    html: buildWelcomeHtml({
      to: input.to,
      planName: input.planName,
      trialEndDate: input.trialEndDate,
      trialDays: input.trialDays,
    }),
  })
}

export type TrialEndingEmailInput = {
  to: string
  planName: string
  trialEndDate: string
  daysLeft: number
  billingPortalUrl: string
}

export type SendTrialEndingEmail = (input: TrialEndingEmailInput) => Promise<void>

export const defaultSendTrialEndingEmail: SendTrialEndingEmail = async (input) => {
  await getResend().emails.send({
    from: 'Beebas <noreply@beebas.my>',
    to: input.to,
    subject: `Your Beebas Pro trial ends in ${input.daysLeft} days`,
    html: buildTrialEndingHtml({
      to: input.to,
      planName: input.planName,
      trialEndDate: input.trialEndDate,
      daysLeft: input.daysLeft,
      billingPortalUrl: input.billingPortalUrl,
    }),
  })
}

function dataTrialDays(n: number): string {
  return n.toString()
}

// ---------- admin alerts (AP-09 lifecycle events) ----------

export type AdminAlertInput = {
  eventType: string
  objectId: string | null
  action: 'revoked' | 'restored' | 'alert_only'
  summary: string
  userEmail?: string | null
}

export type SendAdminAlert = (input: AdminAlertInput) => Promise<void>

/** Internal alert recipient (AP-09) — never a customer address. */
const ADMIN_EMAIL = 'admin@beebas.my'

export const defaultSendAdminAlert: SendAdminAlert = async (input) => {
  await getResend().emails.send({
    from: 'Beebas <noreply@beebas.my>',
    to: ADMIN_EMAIL,
    subject: `[Beebas billing] ${input.eventType} → ${input.action}`,
    html: buildAdminAlertHtml(input),
  })
}

// ---------- deps ----------

export type ProcessDeps = {
  store: BillingEventStore
  userStore: UserStore
  stripe: {
    subscriptions: { retrieve(id: string): Promise<Stripe.Subscription> }
    checkout: {
      sessions: {
        list(params: { payment_intent: string; limit: number }): Promise<{ data: Stripe.Checkout.Session[] }>
      }
    }
    charges: { retrieve(id: string): Promise<Stripe.Charge> }
  }
  sendPaymentConfirmation?: SendPaymentConfirmation
  sendAdminAlert?: SendAdminAlert
  /**
   * R-44 (D-01): welcome + trial-ending customer emails. Optional so unit
   * tests that do not model customer emails keep exercising the legacy path;
   * the webhook route always wires them in production.
   */
  sendWelcomeEmail?: SendWelcomeEmail
  sendTrialEndingEmail?: SendTrialEndingEmail
  /**
   * R-40 (D-09): lifetime first-100 cap. Optional so unit tests that do not
   * model the cap keep exercising the legacy path; the webhook route always
   * wires it, so production enforces the cap on every lifetime payment.
   */
  lifetimeCap?: LifetimeCap
}

/** R-40 (D-09): lifetime reservation lifecycle (backed by the cap functions). */
export type LifetimeCap = {
  /** Re-check under the lock and clear the reservation; false if refused. */
  confirm(userId: string): Promise<boolean>
  /** Free the reservation early (expired/cancelled session). */
  release(userId: string): Promise<void>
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

/** How a Stripe charge maps back to a Beebas user (AP-09 scope decisions). */
type MappedChargeUser = { userId: string; kind: 'lifetime' | 'subscription' }

/**
 * Resolve which Beebas user a charge belongs to (R-12 / AP-09):
 * 1. one-time purchase → Checkout session by payment_intent (mode=payment)
 * 2. subscription invoice charge → Stripe customer → users table
 * Returns null for unrelated charges (→ row `ignored`, no alert).
 */
async function resolveChargeUser(
  charge: Stripe.Charge,
  deps: ProcessDeps
): Promise<MappedChargeUser | null> {
  const pi =
    typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id
  if (pi) {
    const { data } = await deps.stripe.checkout.sessions.list({ payment_intent: pi, limit: 1 })
    const session = data?.[0]
    if (session?.mode === 'payment' && session.metadata?.supabase_user_id) {
      return { userId: session.metadata.supabase_user_id, kind: 'lifetime' }
    }
  }
  const customerId = typeof charge.customer === 'string' ? charge.customer : charge.customer?.id
  if (customerId) {
    const userId = await deps.userStore.findByCustomerId(customerId)
    if (userId) return { userId, kind: 'subscription' }
  }
  return null
}

/** Send the AP-09 admin alert (injectable in tests via deps.sendAdminAlert). */
async function sendLifecycleAlert(
  deps: ProcessDeps,
  event: Stripe.Event,
  input: {
    action: AdminAlertInput['action']
    objectId: string | null
    summary: string
    userId?: string | null
  }
): Promise<void> {
  const send = deps.sendAdminAlert ?? defaultSendAdminAlert
  await send({
    eventType: event.type,
    objectId: input.objectId,
    action: input.action,
    summary: input.summary,
    userEmail: input.userId ? await deps.userStore.getEmail(input.userId) : null,
  })
}

// ---------- email payload helpers ----------

function subscriptionAmount(sub: Stripe.Subscription): number {
  const unit = sub.items.data[0]?.price?.unit_amount
  return unit ? unit / 100 : 0
}

function subscriptionPlanName(sub: Stripe.Subscription): string {
  return sub.items?.data[0]?.price?.nickname || 'Pro'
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
  let welcomeEmail: WelcomeEmailInput | null = null
  let welcomeEmailUserId: string | null = null
  let trialEndingEmail: TrialEndingEmailInput | null = null
  let trialEndingEmailUserId: string | null = null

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

      // R-44 (D-01): welcome email on trial start — only on created, only for
      // trialing subscriptions, only on first delivery (idempotent).
      if (event.type === 'customer.subscription.created' && subscription.status === 'trialing' && opts.firstDelivery) {
        const trialEnd = subscription.trial_end
        if (typeof trialEnd === 'number') {
          const trialEndDate = new Date(trialEnd * 1000).toLocaleDateString('en-MY', {
            year: 'numeric', month: 'long', day: 'numeric',
          })
          const trialDays = Math.ceil((trialEnd * 1000 - Date.now()) / 86_400_000)
          welcomeEmailUserId = userId
          welcomeEmail = {
            to: '',
            planName: subscriptionPlanName(subscription),
            trialEndDate,
            trialDays: Math.max(1, trialDays),
          }
        }
      }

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

      // R-40 (D-09): enforce the lifetime cap on confirmation. When the cap
      // module is wired (production), a missing/invalid reservation with the
      // cap full refuses the grant. When absent (legacy unit tests), skip.
      if (deps.lifetimeCap) {
        const confirmed = await deps.lifetimeCap.confirm(userId)
        if (!confirmed) {
          console.warn(`[webhook] Lifetime cap refused reservation for ${userId} — not granting (R-40)`)
          await sendLifecycleAlert(deps, event, {
            action: 'alert_only',
            objectId: session.id,
            userId,
            summary:
              'Lifetime cap: reservation invalid at confirmation and cap full — not granted (R-40); reconcile manually.',
          })
          await store.markIgnored(event.id)
          return { httpStatus: 200, outcome: 'ignored' }
        }
      }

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

    case 'charge.refunded': {
      // AP-09 package B: full refund of a LIFETIME purchase → revoke to
      // 'cancelled'; partial refunds and subscription charges → alert only.
      const charge = event.data.object as Stripe.Charge
      const mapped = await resolveChargeUser(charge, deps)
      if (!mapped) {
        console.log(`[webhook] Refund for unrelated charge ${charge.id} — ignored`)
        await store.markIgnored(event.id)
        return { httpStatus: 200, outcome: 'ignored' }
      }
      const fullRefund = charge.refunded === true
      let action: AdminAlertInput['action'] = 'alert_only'
      if (mapped.kind === 'lifetime' && fullRefund) {
        const result = await applyStatusChange(deps.userStore, mapped.userId, 'cancelled', {
          authoritativeDowngrade: true,
        })
        action = result.applied ? 'revoked' : 'alert_only'
      }
      await sendLifecycleAlert(deps, event, {
        action,
        objectId: charge.id,
        userId: mapped.userId,
        summary:
          action === 'revoked'
            ? 'Full refund of a lifetime purchase → status set to cancelled (AP-09).'
            : mapped.kind === 'lifetime'
              ? 'Partial refund — no entitlement change (AP-09 revokes full refunds only).'
              : 'Subscription-charge refund — alert only (AP-09: lifetime purchases only).',
      })
      break
    }

    case 'charge.dispute.created': {
      // AP-09 package B: dispute on a lifetime charge → revoke IMMEDIATELY.
      const dispute = event.data.object as Stripe.Dispute
      const chargeRef = typeof dispute.charge === 'string' ? dispute.charge : dispute.charge?.id
      if (!chargeRef) {
        await store.markIgnored(event.id)
        return { httpStatus: 200, outcome: 'ignored' }
      }
      const charge = await deps.stripe.charges.retrieve(chargeRef)
      const mapped = await resolveChargeUser(charge, deps)
      if (!mapped) {
        console.log(`[webhook] Dispute for unrelated charge ${chargeRef} — ignored`)
        await store.markIgnored(event.id)
        return { httpStatus: 200, outcome: 'ignored' }
      }
      let action: AdminAlertInput['action'] = 'alert_only'
      if (mapped.kind === 'lifetime') {
        const result = await applyStatusChange(deps.userStore, mapped.userId, 'cancelled', {
          authoritativeDowngrade: true,
        })
        action = result.applied ? 'revoked' : 'alert_only'
      }
      await sendLifecycleAlert(deps, event, {
        action,
        objectId: dispute.id,
        userId: mapped.userId,
        summary:
          action === 'revoked'
            ? 'Dispute opened on a lifetime charge → access revoked to cancelled (AP-09).'
            : 'Dispute on a subscription charge — alert only, no entitlement change (AP-09).',
      })
      break
    }

    case 'charge.dispute.closed': {
      // AP-09 package B: closed WON on a lifetime charge → restore pro_lifetime;
      // lost/expired → stays revoked. Resolver keeps planner statuses protected.
      const dispute = event.data.object as Stripe.Dispute
      const chargeRef = typeof dispute.charge === 'string' ? dispute.charge : dispute.charge?.id
      if (!chargeRef) {
        await store.markIgnored(event.id)
        return { httpStatus: 200, outcome: 'ignored' }
      }
      const charge = await deps.stripe.charges.retrieve(chargeRef)
      const mapped = await resolveChargeUser(charge, deps)
      if (!mapped) {
        await store.markIgnored(event.id)
        return { httpStatus: 200, outcome: 'ignored' }
      }
      const won = dispute.status === 'won'
      let action: AdminAlertInput['action'] = 'alert_only'
      let summary: string
      if (mapped.kind === 'lifetime' && won) {
        const result = await applyStatusChange(deps.userStore, mapped.userId, 'pro_lifetime')
        action = result.applied ? 'restored' : 'alert_only'
        summary = result.applied
          ? 'Dispute won → lifetime access restored (pro_lifetime) (AP-09).'
          : 'Dispute won but status unchanged (already paid / protected) (AP-09).'
      } else if (mapped.kind === 'lifetime') {
        summary = 'Dispute lost/expired → access stays revoked (cancelled) (AP-09).'
      } else {
        summary = 'Subscription dispute closed — alert only, no entitlement change (AP-09).'
      }
      await sendLifecycleAlert(deps, event, {
        action,
        objectId: dispute.id,
        userId: mapped.userId,
        summary,
      })
      break
    }

    case 'invoice.payment_failed': {
      // AP-09 package B: alert only — customer.subscription.* events own status.
      const invoice = event.data.object as Stripe.Invoice
      const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id
      const userId = customerId ? await deps.userStore.findByCustomerId(customerId) : null
      if (!userId) {
        await store.markIgnored(event.id)
        return { httpStatus: 200, outcome: 'ignored' }
      }
      await sendLifecycleAlert(deps, event, {
        action: 'alert_only',
        objectId: invoice.id,
        userId,
        summary: 'Invoice payment failed — alert only, no entitlement change (AP-09).',
      })
      break
    }

    case 'customer.subscription.trial_will_end': {
      // AP-09 / D-01: admin alert + customer email (R-44).
      const sub = event.data.object as Stripe.Subscription
      const userId = await resolveUserId(sub, deps.userStore)
      if (!userId) {
        await store.markIgnored(event.id)
        return { httpStatus: 200, outcome: 'ignored' }
      }
      await sendLifecycleAlert(deps, event, {
        action: 'alert_only',
        objectId: sub.id,
        userId,
        summary: 'Trial ending soon — customer email sent (R-44) + admin alert.',
      })

      // R-44 (D-01): customer trial-ending email — only on first delivery.
      if (opts.firstDelivery && typeof sub.trial_end === 'number') {
        const trialEndDate = new Date(sub.trial_end * 1000).toLocaleDateString('en-MY', {
          year: 'numeric', month: 'long', day: 'numeric',
        })
        const daysLeft = Math.ceil((sub.trial_end * 1000 - Date.now()) / 86_400_000)
        trialEndingEmailUserId = userId
        trialEndingEmail = {
          to: '',
          planName: subscriptionPlanName(sub),
          trialEndDate,
          daysLeft: Math.max(1, daysLeft),
          billingPortalUrl: 'https://beebas.my/dashboard',
        }
      }
      break
    }

    case 'checkout.session.expired': {
      const session = event.data.object as Stripe.Checkout.Session
      const userId = session.metadata?.supabase_user_id
      // R-40 (D-09): free a lifetime slot early for an abandoned/cancelled
      // payment session. Subscription sessions own no reservation.
      if (session.mode === 'payment' && userId && deps.lifetimeCap) {
        await deps.lifetimeCap.release(userId)
      }
      await store.markIgnored(event.id)
      return { httpStatus: 200, outcome: 'ignored' }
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

  // R-44 (D-01): welcome email — idempotent via billing_events.email_sent.
  if (welcomeEmail && welcomeEmailUserId && !(await store.isEmailSent(event.id))) {
    const to = await userStore.getEmail(welcomeEmailUserId)
    if (to) {
      const send = deps.sendWelcomeEmail ?? defaultSendWelcomeEmail
      await send({ ...welcomeEmail, to })
      await store.markEmailSent(event.id)
      console.log(`[webhook] Sent welcome email to ${to}`)
    }
  }

  // R-44 (D-01): trial-ending email — idempotent via billing_events.email_sent.
  if (trialEndingEmail && trialEndingEmailUserId && !(await store.isEmailSent(event.id))) {
    const to = await userStore.getEmail(trialEndingEmailUserId)
    if (to) {
      const send = deps.sendTrialEndingEmail ?? defaultSendTrialEndingEmail
      await send({ ...trialEndingEmail, to })
      await store.markEmailSent(event.id)
      console.log(`[webhook] Sent trial-ending email to ${to}`)
    }
  }

  await store.markProcessed(event.id)
  return { httpStatus: 200, outcome: 'processed' }
}