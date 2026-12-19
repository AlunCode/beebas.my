/**
 * R-11 test cases 1–7 + extras (stale 'received' reclaim, no-user event).
 * Case 8 (RLS on billing_events) lives in supabase/tests/billing_events.test.sql.
 * Case 5 (invalid signature) is exercised against the real route below.
 */
import { describe, it, expect, vi } from 'vitest'
import { createHmac } from 'node:crypto'
import type Stripe from 'stripe'
import type { NextRequest } from 'next/server'
import {
  processStripeEvent,
  type BillingEventStore,
  type BillingEventRow,
  type UserStore,
  type ProcessDeps,
  type PaymentConfirmationInput,
  type AdminAlertInput,
  type WelcomeEmailInput,
  type TrialEndingEmailInput,
} from '../process-event'
import type { SubscriptionStatus } from '../entitlement-status'

// Case 5 imports the real route, which constructs the Stripe client at module
// load — env must exist before that import (set at file load, before tests).
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY ?? 'sk_test_dummy'
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? 'whsec_test_secret'

// ── fakes ────────────────────────────────────────────────────────────────

function makeEventStore() {
  const rows = new Map<string, BillingEventRow>()
  const store: BillingEventStore = {
    async claim(e) {
      if (rows.has(e.id)) return false
      rows.set(e.id, {
        stripe_event_id: e.id,
        type: e.type,
        livemode: e.livemode,
        object_id: e.objectId,
        received_at: new Date().toISOString(),
        processed_at: null,
        status: 'received',
        error: null,
        email_sent: false,
      })
      return true
    },
    async get(id) {
      return rows.get(id) ?? null
    },
    async reclaimFailed(id) {
      const row = rows.get(id)
      if (!row || row.status !== 'failed') return false
      row.status = 'received'
      row.received_at = new Date().toISOString()
      row.error = null
      return true
    },
    async reclaimStale(id, olderThan) {
      const row = rows.get(id)
      if (!row || row.status !== 'received' || new Date(row.received_at) >= olderThan) return false
      row.received_at = new Date().toISOString()
      return true
    },
    async markProcessed(id) {
      const row = rows.get(id)
      if (row) {
        row.status = 'processed'
        row.processed_at = new Date().toISOString()
        row.error = null
      }
    },
    async markIgnored(id) {
      const row = rows.get(id)
      if (row) {
        row.status = 'ignored'
        row.processed_at = new Date().toISOString()
      }
    },
    async markFailed(id, error) {
      const row = rows.get(id)
      if (row) {
        row.status = 'failed'
        row.error = error
      }
    },
    async isEmailSent(id) {
      return rows.get(id)?.email_sent ?? false
    },
    async markEmailSent(id) {
      const row = rows.get(id)
      if (row) row.email_sent = true
    },
  }
  return { store, rows }
}

function makeUserStore(opts: { status: SubscriptionStatus; email?: string; customerId?: string }) {
  const state = { status: opts.status, coupleInvitee: false }
  const calls = { patch: 0, statusWrites: 0 }
  const store: UserStore = {
    async findByCustomerId(customerId) {
      return opts.customerId === customerId ? 'user_1' : null
    },
    async getStatus() {
      return state.status
    },
    async patch(_userId, fields) {
      calls.patch++
      if (fields.subscription_status !== undefined) {
        state.status = fields.subscription_status
        calls.statusWrites++
      }
      if (fields.couple_invitee !== undefined) state.coupleInvitee = fields.couple_invitee
    },
    async getEmail() {
      return opts.email ?? null
    },
  }
  return { store, state, calls }
}

function activeSubscription(overrides: Partial<Stripe.Subscription> = {}): Stripe.Subscription {
  return {
    id: 'sub_1',
    status: 'active',
    metadata: { supabase_user_id: 'user_1' },
    customer: 'cus_1',
    items: {
      data: [{ price: { unit_amount: 9900, nickname: 'Pro' }, current_period_end: 1_893_456_000 }],
    },
    ...overrides,
  } as unknown as Stripe.Subscription
}

