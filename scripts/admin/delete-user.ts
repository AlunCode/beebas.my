/**
 * R-27 (AP-21): account deletion — service-role, run MANUALLY per
 * docs/ops/account-deletion-runbook.md.
 *
 * - Dry-run by default; `--execute` performs the deletion.
 * - Refuses to run without `--ticket` (no bulk mode — one user per run).
 * - Before deleting: unlinks Couple Mode and records the `unlinked` audit
 *   event (R-16); refuses `--execute` while a paid Stripe subscription is
 *   still active (cancel it first — runbook step 4).
 * - Deletion cascades per V-12: auth.users → users → debts/payments/
 *   milestones/clients; users.partner_id → SET NULL.
 *
 * Usage (Node ≥ 22.6 runs .ts directly):
 *   $env:SUPABASE_URL = 'https://xxx.supabase.co'
 *   $env:SUPABASE_SERVICE_ROLE_KEY = 'eyJ...'
 *   $env:STRIPE_SECRET_KEY = 'sk_...'              # optional but recommended
 *   node scripts/admin/delete-user.ts --email user@example.com --ticket OPS-123
 *   ... add --execute to delete
 */
import { createClient } from '@supabase/supabase-js'
import Stripe from 'stripe'

type Args = { email: string; ticket: string; execute: boolean }

function parseArgs(argv: string[]): Args | null {
  let email = ''
  let ticket = ''
  let execute = false
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--email') email = argv[++i] ?? ''
    else if (arg === '--ticket') ticket = argv[++i] ?? ''
    else if (arg === '--execute') execute = true
  }
  if (!email.trim() || !ticket.trim()) return null
  return { email: email.trim().toLowerCase(), ticket: ticket.trim(), execute }
}

const USAGE =
  'Usage: node scripts/admin/delete-user.ts --email <registered email> --ticket <ref> [--execute]'

/**
 * Minimal structural client for the count queries. Deliberately NOT
 * `ReturnType<typeof createClient>`: supabase-js overload/generic drift
 * across versions (e.g. the newer `PostgrestVersion` generic) makes that
 * resolve to an overload incompatible with the actual call — owner-reported
 * type error. Structural typing works on any version.
 */
type CountClient = {
  from(table: string): {
    select(
      columns: string,
      options: { count: 'exact'; head: true }
    ): PromiseLike<{ count: number | null; error: { message: string } | null }>
  }
}

async function countRows(
  supabase: CountClient,
  table: string,
  column: string,
  value: string
): Promise<number> {
  const { count, error } = await supabase
    .from(table)
    .select('id', { count: 'exact', head: true })
    .eq(column, value)
  if (error) throw new Error(`${table}: ${error.message}`)
  return count ?? 0
}

