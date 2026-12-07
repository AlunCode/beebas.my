import { describe, it, expect } from 'vitest'
import { computeMilestoneAwards, type MilestoneDebtLike } from '../milestones'

function debt(id: string, opts: Partial<MilestoneDebtLike> = {}): MilestoneDebtLike {
  return { id, balance: 100, original_balance: 100, archived_at: null, ...opts }
}

describe('computeMilestoneAwards (R-28)', () => {
  it('awards first_debt_paid on the first paid debt', () => {
    const awards = computeMilestoneAwards([debt('d1'), debt('d2')], 'd1', [])
    expect(awards).toContain('first_debt_paid')
  })

  it('does not duplicate already-earned awards', () => {
    const rows = [debt('d1'), debt('d2')]
    expect(computeMilestoneAwards(rows, 'd1', ['first_debt_paid', 'halfway_point'])).toEqual([])
  })

  it('counts archived history toward the original total (it never shrinks)', () => {
    // paid-off (archived) debt of 100 + active debt of 60: paying the active
    // one leaves remaining 0 ≤ (100+60)/2 → halfway AND all_debts_paid.
    const rows = [
      debt('old', { archived_at: '2026-01-01T00:00:00.000Z' }),
      debt('active', { balance: 60, original_balance: 60 }),
    ]
    const awards = computeMilestoneAwards(rows, 'active', ['first_debt_paid'])
    expect(awards).toContain('halfway_point')
    expect(awards).toContain('all_debts_paid')
  })

  it('excludes other archived rows from the remaining balance', () => {
    // two archived (balances kept at archive time) + two active: paying one
    // active debt must not count archived balances as still remaining.
    const rows = [
      debt('a1', { archived_at: '2026-01-01T00:00:00.000Z', balance: 500 }),
      debt('a2', { archived_at: '2026-01-01T00:00:00.000Z', balance: 500 }),
      debt('act1', { balance: 400, original_balance: 400 }),
      debt('act2', { balance: 100, original_balance: 100 }),
    ]
    const awards = computeMilestoneAwards(rows, 'act1', [])
    // remaining = act2 only (100) vs original 1500 → halfway yes; not all paid
    expect(awards).toContain('halfway_point')
    expect(awards).not.toContain('all_debts_paid')
  })

  it('awards all_debts_paid when the paid debt was the last active one', () => {
    const rows = [
      debt('d1', { archived_at: '2026-01-01T00:00:00.000Z' }), // already paid
      debt('d2'),
    ]
    expect(computeMilestoneAwards(rows, 'd2', ['first_debt_paid'])).toContain('all_debts_paid')
  })

  it('never awards halfway on zero-value history (legacy guard kept)', () => {
    const rows = [debt('d1', { balance: 0, original_balance: 0 })]
    expect(computeMilestoneAwards(rows, 'd1', ['first_debt_paid'])).not.toContain('halfway_point')
  })
})