function makeStripe(
  sub: Stripe.Subscription = activeSubscription(),
  extra: { sessions?: Stripe.Checkout.Session[]; charge?: Stripe.Charge } = {}
) {
  const retrieve = vi.fn(async () => sub)
  const listSessions = vi.fn(async () => ({ data: extra.sessions ?? [] }))
  const retrieveCharge = vi.fn(async () => extra.charge ?? ({ id: 'ch_default' } as Stripe.Charge))
  const stripe = {
    subscriptions: { retrieve },
    checkout: { sessions: { list: listSessions } },
    charges: { retrieve: retrieveCharge },
  }
  return { stripe, retrieve, listSessions, retrieveCharge }
}

function depsOf(args: {
  store: BillingEventStore
  userStore: UserStore
  stripe?: ProcessDeps['stripe']
  send?: ProcessDeps['sendPaymentConfirmation']
  alert?: ProcessDeps['sendAdminAlert']
  welcome?: ProcessDeps['sendWelcomeEmail']
  trialEnding?: ProcessDeps['sendTrialEndingEmail']
  lifetimeCap?: ProcessDeps['lifetimeCap']
}) {
  const sent: PaymentConfirmationInput[] = []
  const alerts: AdminAlertInput[] = []
  const welcomed: WelcomeEmailInput[] = []
  const trialEndings: TrialEndingEmailInput[] = []
  const deps: ProcessDeps = {
    store: args.store,
    userStore: args.userStore,
    stripe:
      args.stripe ?? {
        subscriptions: { retrieve: async () => activeSubscription() },
        checkout: { sessions: { list: async () => ({ data: [] }) } },
        charges: { retrieve: async () => ({ id: 'ch_default' } as Stripe.Charge) },
      },
    sendPaymentConfirmation:
      args.send ??
      (async (input) => {
        sent.push(input)
      }),
    sendAdminAlert:
      args.alert ??
      (async (input) => {
        alerts.push(input)
      }),
    sendWelcomeEmail:
      args.welcome ??
      (async (input) => {
        welcomed.push(input)
      }),
    sendTrialEndingEmail:
      args.trialEnding ??
      (async (input) => {
        trialEndings.push(input)
      }),
    ...(args.lifetimeCap ? { lifetimeCap: args.lifetimeCap } : {}),
  }
  return { deps, sent, alerts, welcomed, trialEndings }
}

/** R-40: controllable lifetime cap stub. */
function makeLifetimeCap(opts: { confirmResult: boolean; confirmCalls: { n: number }; releaseCalls: { n: number } }) {
  return {
    async confirm() {
      opts.confirmCalls.n++
      return opts.confirmResult
    },
    async release() {
      opts.releaseCalls.n++
    },
  }
}

function subEvent(partial: { eventId?: string; object?: Partial<Stripe.Subscription> } = {}): Stripe.Event {
  return {
    id: partial.eventId ?? 'evt_sub_1',
    object: 'event',
    type: 'customer.subscription.updated',
    livemode: false,
    data: {
      object: {
        id: 'sub_1',
        status: 'active',
        metadata: { supabase_user_id: 'user_1' },
        customer: 'cus_1',
        items: {
          data: [{ price: { unit_amount: 9900, nickname: 'Pro' }, current_period_end: 1_893_456_000 }],
        },
        ...partial.object,
      },
    },
  } as unknown as Stripe.Event
}

function checkoutEvent(partial: { eventId?: string; session?: Partial<Stripe.Checkout.Session> } = {}): Stripe.Event {
  return {
    id: partial.eventId ?? 'evt_cs_1',
    object: 'event',
    type: 'checkout.session.completed',
    livemode: false,
    data: {
      object: {
        id: 'cs_1',
        mode: 'payment',
        payment_status: 'paid',
        amount_total: 8000,
        metadata: { supabase_user_id: 'user_1' },
        ...partial.session,
      },
    },
  } as unknown as Stripe.Event
}

// ── R-12 (AP-09) fixtures ────────────────────────────────────────────────

const lifetimeSession = {
  id: 'cs_life',
  mode: 'payment',
  metadata: { supabase_user_id: 'user_1' },
} as unknown as Stripe.Checkout.Session

const lifeCharge = {
  id: 'ch_1',
  payment_intent: 'pi_1',
  customer: 'cus_1',
} as unknown as Stripe.Charge

