#!/usr/bin/env node
/**
 * R-12 helper: compare Stripe subscription states to DB statuses (READ ONLY).
 * Catches portal-only changes that the webhook missed (plan R-12).
 *
 * Usage:
 *   $env:STRIPE_SECRET_KEY = 'sk_...'
 *   $env:SUPABASE_URL = 'https://xxx.supabase.co'
 *   $env:SUPABASE_SERVICE_ROLE_KEY = 'eyJ...'
 *   node scripts/recon/reconcile-entitlements.mjs
 *
 * Prints a mismatch report to stdout. Writes nothing — no DB writes, no
 * Stripe writes. Exit 0 always (report tool, not a gate).
 * Lifetime (one-time) purchases are not verifiable from subscriptions —
 * check those in the Stripe dashboard against billing_events.
 */
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'

const stripeKey = process.env.STRIPE_SECRET_KEY
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!stripeKey || !url || !key) {
  console.error(
    'Set STRIPE_SECRET_KEY, SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.'
  )
  process.exit(1)
}

const stripe = new Stripe(stripeKey)
const supabase = createClient(url, key, { auth: { persistSession: false } })

/** Mirror of lib/billing/entitlement-status.ts statusFromSubscription — keep in sync. */
function expectedFromSub(sub) {
  const planType = sub.metadata?.plan_type
  switch (sub.status) {
    case 'active':
    case 'trialing':
      return planType === 'planner_annual' || planType === 'planner_monthly' ? planType : 'pro'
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

async function listAllSubscriptions() {
  const all = []
  let startingAfter
  for (;;) {
    const page = await stripe.subscriptions.list({
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    })
    all.push(...page.data)
    if (!page.has_more || page.data.length === 0) break
    startingAfter = page.data[page.data.length - 1].id
  }
  return all
}

async function main() {
  const { data: users, error } = await supabase
    .from('users')
    .select('id, email, stripe_customer_id, subscription_status, couple_invitee')
    .not('stripe_customer_id', 'is', null)
  if (error) {
    console.error('users query failed:', error.message)
    process.exit(1)
  }

  const subs = await listAllSubscriptions()
  const byCustomer = new Map()
  for (const sub of subs) {
    const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id
    if (!customerId) continue
    if (!byCustomer.has(customerId)) byCustomer.set(customerId, [])
    byCustomer.get(customerId).push(sub)
  }

  const PAID = ['pro', 'pro_lifetime', 'planner_monthly', 'planner_annual']
  const mismatches = []
  for (const user of users) {
    const customerSubs = byCustomer.get(user.stripe_customer_id) ?? []
    const live = customerSubs.find((s) => s.status === 'active' || s.status === 'trialing')
    const expected = live ? expectedFromSub(live) : null

    if (live && expected) {
      if (!PAID.includes(user.subscription_status)) {
        mismatches.push({
          issue: 'STRIPE ACTIVE BUT DB NOT PAID (user may have lost access)',
          user,
          stripe: `${live.status}${live.metadata?.plan_type ? `/${live.metadata.plan_type}` : ''}`,
          expected,
        })
      }
      continue
    }

    // No live subscription: a DB 'pro' without a couple grant is stale.
    // (pro_lifetime / planner_* come from other sources — skipped.)
    if (user.subscription_status === 'pro' && !user.couple_invitee) {
      mismatches.push({
        issue: 'DB PRO WITHOUT ACTIVE STRIPE SUB (stale grant)',
        user,
        stripe: customerSubs.map((s) => s.status).join(', ') || 'none',
        expected: 'free/cancelled',
      })
    }
  }

  console.log(
    `Checked ${users.length} users with a Stripe customer id against ${subs.length} Stripe subscriptions.`
  )
  if (mismatches.length === 0) {
    console.log('No mismatches.')
    return
  }
  console.log(`\n${mismatches.length} mismatch(es):`)
  for (const m of mismatches) {
    console.log(`- [${m.issue}]`)
    console.log(`    user:    ${m.user.email} (${m.user.id})`)
    console.log(
      `    db:      ${m.user.subscription_status}${m.user.couple_invitee ? ' (couple grant)' : ''}`
    )
    console.log(`    stripe:  ${m.stripe}`)
    console.log(`    expect:  ${m.expected}`)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})