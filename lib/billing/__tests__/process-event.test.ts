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

function makeStripe(sub: Stripe.Subscription) {
  const retrieve = vi.fn(async () => sub)
  return { stripe: { subscriptions: { retrieve } }, retrieve }
}

function depsOf(args: {
  store: BillingEventStore
  userStore: UserStore
  stripe?: ProcessDeps['stripe']
  send?: ProcessDeps['sendPaymentConfirmation']
}) {
  const sent: PaymentConfirmationInput[] = []
  const deps: ProcessDeps = {
    store: args.store,
    userStore: args.userStore,
    stripe: args.stripe ?? { subscriptions: { retrieve: async () => activeSubscription() } },
    sendPaymentConfirmation:
      args.send ??
      (async (input) => {
        sent.push(input)
      }),
  }
  return { deps, sent }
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