function chargeRefundEvent(charge: Partial<Stripe.Charge> = {}): Stripe.Event {
  return {
    id: 'evt_refund_1',
    object: 'event',
    type: 'charge.refunded',
    livemode: false,
    data: {
      object: { id: 'ch_1', refunded: true, payment_intent: 'pi_1', customer: 'cus_1', ...charge },
    },
  } as unknown as Stripe.Event
}

function disputeEvent(
  type: 'charge.dispute.created' | 'charge.dispute.closed',
  opts: { eventId?: string; status?: string } = {}
): Stripe.Event {
  return {
    id: opts.eventId ?? (type === 'charge.dispute.created' ? 'evt_disp_created' : 'evt_disp_closed'),
    object: 'event',
    type,
    livemode: false,
    data: {
      object: {
        id: 'dp_1',
        charge: 'ch_1',
        status: opts.status ?? (type === 'charge.dispute.created' ? 'warning_needs_response' : 'lost'),
      },
    },
  } as unknown as Stripe.Event
}

function invoiceFailedEvent(): Stripe.Event {
  return {
    id: 'evt_inv_fail',
    object: 'event',
    type: 'invoice.payment_failed',
    livemode: false,
    data: { object: { id: 'in_1', customer: 'cus_1' } },
  } as unknown as Stripe.Event
}

function trialEndingEvent(): Stripe.Event {
  return {
    id: 'evt_trial_end',
    object: 'event',
    type: 'customer.subscription.trial_will_end',
    livemode: false,
    data: {
      object: {
        id: 'sub_trial',
        status: 'trialing',
        metadata: { supabase_user_id: 'user_1' },
        customer: 'cus_1',
        trial_end: Math.floor(Date.now() / 1000) + 3 * 86_400,
      },
    },
  } as unknown as Stripe.Event
}

function trialCreatedEvent(): Stripe.Event {
  return {
    id: 'evt_trial_start',
    object: 'event',
    type: 'customer.subscription.created',
    livemode: false,
    data: {
      object: {
        id: 'sub_trial',
        status: 'trialing',
        metadata: { supabase_user_id: 'user_1' },
        customer: 'cus_1',
        items: {
          data: [{ price: { unit_amount: 0, nickname: 'Pro' }, current_period_end: 1_893_456_000 }],
        },
        trial_end: Math.floor(Date.now() / 1000) + 14 * 86_400,
      },
    },
  } as unknown as Stripe.Event
}

// ── plan R-11 test cases ─────────────────────────────────────────────────

