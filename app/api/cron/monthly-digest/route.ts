import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { createAdminClient } from '@/lib/supabase/admin'
import { calculate } from '@/lib/calculator/engine'
import { getResend, buildDigestHtml } from '@/lib/email'
import { decideDigestClaim, isDigestCandidate, type DigestLedgerRow } from '@/lib/digest/claim'
import type { Strategy } from '@/lib/calculator/types'

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://beebas.my'

function monthLabel(yyyyMM: string | null) {
  if (!yyyyMM) return 'Not reached (600-month cap)'
  const [y, m] = yyyyMM.split('-')
  return new Date(Number(y), Number(m) - 1).toLocaleDateString('en-MY', { month: 'long', year: 'numeric' })
}

/**
 * Period key "YYYY-MM" computed in Asia/Kuala_Lumpur (Blueprint §5.4;
 * plan R-30 test: the period key is MYT, not UTC).
 */
export function digestPeriod(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
    year: 'numeric',
    month: '2-digit',
  }).format(now)
}

type Admin = ReturnType<typeof createAdminClient>

/**
 * Claim this period's ledger slot (plan R-30: claim BEFORE sending — never
 * twice per period). A fresh row is the first attempt; an existing FAILED
 * row may retry until MAX_DIGEST_ATTEMPTS (CAS bump so concurrent runs
 * cannot both send); sent/skipped/gave-up rows are skipped by
 * decideDigestClaim.
 */
async function claimSlot(supabase: Admin, userId: string, period: string): Promise<'send' | 'skip'> {
  const { error: insertError } = await supabase.from('digest_sends').insert({
    user_id: userId,
    period,
    status: 'failed',
    attempts: 1,
    last_error: 'in progress',
  })
  if (!insertError) return 'send'
  if (insertError.code !== '23505') {
    // Not a unique violation (e.g. the user was deleted mid-run) — no send.
    console.error('[digest] claim insert error:', insertError.message)
    return 'skip'
  }

  const { data: row } = await supabase
    .from('digest_sends')
    .select('status, attempts')
    .eq('user_id', userId)
    .eq('period', period)
    .maybeSingle()
  if (!row) return 'skip' // vanished between conflict and read (deleted user)

  const decision = decideDigestClaim({
    status: row.status as DigestLedgerRow['status'],
    attempts: row.attempts,
  })
  if (decision.action === 'skip') return 'skip'

  // Retry: CAS-bump the attempt budget so overlapping runs cannot both send.
  const { data: bumped } = await supabase
    .from('digest_sends')
    .update({ attempts: row.attempts + 1, last_error: 'in progress' })
    .eq('user_id', userId)
    .eq('period', period)
    .eq('status', 'failed')
    .eq('attempts', row.attempts)
    .select('status')
  return bumped && bumped.length > 0 ? 'send' : 'skip'
}

/** Record a terminal outcome for (user, period). */
async function settle(
  supabase: Admin,
  userId: string,
  period: string,
  outcome: 'sent' | 'failed' | 'skipped',
  lastError?: string
) {
  await supabase.from('digest_sends').upsert(
    {
      user_id: userId,
      period,
      status: outcome,
      last_error: lastError ?? null,
      ...(outcome === 'sent' ? { sent_at: new Date().toISOString() } : {}),
    },
    { onConflict: 'user_id,period' }
  )
}

export async function GET(request: NextRequest) {
  // Vercel Cron sends Authorization: Bearer <CRON_SECRET>
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse('Unauthorized', { status: 401 })
  }

  const supabase = createAdminClient()
  const period = digestPeriod(new Date())

  // AP-22 audience: ALL paid statuses (isPaidStatus, R-06 — replaces the
  // literal 'pro' filter) + explicit opt-in (Blueprint §13.1).
  const { data: users, error } = await supabase
    .from('users')
    .select('id, email, partner_id, digest_opted_out, subscription_status')
    .neq('subscription_status', 'free')

  if (error) {
    console.error('[digest] fetch users error:', error)
    // R-35 (AP-24 / H12): tag cron failures for Sentry (unexpected throws
    // in this handler are captured via instrumentation onRequestError).
    Sentry.captureMessage(`monthly digest failed: ${error.message}`, {
      level: 'error',
      tags: { area: 'cron-monthly-digest' },
    })
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Verified AND not disabled/banned — one auth-level pass (plan step 5).
  const deliverable = new Set<string>()
  for (let page = 1; ; page++) {
    const { data: pageData } = await supabase.auth.admin.listUsers({ page, perPage: 1000 })
    for (const u of pageData?.users ?? []) {
      if (u.email_confirmed_at && !u.banned_until) deliverable.add(u.id)
    }
    if (!pageData || pageData.users.length < 1000) break
  }

  let sent = 0
  let skipped = 0
  const errors: string[] = []

  for (const user of (users ?? []).filter(isDigestCandidate)) {
    // Skip deleted (row gone), disabled/banned, unverified-email users.
    if (!deliverable.has(user.id)) {
      await settle(supabase, user.id, period, 'skipped', 'unverified or disabled')
      skipped++
      continue
    }

    // Idempotent claim (plan: running twice in one period sends once).
    if ((await claimSlot(supabase, user.id, period)) === 'skip') {
      skipped++
      continue
    }

    // Fetch debts (own + partner's), active only (R-28)
    const userIds = user.partner_id ? [user.id, user.partner_id] : [user.id]
    const { data: debts } = await supabase
      .from('debts')
      .select('id, name, balance, interest_rate, minimum_payment')
      .in('user_id', userIds)
      .is('archived_at', null)

    if (!debts || debts.length === 0) {
      await settle(supabase, user.id, period, 'skipped', 'no active debts')
      skipped++
      continue
    }

    const calcDebts = debts.map(d => ({
      id: d.id,
      name: d.name,
      balance: d.balance,
      interestRate: d.interest_rate,
      minimumPayment: d.minimum_payment,
    }))

    // Default to avalanche (saves more money)
    const strategy: Strategy = 'avalanche'
    const result = calculate({ debts: calcDebts, extraPayment: 0, strategy })

    const now = new Date()
    const month = now.toLocaleDateString('en-MY', { month: 'long', year: 'numeric' })
    const unsubscribeUrl = `${BASE_URL}/unsubscribe?uid=${user.id}`

    const html = buildDigestHtml({
      to: user.email,
      month,
      debtFreeDate: monthLabel(result.debtFreeDate),
      debtFreeMonths: result.debtFreeMonths,
      totalBalance: debts.reduce((s, d) => s + d.balance, 0),
      totalInterestPaid: result.totalInterestPaid,
      interestSavedVsMinimum: result.interestSavedVsMinimum,
      strategy,
      debts: debts.map(d => ({ name: d.name, balance: d.balance, interestRate: d.interest_rate })),
      unsubscribeUrl,
    })

    const { error: sendError } = await getResend().emails.send({
      from: 'Beebas <digest@beebas.my>',
      to: user.email,
      subject: `Your ${month} debt progress — Beebas 🐝`,
      html,
    })

    if (sendError) {
      console.error(`[digest] send error for ${user.id}:`, sendError)
      errors.push(user.id)
      // Recorded as failed → decideDigestClaim retries up to MAX_DIGEST_ATTEMPTS.
      await settle(supabase, user.id, period, 'failed', String(sendError.message ?? sendError))
      continue
    }

    await settle(supabase, user.id, period, 'sent')
    sent++
  }

  return NextResponse.json({ period, sent, skipped, errors })
}
