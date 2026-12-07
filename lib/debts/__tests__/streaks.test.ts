import { describe, it, expect } from 'vitest'
import { computeStreak, currentMonthKey, monthKey, previousMonth, streakAwardsFor } from '../streaks'

const NOW = new Date('2026-12-05T12:00:00.000Z') // Dec 2026 MYT

describe('month helpers (D-15)', () => {
  it('monthKey takes the date part', () => {
    expect(monthKey('2026-11-30')).toBe('2026-11')
  })

  it('previousMonth crosses year boundaries', () => {
    expect(previousMonth('2026-12')).toBe('2026-11')
    expect(previousMonth('2026-01')).toBe('2025-12')
  })

  it('currentMonthKey uses Asia/Kuala_Lumpur', () => {
    // 2026-12-31 16:30Z = 2027-01-01 00:30 MYT (month boundary)
    expect(currentMonthKey(new Date('2026-12-31T16:30:00.000Z'))).toBe('2027-01')
    expect(currentMonthKey(NOW)).toBe('2026-12')
  })
})

describe('computeStreak (D-15: consecutive months of payments)', () => {
  it('no payments → 0', () => {
    expect(computeStreak([], NOW)).toBe(0)
  })

  it('three consecutive months ending this month → 3', () => {
    expect(computeStreak(['2026-10-11', '2026-11-03', '2026-12-01'], NOW)).toBe(3)
  })

  it('multiple payments in the same month still count once', () => {
    expect(computeStreak(['2026-12-01', '2026-12-20', '2026-12-28'], NOW)).toBe(1)
  })

  it('grace: unpaid current month keeps the run alive at the previous month', () => {
    // Nov paid, Dec not yet → streak ends at Nov but still counts 1 (alive)
    expect(computeStreak(['2026-10-15', '2026-11-15'], NOW)).toBe(2)
  })

  it('a gap in the middle breaks the run', () => {
    // Oct paid, Nov MISSING, Dec paid → only Dec counts
    expect(computeStreak(['2026-10-15', '2026-12-02'], NOW)).toBe(1)
  })

  it('stale history before the grace window does not count', () => {
    // last payment Sep, now Dec (Oct/Nov unpaid) →0
    expect(computeStreak(['2026-09-15'], NOW)).toBe(0)
  })

  it('runs across a year boundary', () => {
    const now = new Date('2026-01-10T12:00:00.000Z')
    expect(computeStreak(['2025-11-05', '2025-12-05', '2026-01-05'], now)).toBe(3)
  })
})

describe('streakAwardsFor (D-15 thresholds)', () => {
  it('reaches 3/6/12 as the streak grows, without duplicates', () => {
    expect(streakAwardsFor(2, [])).toEqual([])
    expect(streakAwardsFor(3, [])).toEqual(['streak_3_months'])
    expect(streakAwardsFor(6, [])).toEqual(['streak_3_months', 'streak_6_months'])
    expect(streakAwardsFor(12, [])).toEqual([
      'streak_3_months',
      'streak_6_months',
      'streak_12_months',
    ])
  })

  it('never re-awards an already-earned streak badge', () => {
    expect(streakAwardsFor(6, ['streak_3_months'])).toEqual(['streak_6_months'])
    expect(streakAwardsFor(12, ['streak_3_months', 'streak_6_months', 'streak_12_months'])).toEqual(
      []
    )
  })
})