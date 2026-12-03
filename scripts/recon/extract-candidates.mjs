#!/usr/bin/env node
/**
 * R-05 helper: generate recon-candidates.json from Supabase (READ ONLY).
 *
 * Usage:
 *   $env:SUPABASE_URL = 'https://xxx.supabase.co'
 *   $env:SUPABASE_SERVICE_ROLE_KEY = 'eyJ...'
 *   node scripts/recon/extract-candidates.mjs
 *
 * Writes recon-candidates.json (local only, gitignored) for stripe-audit.mjs.
 * Queries mirror 01_h1_h2_candidates.sql + 02_h3_couple_entitlement.sql.
 * SELECT only — no writes.
 */

import { writeFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  console.error('Set SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.')
  process.exit(1)
}

const supabase = createClient(url, key, { auth: { persistSession: false } })

async function fetchCandidates(label, query) {
  const { data, error } = await supabase.rpc('exec_sql_readonly', { query }).catch(() => ({ data: null, error: 'rpc not available' }))
  // Prefer PostgREST select over raw SQL RPC (may not exist):
  void data; void error; void label; void query
}

// Use plain PostgREST selects (no RPC needed) — same filters as the SQL files.
async function main() {
  // H1/H2: free/cancelled with a Stripe customer id
  const h1 = await supabase
    .from('users')
    .select('id, stripe_customer_id, subscription_status, couple_invitee')
    .in('subscription_status', ['free', 'cancelled'])
    .not('stripe_customer_id', 'is', null)

  if (h1.error) {
    console.error('H1 query failed:', h1.error.message)
    process.exit(1)
  }

  // H3: couple invitees that have (or had) a Stripe customer id
  const h3 = await supabase
    .from('users')
    .select('id, stripe_customer_id, subscription_status, couple_invitee')
    .eq('couple_invitee', true)
    .not('stripe_customer_id', 'is', null)

  if (h3.error) {
    console.error('H3 query failed:', h3.error.message)
    process.exit(1)
  }

  // Union by user id
  const map = new Map()
  for (const r of [...(h1.data ?? []), ...(h3.data ?? [])]) {
    map.set(r.id, {
      user_id: r.id,
      stripe_customer_id: r.stripe_customer_id,
      db_status: r.subscription_status,
      couple_invitee: r.couple_invitee,
    })
  }

  const candidates = [...map.values()]
  await writeFile('recon-candidates.json', JSON.stringify(candidates, null, 2) + '\n')
  console.log(`Wrote recon-candidates.json with ${candidates.length} customers`)
  console.log(`  H1/H2 (free|cancelled + customer): ${h1.data?.length ?? 0}`)
  console.log(`  H3 (invitee + customer):           ${h3.data?.length ?? 0}`)
  console.log('Next: node scripts/recon/stripe-audit.mjs recon-candidates.json')
}

void fetchCandidates
main().catch((e) => {
  console.error(e)
  process.exit(1)
})