describe('processStripeEvent (R-11)', () => {
  it('1: same event ID delivered twice → state change once, second returns 200', async () => {
    const { store, rows } = makeEventStore()
    const user = makeUserStore({ status: 'free', email: 'user@example.com' })
    const { stripe, retrieve } = makeStripe(activeSubscription())
    const { deps, sent } = depsOf({ store, userStore: user.store, stripe })

    const event = subEvent()
    const first = await processStripeEvent(event, deps)
    expect(first).toEqual({ httpStatus: 200, outcome: 'processed' })
    expect(user.state.status).toBe('pro')
    expect(sent).toHaveLength(1)

    const second = await processStripeEvent(event, deps)
    expect(second).toEqual({ httpStatus: 200, outcome: 'duplicate' })
    expect(user.calls.statusWrites).toBe(1) // no second state change
    expect(sent).toHaveLength(1) // no second email
    expect(rows.get('evt_sub_1')?.status).toBe('processed')
    expect(retrieve).toHaveBeenCalledTimes(1) // duplicate never re-fetches
  })

  it('2: handler throws after DB write → failed; retry succeeds; email not sent twice', async () => {
    const { store, rows } = makeEventStore()
    const user = makeUserStore({ status: 'free', email: 'user@example.com' })
    const { stripe } = makeStripe(activeSubscription())
    let attempts = 0
    const { deps, sent } = depsOf({
      store,
      userStore: user.store,
      stripe,
      send: async (input) => {
        attempts++
        if (attempts === 1) throw new Error('resend unavailable')
        sent.push(input)
      },
    })

    const event = subEvent()
    const first = await processStripeEvent(event, deps)
    expect(first).toEqual({ httpStatus: 500, outcome: 'failed' })
    expect(rows.get('evt_sub_1')?.status).toBe('failed')
    expect(user.state.status).toBe('pro') // DB write happened before the throw

    const second = await processStripeEvent(event, deps)
    expect(second).toEqual({ httpStatus: 200, outcome: 'processed' })
    expect(rows.get('evt_sub_1')?.status).toBe('processed')
    expect(user.state.status).toBe('pro') // final state correct
    expect(user.calls.statusWrites).toBe(1) // status write not repeated
    expect(sent).toHaveLength(1) // exactly one email delivered
  })

  it('3: concurrent second delivery of a fresh event → acknowledged without processing', async () => {
    const { store, rows } = makeEventStore()
    const user = makeUserStore({ status: 'free', email: 'user@example.com' })
    const { deps, sent } = depsOf({ store, userStore: user.store })

    const event = subEvent()
    // Another delivery claimed the row first (in-flight, status 'received').
    expect(
      await store.claim({ id: event.id, type: event.type, livemode: false, objectId: 'sub_1' })
    ).toBe(true)

    const result = await processStripeEvent(event, deps)
    expect(result).toEqual({ httpStatus: 200, outcome: 'duplicate' })
    expect(user.calls.statusWrites).toBe(0)
    expect(sent).toHaveLength(0)
    expect(rows.get(event.id)?.status).toBe('received') // untouched
  })

  it('4: updated(active) processed after deleted → final cancelled (re-fetch rule)', async () => {
    const { store } = makeEventStore()
    const user = makeUserStore({ status: 'cancelled', email: 'user@example.com' })
    // Fresh state from Stripe: the subscription is gone (deleted already won).
    const { stripe, retrieve } = makeStripe(
      activeSubscription({ status: 'canceled', metadata: { supabase_user_id: 'user_1' } })
    )
    const { deps } = depsOf({ store, userStore: user.store, stripe })

    // The event payload is stale: it still claims active.
    const event = subEvent({ object: { status: 'active' } })
    const result = await processStripeEvent(event, deps)
    expect(result.outcome).toBe('processed')
    expect(retrieve).toHaveBeenCalledWith('sub_1') // ordering rule honoured
    expect(user.state.status).toBe('cancelled') // fresh state wins over payload
    expect(user.calls.statusWrites).toBe(0) // no write at all
  })

  it('5: invalid or missing signature → 400 (rejected before any event row)', async () => {
    const { POST } = await import('@/app/api/stripe/webhook/route')

    const body = JSON.stringify({
      id: 'evt_x',
      type: 'checkout.session.completed',
      data: { object: {} },
    })
    const ts = Math.floor(Date.now() / 1000)
    const badSig = createHmac('sha256', 'whsec_wrong').update(`${ts}.${body}`).digest('hex')

    const bad = await POST(
      new Request('http://localhost/api/stripe/webhook', {
        method: 'POST',
        body,
        headers: { 'stripe-signature': `t=${ts},v1=${badSig}` },
      }) as unknown as NextRequest
    )
    expect(bad.status).toBe(400)

    const missing = await POST(
      new Request('http://localhost/api/stripe/webhook', {
        method: 'POST',
        body,
      }) as unknown as NextRequest
    )
    expect(missing.status).toBe(400)
  })

  it('6: unknown event type → 200, row ignored', async () => {
    const { store, rows } = makeEventStore()
    const user = makeUserStore({ status: 'free' })
    const { deps } = depsOf({ store, userStore: user.store })

    const event = {
      id: 'evt_unknown',
      object: 'event',
      type: 'foo.bar',
      livemode: false,
      data: { object: { id: 'obj_1' } },
    } as unknown as Stripe.Event

    const result = await processStripeEvent(event, deps)
    expect(result).toEqual({ httpStatus: 200, outcome: 'ignored' })
    expect(rows.get('evt_unknown')?.status).toBe('ignored')
    expect(user.calls.statusWrites).toBe(0)
  })

  it('7: lifetime purchase → exactly one confirmation email across 3 deliveries', async () => {
    const { store, rows } = makeEventStore()
    const user = makeUserStore({ status: 'free', email: 'user@example.com' })
    const { deps, sent } = depsOf({ store, userStore: user.store })

    const event = checkoutEvent()
    const r1 = await processStripeEvent(event, deps)
    const r2 = await processStripeEvent(event, deps)
    const r3 = await processStripeEvent(event, deps)

    expect(r1.outcome).toBe('processed')
    expect(r2.outcome).toBe('duplicate')
    expect(r3.outcome).toBe('duplicate')
    expect(user.state.status).toBe('pro_lifetime')
    expect(sent).toHaveLength(1)
    expect(sent[0].planType).toBe('lifetime')
    expect(sent[0].amount).toBe(80)
    expect(rows.get('evt_cs_1')?.status).toBe('processed')
    expect(user.calls.statusWrites).toBe(1)
  })

  // ── R-40 (D-09): lifetime first-100 cap on webhook confirmation ──────────

  function checkoutExpiredEvent(eventId = 'evt_cs_exp'): Stripe.Event {
    return {
      id: eventId,
      object: 'event',
      type: 'checkout.session.expired',
      livemode: false,
      data: {
        object: { id: 'cs_exp', mode: 'payment', metadata: { supabase_user_id: 'user_1' } },
      },
    } as unknown as Stripe.Event
  }

  it('R-40: lifetime payment refused by the cap → not granted, ignored, alert, no email', async () => {
    const { store, rows } = makeEventStore()
    const user = makeUserStore({ status: 'free', email: 'user@example.com' })
    const confirmCalls = { n: 0 }
    const releaseCalls = { n: 0 }
    const { deps, sent, alerts } = depsOf({
      store,
      userStore: user.store,
      lifetimeCap: makeLifetimeCap({ confirmResult: false, confirmCalls, releaseCalls }),
    })

    const result = await processStripeEvent(checkoutEvent(), deps)

    expect(result.outcome).toBe('ignored')
    expect(user.state.status).toBe('free') // not granted
    expect(user.calls.statusWrites).toBe(0)
    expect(sent).toHaveLength(0) // no payment confirmation
    expect(confirmCalls.n).toBe(1)
    expect(alerts).toHaveLength(1) // admin alerted to reconcile
    expect(alerts[0].summary).toContain('Lifetime cap')
    expect(rows.get('evt_cs_1')?.status).toBe('ignored')
  })

  it('R-40: lifetime payment confirmed by the cap → granted, one email', async () => {
    const { store, rows } = makeEventStore()
    const user = makeUserStore({ status: 'free', email: 'user@example.com' })
    const confirmCalls = { n: 0 }
    const { deps, sent } = depsOf({
      store,
      userStore: user.store,
      lifetimeCap: makeLifetimeCap({ confirmResult: true, confirmCalls, releaseCalls: { n: 0 } }),
    })

    const result = await processStripeEvent(checkoutEvent(), deps)

    expect(result.outcome).toBe('processed')
    expect(user.state.status).toBe('pro_lifetime')
    expect(sent).toHaveLength(1)
    expect(sent[0].planType).toBe('lifetime')
    expect(confirmCalls.n).toBe(1)
    expect(rows.get('evt_cs_1')?.status).toBe('processed')
  })

  it('R-40: checkout.session.expired releases the reservation and is ignored', async () => {
    const { store, rows } = makeEventStore()
    const user = makeUserStore({ status: 'free', email: 'user@example.com' })
    const confirmCalls = { n: 0 }
    const releaseCalls = { n: 0 }
    const { deps, sent } = depsOf({
      store,
      userStore: user.store,
      lifetimeCap: makeLifetimeCap({ confirmResult: true, confirmCalls, releaseCalls }),
    })

    const result = await processStripeEvent(checkoutExpiredEvent(), deps)

    expect(result.outcome).toBe('ignored')
    expect(releaseCalls.n).toBe(1) // slot freed early
    expect(confirmCalls.n).toBe(0) // no confirmation on expiry
    expect(user.state.status).toBe('free')
    expect(sent).toHaveLength(0)
    expect(rows.get('evt_cs_exp')?.status).toBe('ignored')
  })

  it('extra: a stale received row (crashed attempt) is reprocessed', async () => {
    const { store, rows } = makeEventStore()
    const user = makeUserStore({ status: 'free', email: 'user@example.com' })
    const { deps, sent } = depsOf({ store, userStore: user.store })

    const event = checkoutEvent()
    await store.claim({ id: event.id, type: event.type, livemode: false, objectId: 'cs_1' })
    rows.get(event.id)!.received_at = new Date(Date.now() - 120_000).toISOString()

    const result = await processStripeEvent(event, deps)
    expect(result).toEqual({ httpStatus: 200, outcome: 'processed' })
    expect(user.state.status).toBe('pro_lifetime')
    expect(sent).toHaveLength(1)
  })

  it('extra: subscription event with no matching user → recorded, 200, no write', async () => {
    const { store, rows } = makeEventStore()
    const user = makeUserStore({ status: 'free', email: 'user@example.com' })
    const { stripe } = makeStripe(activeSubscription({ metadata: {}, customer: 'cus_unknown' }))
    const { deps, sent } = depsOf({ store, userStore: user.store, stripe })

    const event = subEvent({ object: { metadata: {}, customer: 'cus_unknown' } })
    const result = await processStripeEvent(event, deps)
    expect(result).toEqual({ httpStatus: 200, outcome: 'processed' })
    expect(rows.get(event.id)?.status).toBe('processed')
    expect(user.calls.statusWrites).toBe(0)
    expect(sent).toHaveLength(0)
  })
})

