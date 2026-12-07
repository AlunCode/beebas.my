'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import type { milestone_type } from '@/types/database'
import { debtInputSchema, fieldErrors } from '@/lib/validation/debt'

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
    .select('id, user_id, balance, original_balance')
    .in('user_id', userIds)

  if (!allDebts) return { error: 'Could not fetch debts', milestones: [] as milestone_type[] }

  const { data: deleted, error: delError } = await supabase
    .from('debts')
    .delete()
    .eq('id', debtId)
    .eq('user_id', user.id)
    .select('id')
  if (delError) return { error: delError.message, milestones: [] as milestone_type[] }
  // R-18: another user's debt id (RLS filters the row) or already gone →
  // safe error, and no milestone credit for a debt this user does not own.
  if (!deleted || deleted.length === 0) {
    return { error: 'Debt not found', milestones: [] as milestone_type[] }
  }

  revalidatePath('/dashboard')

  const proStatuses = ['pro', 'pro_lifetime', 'planner_monthly', 'planner_annual']
  const subscriptionStatus = data?.subscription_status ?? ''
  if (!proStatuses.includes(subscriptionStatus)) return { success: true, milestones: [] as milestone_type[] }

  const remaining = allDebts.filter(d => d.id !== debtId)
  const totalOriginal = allDebts.reduce((s, d) => s + (d.original_balance ?? d.balance), 0)
  const totalRemaining = remaining.reduce((s, d) => s + d.balance, 0)

  const { data: earned } = await supabase
    .from('milestones')
    .select('type')
    .eq('user_id', user.id)
  const earnedSet = new Set((earned ?? []).map(m => m.type))

  const toAward: milestone_type[] = []

  if (!earnedSet.has('first_debt_paid')) {
    toAward.push('first_debt_paid')
  }
  if (!earnedSet.has('halfway_point') && totalOriginal > 0 && totalRemaining <= totalOriginal * 0.5) {
    toAward.push('halfway_point')
  }
  if (!earnedSet.has('all_debts_paid') && remaining.length === 0) {
    toAward.push('all_debts_paid')
  }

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
