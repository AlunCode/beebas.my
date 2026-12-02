#!/usr/bin/env node
/**
 * R-05 Stripe-side audit (READ ONLY).
 *
 * Usage:
 *   $env:STRIPE_SECRET_KEY = 'sk_live_...'
 *   node scripts/recon/stripe-audit.mjs recon-candidates.json
 *
 * Input: JSON array from scripts/recon/01_*.sql / 02_*.sql last result set:
 *   [{ "user_id", "stripe_customer_id", "db_status", "couple_invitee"? }, ...]
 *
 * Output: table on stdout + recon-stripe-results.json (local only, do not commit).
 *
 * Only calls list/get APIs. Never creates, updates, or cancels anything.
 */

import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

if (!process.env.STRIPE_SECRET_KEY) {
  console.error('STRIPE_SECRET_KEY is not set. Export your live secret key first.')
  process.exit(1)
}

const Stripe = require('stripe')
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2026-03-25.dahlia',
})

const inputPath = process.argv[2]
if (!inputPath) {
  console.error('Usage: node stripe-audit.mjs <candidates.json>')
  process.exit(1)
}

/** Derive the app status Stripe implies for this customer. */
function expectedStatus({ hasActiveSub, planType, hasPaidOneTime, hasAnySub }) {
  if (hasActiveSub) {
    if (planType === 'planner_monthly' || planType === 'planner_annual') return planType
    return 'pro'
  }
  if (hasPaidOneTime) return 'pro_lifetime'
  if (hasAnySub) return 'cancelled' // had subs, none active now
  return null // no Stripe evidence — leave db as-is / investigate manually
}

async function auditCustomer(row) {
  const customerId = row.stripe_customer_id
  const result = {
    user_id: row.user_id,
    stripe_customer_id: customerId,
    db_status: row.db_status,
    couple_invitee: row.couple_invitee ?? null,
    stripe_active_sub: false,
    stripe_plan_type: null,
    stripe_sub_statuses: [],
    canceled_at: null,
    has_paid_one_time: false,
    expected_status: null,
    mismatch: false,
    notes: [],
  }

  try {
    const subs = await stripe.subscriptions.list({
      customer: customerId,
      status: 'all',
      limit: 10,
    })

    result.stripe_sub_statuses = subs.data.map((s) => s.status)
    const active = subs.data.find((s) => s.status === 'active' || s.status === 'trialing')
    if (active) {
      result.stripe_active_sub = true
      result.stripe_plan_type = active.metadata?.plan_type ?? null
      result.canceled_at = null
    } else {
      const canceled = subs.data.find((s) => s.status === 'canceled')
      if (canceled) {
        result.canceled_at = canceled.ended_at
          ? new Date(canceled.ended_at * 1000).toISOString()
          : canceled.canceled_at
            ? new Date(canceled.canceled_at * 1000).toISOString()
            : null
      }
    }

    // One-time lifetime: look for a succeeded invoice with no subscription line
    // (checkout mode=payment creates a paid invoice without a sub).
    const invoices = await stripe.invoices.list({
      customer: customerId,
      status: 'paid',
      limit: 10,
    })
    result.has_paid_one_time = invoices.data.some(
      (inv) => !inv.subscription && (inv.amount_paid ?? 0) > 0
    )

    result.expected_status = expectedStatus({
      hasActiveSub: result.stripe_active_sub,
      planType: result.stripe_plan_type,
      hasPaidOneTime: result.has_paid_one_time,
      hasAnySub: subs.data.length > 0,
    })

    if (result.expected_status && result.expected_status !== row.db_status) {
      // pro vs pro_lifetime is still a mismatch worth flagging (H1 alignment)
      result.mismatch = true
      result.notes.push(
        `DB '${row.db_status}' ≠ Stripe-implied '${result.expected_status}'`
      )
    }

    if (row.couple_invitee && result.has_paid_one_time && row.db_status === 'free') {
      result.notes.push('H3: invitee appears to have lost a lifetime purchase')
    }
    if (row.couple_invitee && result.stripe_active_sub && row.db_status === 'free') {
      result.notes.push('H3: invitee appears to have lost an active subscription')
    }
  } catch (err) {
    result.notes.push(`stripe error: ${err.message}`)
  }

  return result
}

const raw = await readFile(inputPath, 'utf8')
const candidates = JSON.parse(raw)
if (!Array.isArray(candidates) || candidates.length === 0) {
  console.error('Input must be a non-empty JSON array.')
  process.exit(1)
}

console.log(`Auditing ${candidates.length} customers (read-only)...\n`)

const results = []
// Small concurrency to be gentle on the API
const CONCURRENCY = 5
for (let i = 0; i < candidates.length; i += CONCURRENCY) {
  const batch = candidates.slice(i, i + CONCURRENCY)
  results.push(...(await Promise.all(batch.map(auditCustomer))))
}

const mismatches = results.filter((r) => r.mismatch)
const withNotes = results.filter((r) => r.notes.length > 0)

const pad = (s, n) => String(s ?? '').padEnd(n)
console.log(
  pad('user_id', 12) +
    pad('customer', 24) +
    pad('db', 14) +
    pad('expected', 16) +
    pad('mismatch', 10) +
    'notes'
)
console.log('-'.repeat(100))
for (const r of results) {
  console.log(
    pad(String(r.user_id).slice(0, 8), 12) +
      pad(r.stripe_customer_id, 24) +
      pad(r.db_status, 14) +
      pad(r.expected_status ?? '—', 16) +
      pad(r.mismatch ? 'YES' : '', 10) +
      r.notes.join('; ')
  )
}

console.log(`\nTotal: ${results.length} | Mismatches: ${mismatches.length} | With notes: ${withNotes.length}`)

await writeFile('recon-stripe-results.json', JSON.stringify(results, null, 2))
console.log('Wrote recon-stripe-results.json (local only — do not commit).')
