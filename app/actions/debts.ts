'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import type { milestone_type } from '@/types/database'
import { debtInputSchema, fieldErrors, paymentInputSchema } from '@/lib/validation/debt'
import { computeMilestoneAwards } from '@/lib/debts/milestones'
import { computeStreak, streakAwardsFor } from '@/lib/debts/streaks'

export async function addDebt(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  // R-18 (AP-14): schema-parsed money fields — never parseFloat here.
  // Extra FormData keys (e.g. a client-supplied user_id) are stripped by
  // the schema; the owner always comes from the session (Blueprint §12.5).
  const parsed = debtInputSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error)
    return { ok: false as const, errors, error: Object.values(errors)[0] ?? 'Invalid input' }
  }
  const { name, balance, interest_rate, minimum_payment, debt_type, custom_category } = parsed.data

  const { error } = await supabase.from('debts').insert({
    user_id: user.id,
    name,
    balance,
    original_balance: balance,
    interest_rate,
    minimum_payment,
    debt_type,
    custom_category,
  })

  // R-09's trigger raises here for Free users beyond the 3-debt limit —
  // server-side enforcement even when the UI is bypassed.
  if (error) return { error: error.message }
  revalidatePath('/dashboard')
  return { ok: true as const, success: true }
}

type UserRow = {
  subscription_status: string | null
  partner_id: string | null
}

export async function markDebtPaid(debtId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated', milestones: [] as milestone_type[] }

  const { data } = await supabase
    .from('users')
    .select('subscription_status, partner_id')
    .eq('id', user.id)
    .single() as { data: UserRow | null; error: unknown }

  const userIds: string[] = data?.partner_id
    ? [user.id, data.partner_id]
    : [user.id]

  const { data: allDebts } = await supabase
    .from('debts')
    .select('id, user_id, balance, original_balance, archived_at')
    .in('user_id', userIds)

  if (!allDebts) return { error: 'Could not fetch debts', milestones: [] as milestone_type[] }

  // R-28 (AP-27): ARCHIVE instead of destroy — only the caller's own ACTIVE
  // row; history stays for exports and milestone totals. Balance untouched
  // (D-05 manual model — the user edits it separately).
  const { data: archived, error: archError } = await supabase
    .from('debts')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', debtId)
    .eq('user_id', user.id)
    .is('archived_at', null)
    .select('id')
  if (archError) return { error: archError.message, milestones: [] as milestone_type[] }
  // R-18: another user's debt id (RLS filters the row), already archived, or
  // gone → safe error, and no milestone credit for a debt this user does not own.
  if (!archived || archived.length === 0) {
    return { error: 'Debt not found', milestones: [] as milestone_type[] }
  }

  revalidatePath('/dashboard')

  const proStatuses = ['pro', 'pro_lifetime', 'planner_monthly', 'planner_annual']
  const subscriptionStatus = data?.subscription_status ?? ''
  if (!proStatuses.includes(subscriptionStatus)) return { success: true, milestones: [] as milestone_type[] }

  // Milestones from ACTIVE + ARCHIVED history (R-28): the snapshot above was
  // taken before the archive, so the paid debt is excluded by id.
  const { data: earned } = await supabase
    .from('milestones')
    .select('type')
    .eq('user_id', user.id)
  const earnedSet = new Set((earned ?? []).map(m => m.type))

  const toAward = computeMilestoneAwards(allDebts, debtId, [...earnedSet]) as milestone_type[]

  if (toAward.length > 0) {
    await supabase.from('milestones').insert(
      toAward.map(type => ({ user_id: user.id, type, debt_id: type === 'first_debt_paid' ? debtId : null }))
    )
  }

  return { success: true, milestones: toAward }
}

export async function updateDebt(debtId: string, formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  // R-18 (AP-14): schema-parsed; client-supplied owner ids are stripped.
  const parsed = debtInputSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error)
    return { ok: false as const, errors, error: Object.values(errors)[0] ?? 'Invalid input' }
  }
  const { name, balance, interest_rate, minimum_payment, debt_type, custom_category } = parsed.data

  const { data: updated, error } = await supabase
    .from('debts')
    .update({ name, balance, interest_rate, minimum_payment, debt_type, custom_category })
    .eq('id', debtId)
    .eq('user_id', user.id)
    // R-28: archived rows are frozen history — only active debts are editable.
    .is('archived_at', null)
    .select('id')

  if (error) return { error: error.message }
  // Another user's debt id (RLS filters the row) → safe error, no effect.
  if (!updated || updated.length === 0) return { error: 'Debt not found' }

  revalidatePath('/dashboard')
  return { ok: true as const, success: true }
}

export async function deleteDebt(debtId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const { data: deleted, error } = await supabase
    .from('debts')
    .delete()
    .eq('id', debtId)
    .eq('user_id', user.id)
    .select('id')

  if (error) return { error: error.message }
  // Another user's debt id (RLS filters the row) → safe error, no effect.
  if (!deleted || deleted.length === 0) return { error: 'Debt not found' }

  revalidatePath('/dashboard')
  return { ok: true as const, success: true }
}

/**
 * R-28 (AP-27): record a payment — HISTORY ONLY under the D-05 manual
 * balance model: appends a `payments` row and never changes debt.balance
 * (the user edits the balance separately via updateDebt; the UI says so).
 * Only the caller's own ACTIVE debt — archived rows are frozen history.
 */
export async function recordPayment(debtId: string, input: { amount: string; note?: string }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  // R-18 (AP-14): schema-parsed money — never parseFloat here.
  const parsed = paymentInputSchema.safeParse(input)
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error)
    return { ok: false as const, errors, error: Object.values(errors)[0] ?? 'Invalid input' }
  }

  const { data: debt } = await supabase
    .from('debts')
    .select('id')
    .eq('id', debtId)
    .eq('user_id', user.id)
    .is('archived_at', null)
    .maybeSingle()
  if (!debt) return { error: 'Debt not found' }

  const { error } = await supabase.from('payments').insert({
    debt_id: debtId,
    user_id: user.id,
    amount: parsed.data.amount,
    // Blueprint §5.4: calendar date in Asia/Kuala_Lumpur, not UTC.
    payment_date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date()),
    notes: parsed.data.note ?? null,
  })
  if (error) return { error: 'Could not record the payment' }

  // D-15 / R-31: streak milestones — 3/6/12 consecutive months with a
  // payment (own rows only; evaluated on the only path that writes history).
  const [{ data: dates }, { data: earnedRows }] = await Promise.all([
    supabase.from('payments').select('payment_date').eq('user_id', user.id),
    supabase.from('milestones').select('type').eq('user_id', user.id),
  ])
  const earned = (earnedRows ?? []).map(m => m.type)
  const streak = computeStreak((dates ?? []).map(d => d.payment_date), new Date())
  const awards = streakAwardsFor(streak, earned)
  if (awards.length > 0) {
    await supabase.from('milestones').insert(
      awards.map(type => ({ user_id: user.id, type }))
    )
  }

  revalidatePath('/dashboard')
  return { ok: true as const, success: true, milestones: awards }
}