/** Escape LIKE wildcards so an email can never match a different user. */
function exactIlikePattern(email: string): string {
  return email.replace(/[\\%_]/g, (m) => `\\${m}`)
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args) {
    console.error('Missing --email and/or --ticket (a ticket reference is required; no bulk mode).')
    console.error(USAGE)
    process.exit(1)
  }

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    console.error('Set SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.')
    process.exit(1)
  }
  const supabase = createClient(url, key, { auth: { persistSession: false } })

  // 1. Locate the user (public.users is the source of truth for the email).
  const { data: userRow, error: findError } = await supabase
    .from('users')
    .select('id, email, partner_id, couple_invitee, subscription_status, stripe_customer_id')
    .ilike('email', exactIlikePattern(args.email))
    .maybeSingle()
  if (findError) {
    console.error(findError.message)
    process.exit(1)
  }
  if (!userRow) {
    // Safe no-op: re-running after a successful deletion is fine.
    console.log(`No user found for ${args.email} — nothing to do (safe no-op).`)
    process.exit(0)
  }
  const userId = userRow.id as string

  // 2. Row counts (dry-run report + post-delete verification baseline).
  const counts: Record<string, number> = {
    users: await countRows(supabase, 'users', 'id', userId),
    debts: await countRows(supabase, 'debts', 'user_id', userId),
    payments: await countRows(supabase, 'payments', 'user_id', userId),
    milestones: await countRows(supabase, 'milestones', 'user_id', userId),
    clients: await countRows(supabase, 'clients', 'planner_id', userId),
    invites: 0,
  }
  const invitesAsInviter = await countRows(supabase, 'couple_invites', 'inviter_id', userId)
  const { count: invitesAsRedeemer, error: inviteErr } = await supabase
    .from('couple_invites')
    .select('id', { count: 'exact', head: true })
    .eq('consumed_by', userId)
  if (inviteErr) throw new Error(inviteErr.message)
  counts.invites = invitesAsInviter + (invitesAsRedeemer ?? 0)

  // 3. Stripe guard: refuse to delete while a paid subscription is live.
  let activeSub = false
  if (process.env.STRIPE_SECRET_KEY && userRow.stripe_customer_id) {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
      apiVersion: '2026-03-25.dahlia',
    })
    const subs = await stripe.subscriptions.list({
      customer: userRow.stripe_customer_id as string,
      status: 'active',
      limit: 10,
    })
    activeSub = subs.data.length > 0
  }

  // 4. Report (stdout is for the operator; the completion LOG line below
  //    contains no personal data — runbook step 9).
  console.log(`\nAccount deletion — ${args.email} (ticket ${args.ticket})`)
  console.log(args.execute ? 'MODE: EXECUTE' : 'MODE: DRY-RUN (no changes)')
  for (const [table, n] of Object.entries(counts)) {
    console.log(`  ${table.padEnd(12)} ${n}`)
  }
  if (userRow.partner_id) console.log('  couple: linked (will unlink + audit first)')
  if (activeSub) console.log('  stripe: ACTIVE subscription present')

  if (!args.execute) {
    console.log('\nDry-run only. Re-run with --execute after the runbook steps (Stripe cancellation).')
    process.exit(0)
  }
  if (activeSub) {
    console.error('\nREFUSED: cancel the Stripe subscription first (runbook step 4), then re-run.')
    process.exit(1)
  }

  // 5. Unlink Couple Mode first, recording the R-16 audit event
  //    (mirrors unlink_couple(); the service role has no auth.uid()).
  if (userRow.partner_id) {
    const partnerId = userRow.partner_id as string
    if (userRow.couple_invitee && userRow.subscription_status === 'pro') {
      const revert = await supabase
        .from('users')
        .update({ subscription_status: 'free' })
        .eq('id', userId)
        .eq('couple_invitee', true)
      if (revert.error) throw new Error(revert.error.message)
    }
    const clearTarget = await supabase
      .from('users')
      .update({ partner_id: null, couple_invitee: false })
      .eq('id', userId)
    if (clearTarget.error) throw new Error(clearTarget.error.message)
    const clearPartner = await supabase
      .from('users')
      .update({ partner_id: null, couple_invitee: false })
      .eq('id', partnerId)
    if (clearPartner.error) throw new Error(clearPartner.error.message)
    const audit = await supabase.from('sharing_audit_events').insert({
      event_type: 'unlinked',
      actor_id: userId,
      subject_id: partnerId,
    })
    if (audit.error) throw new Error(audit.error.message)
    console.log('  unlinked Couple Mode + recorded unlinked audit event (R-16)')
  }

  // 6. Delete the auth user — everything cascades per V-12.
  const { error: delError } = await supabase.auth.admin.deleteUser(userId)
  if (delError) throw new Error(delError.message)

  // 7. Verify: all personal rows gone (partner side cleared in step 5 / FK SET NULL).
  const after: Record<string, number> = {
    users: await countRows(supabase, 'users', 'id', userId),
    debts: await countRows(supabase, 'debts', 'user_id', userId),
    payments: await countRows(supabase, 'payments', 'user_id', userId),
    milestones: await countRows(supabase, 'milestones', 'user_id', userId),
    clients: await countRows(supabase, 'clients', 'planner_id', userId),
  }
  const leftovers = Object.entries(after).filter(([, n]) => n > 0)
  if (leftovers.length > 0) {
    console.error('POST-CHECK FAILED — rows remain:', leftovers)
    process.exit(1)
  }
  console.log('  post-check: users/debts/payments/milestones/clients = 0')

  // Completion log line — deliberately contains NO personal data (runbook).
  console.log(`\n[account-deleted] ticket=${args.ticket} date=${new Date().toISOString().slice(0, 10)}`)
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})