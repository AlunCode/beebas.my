/**
 * R-28: milestone awards computed from ALL of the user's debts (archived +
 * active) — marking a paid debt now ARCHIVES it instead of deleting the
 * row (AP-27), so history must keep counting toward the totals.
 *
 * Pure and unit-tested (lib/debts/__tests__/milestones.test.ts):
 * - totalOriginal: every debt ever (archived + active) — the "how much did
 *   you owe" denominator must not shrink as debts get paid off.
 * - remaining: ACTIVE rows excluding the one just archived (the snapshot
 *   passed in is taken BEFORE the archive, hence the id exclusion).
 */
export type MilestoneDebtLike = {
  id: string
  balance: number
  original_balance: number | null
  archived_at: string | null
}

export function computeMilestoneAwards(
  rows: MilestoneDebtLike[],
  paidDebtId: string,
  earned: string[]
): string[] {
  const totalOriginal = rows.reduce((sum, d) => sum + (d.original_balance ?? d.balance), 0)
  const remaining = rows.filter((d) => d.id !== paidDebtId && d.archived_at == null)
  const totalRemaining = remaining.reduce((sum, d) => sum + d.balance, 0)

  const awards: string[] = []
  if (!earned.includes('first_debt_paid')) awards.push('first_debt_paid')
  if (totalOriginal > 0 && totalRemaining <= totalOriginal * 0.5 && !earned.includes('halfway_point')) {
    awards.push('halfway_point')
  }
  if (remaining.length === 0 && !earned.includes('all_debts_paid')) {
    awards.push('all_debts_paid')
  }
  return awards
}