describe('lifecycle events (R-12 / AP-09)', () => {
  it('1: full refund of a lifetime purchase → revoked to cancelled + one alert (dup = one)', async () => {
    const { store, rows } = makeEventStore()
    const user = makeUserStore({ status: 'pro_lifetime', email: 'buyer@example.com' })
    const { stripe } = makeStripe(activeSubscription(), { sessions: [lifetimeSession] })
    const { deps, alerts } = depsOf({ store, userStore: user.store, stripe })

    const event = chargeRefundEvent()
    const first = await processStripeEvent(event, deps)
    expect(first).toEqual({ httpStatus: 200, outcome: 'processed' })
    expect(user.state.status).toBe('cancelled') // AP-09 B: revoke status = cancelled
    expect(alerts).toHaveLength(1)
    expect(alerts[0].action).toBe('revoked')
    expect(alerts[0].userEmail).toBe('buyer@example.com')

    const second = await processStripeEvent(event, deps)
    expect(second.outcome).toBe('duplicate')
    expect(alerts).toHaveLength(1) // duplicate delivery → still exactly one alert
    expect(rows.get('evt_refund_1')?.status).toBe('processed')
  })

  it('2: full refund of a subscription charge → alert only, status unchanged', async () => {
    const { store } = makeEventStore()
    const user = makeUserStore({ status: 'pro', email: 'sub@example.com', customerId: 'cus_1' })
    const { stripe } = makeStripe(activeSubscription(), { sessions: [] })
    const { deps, alerts } = depsOf({ store, userStore: user.store, stripe })

    const result = await processStripeEvent(chargeRefundEvent(), deps)
    expect(result.outcome).toBe('processed')
    expect(user.state.status).toBe('pro') // AP-09 B: lifetime purchases only
    expect(alerts).toHaveLength(1)
    expect(alerts[0].action).toBe('alert_only')
  })

  it('3: refund of an unrelated charge → ignored, no alert', async () => {
    const { store, rows } = makeEventStore()
    const user = makeUserStore({ status: 'free' }) // no customerId → unmapped
    const { stripe } = makeStripe(activeSubscription(), { sessions: [] })
    const { deps, alerts } = depsOf({ store, userStore: user.store, stripe })

    const result = await processStripeEvent(chargeRefundEvent(), deps)
    expect(result).toEqual({ httpStatus: 200, outcome: 'ignored' })
    expect(alerts).toHaveLength(0)
    expect(rows.get('evt_refund_1')?.status).toBe('ignored')
    expect(user.calls.statusWrites).toBe(0)
  })

  it('4: dispute created on a lifetime charge → revoke immediately + alert', async () => {
    const { store } = makeEventStore()
    const user = makeUserStore({ status: 'pro_lifetime', email: 'buyer@example.com' })
    const { stripe, retrieveCharge } = makeStripe(activeSubscription(), {
      sessions: [lifetimeSession],
      charge: lifeCharge,
    })
    const { deps, alerts } = depsOf({ store, userStore: user.store, stripe })

    const result = await processStripeEvent(disputeEvent('charge.dispute.created'), deps)
    expect(result.outcome).toBe('processed')
    expect(user.state.status).toBe('cancelled') // AP-09 B: immediate revoke
    expect(retrieveCharge).toHaveBeenCalledWith('ch_1')
    expect(alerts).toHaveLength(1)
    expect(alerts[0].action).toBe('revoked')
  })

  it('5: dispute closed WON on a lifetime charge → restore pro_lifetime', async () => {
    const { store } = makeEventStore()
    const user = makeUserStore({ status: 'cancelled', email: 'buyer@example.com' })
    const { stripe } = makeStripe(activeSubscription(), {
      sessions: [lifetimeSession],
      charge: lifeCharge,
    })
    const { deps, alerts } = depsOf({ store, userStore: user.store, stripe })

    const result = await processStripeEvent(
      disputeEvent('charge.dispute.closed', { status: 'won' }),
      deps
    )
    expect(result.outcome).toBe('processed')
    expect(user.state.status).toBe('pro_lifetime') // AP-09 B: won → restored
    expect(alerts).toHaveLength(1)
    expect(alerts[0].action).toBe('restored')
  })

  it('6: dispute closed LOST on a lifetime charge → stays cancelled, alert only', async () => {
    const { store } = makeEventStore()
    const user = makeUserStore({ status: 'cancelled', email: 'buyer@example.com' })
    const { stripe } = makeStripe(activeSubscription(), {
      sessions: [lifetimeSession],
      charge: lifeCharge,
    })
    const { deps, alerts } = depsOf({ store, userStore: user.store, stripe })

    const result = await processStripeEvent(
      disputeEvent('charge.dispute.closed', { status: 'lost' }),
      deps
    )
    expect(result.outcome).toBe('processed')
    expect(user.state.status).toBe('cancelled') // stays revoked
    expect(alerts).toHaveLength(1)
    expect(alerts[0].action).toBe('alert_only')
  })

  it('7: invoice.payment_failed → alert only, no entitlement change', async () => {
    const { store } = makeEventStore()
    const user = makeUserStore({ status: 'pro', email: 'sub@example.com', customerId: 'cus_1' })
    const { deps, alerts } = depsOf({ store, userStore: user.store })

    const result = await processStripeEvent(invoiceFailedEvent(), deps)
    expect(result.outcome).toBe('processed')
    expect(user.state.status).toBe('pro')
    expect(user.calls.statusWrites).toBe(0)
    expect(alerts).toHaveLength(1)
    expect(alerts[0].action).toBe('alert_only')
    expect(alerts[0].eventType).toBe('invoice.payment_failed')
  })

  it('8: trial_will_end → log + alert only, no status change', async () => {
    const { store, rows } = makeEventStore()
    const user = makeUserStore({ status: 'free', email: 'trial@example.com' })
    const { deps, alerts } = depsOf({ store, userStore: user.store })

    const result = await processStripeEvent(trialEndingEvent(), deps)
    expect(result.outcome).toBe('processed')
    expect(user.state.status).toBe('free')
    expect(user.calls.statusWrites).toBe(0)
    expect(alerts).toHaveLength(1)
    expect(alerts[0].action).toBe('alert_only')
    expect(rows.get('evt_trial_end')?.status).toBe('processed')
  })

  // ── R-44 (D-01): welcome + trial-ending customer emails ─────────────────

  it('R-44: customer.subscription.created (trialing) → welcome email sent', async () => {
    const { store } = makeEventStore()
    const user = makeUserStore({ status: 'free', email: 'trial@example.com' })
    const trialing = activeSubscription({ status: 'trialing', trial_end: Math.floor(Date.now() / 1000) + 14 * 86_400 })
    const { stripe } = makeStripe(trialing)
    const { deps, welcomed, alerts } = depsOf({
      store,
      userStore: user.store,
      stripe,
      welcome: undefined, // use defaultSendWelcomeEmail stub via depsOf
    })

    const result = await processStripeEvent(trialCreatedEvent(), deps)
    expect(result.outcome).toBe('processed')
    expect(welcomed).toHaveLength(1)
    expect(welcomed[0].to).toBe('trial@example.com')
    expect(welcomed[0].planName).toBe('Pro')
    expect(welcomed[0].trialDays).toBeGreaterThan(0)
    expect(welcomed[0].trialEndDate).toMatch(/\d{1,2} \w+ \d{4}/)
    expect(alerts).toHaveLength(0) // no admin alert for subscription.created
  })

  it('R-44: welcome email only on first delivery (duplicate → no resend)', async () => {
    const { store } = makeEventStore()
    const user = makeUserStore({ status: 'free', email: 'trial@example.com' })
    const trialing = activeSubscription({ status: 'trialing', trial_end: Math.floor(Date.now() / 1000) + 14 * 86_400 })
    const { stripe } = makeStripe(trialing)
    const { deps, welcomed } = depsOf({ store, userStore: user.store, stripe })

    await processStripeEvent(trialCreatedEvent(), deps)
    expect(welcomed).toHaveLength(1)

    // Same event ID again → duplicate, no welcome email
    const second = await processStripeEvent(trialCreatedEvent(), deps)
    expect(second.outcome).toBe('duplicate')
    expect(welcomed).toHaveLength(1) // still 1, not 2
  })

  it('R-44: trial_will_end → customer trial-ending email sent', async () => {
    const { store } = makeEventStore()
    const user = makeUserStore({ status: 'free', email: 'trial@example.com' })
    const { deps, trialEndings, alerts } = depsOf({ store, userStore: user.store })

    const result = await processStripeEvent(trialEndingEvent(), deps)
    expect(result.outcome).toBe('processed')
    expect(trialEndings).toHaveLength(1)
    expect(trialEndings[0].to).toBe('trial@example.com')
    expect(trialEndings[0].planName).toBe('Pro')
    expect(trialEndings[0].daysLeft).toBeGreaterThan(0)
    expect(trialEndings[0].trialEndDate).toContain('2026')
    expect(trialEndings[0].billingPortalUrl).toBe('https://beebas.my/dashboard')
    expect(alerts).toHaveLength(1) // admin alert still sent
  })

  it('R-44: welcome email not sent for active (non-trial) subscription.created', async () => {
    const { store } = makeEventStore()
    const user = makeUserStore({ status: 'free', email: 'user@example.com' })
    const { stripe } = makeStripe(activeSubscription())
    const { deps, welcomed } = depsOf({ store, userStore: user.store, stripe })

    const event = subEvent({ object: { status: 'active' } })
    const result = await processStripeEvent(event, deps)
    expect(result.outcome).toBe('processed')
    expect(welcomed).toHaveLength(0) // no welcome email for active subscription
  })

  it('R-44: welcome email not sent on re-delivery (idempotent via email_sent)', async () => {
    const { store } = makeEventStore()
    const user = makeUserStore({ status: 'free', email: 'trial@example.com' })
    const trialing = activeSubscription({ status: 'trialing', trial_end: Math.floor(Date.now() / 1000) + 14 * 86_400 })
    const { stripe } = makeStripe(trialing)
    const { deps, welcomed } = depsOf({ store, userStore: user.store, stripe })

    const event = trialCreatedEvent()
    await processStripeEvent(event, deps)
    expect(welcomed).toHaveLength(1)

    // Same event again → claim returns false → duplicate → no re-send
    const second = await processStripeEvent(event, deps)
    expect(second.outcome).toBe('duplicate')
    expect(welcomed).toHaveLength(1) // still 1, not re-sent
  })

  it('9: refund cannot downgrade a planner status (resolver protection holds)', async () => {
    const { store } = makeEventStore()
    const user = makeUserStore({ status: 'planner_monthly', email: 'planner@example.com' })
    const { stripe } = makeStripe(activeSubscription(), { sessions: [lifetimeSession] })
    const { deps, alerts } = depsOf({ store, userStore: user.store, stripe })

    const result = await processStripeEvent(chargeRefundEvent(), deps)
    expect(result.outcome).toBe('processed')
    expect(user.state.status).toBe('planner_monthly') // protected — no write
    expect(user.calls.statusWrites).toBe(0)
    expect(alerts).toHaveLength(1)
    expect(alerts[0].action).toBe('alert_only') // suppressed → reported as alert only
  })
})