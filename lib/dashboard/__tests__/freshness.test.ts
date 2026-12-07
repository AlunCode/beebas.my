import { describe, it, expect } from 'vitest'
import { balanceFreshness, daysSince, formatMytDate, STALE_DAYS } from '../freshness'

const NOW = new Date('2026-12-04T12:00:00.000Z')

describe('formatMytDate (R-29, Blueprint §5.4)', () => {
  it('converts a UTC timestamp near midnight to the correct MYT date', () => {
    // 2026-12-01 17:00Z = 2026-12-02 01:00 in Asia/Kuala_Lumpur → 2 Dec
    expect(formatMytDate('2026-12-01T17:00:00.000Z')).toContain('2 Dec 2026')
  })

  it('keeps the same calendar date when the UTC hour is mid-day MYT', () => {
    expect(formatMytDate('2026-06-15T04:00:00.000Z')).toContain('15 Jun 2026')
  })
})

describe('balanceFreshness (R-29)', () => {
  it('no debts → no indicator (null)', () => {
    expect(balanceFreshness(null, NOW)).toBeNull()
    expect(balanceFreshness(undefined, NOW)).toBeNull()
  })

  it('shows the plain indicator while the data is fresh', () => {
    const result = balanceFreshness('2026-12-01T12:00:00.000Z', NOW)
    expect(result).not.toBeNull()
    expect(result!.stale).toBe(false)
    expect(result!.text).toContain('Balances last updated')
    expect(result!.text).not.toContain('days ago')
  })

  it('nudges at 36 days old', () => {
    const then = new Date(NOW.getTime() - 36 * 86_400_000).toISOString()
    const result = balanceFreshness(then, NOW)
    expect(result!.stale).toBe(true)
    expect(result!.text).toContain('36 days ago')
    expect(result!.text).toContain('Update your balances')
  })

  it('does NOT nudge at 30 or exactly 35 days old', () => {
    for (const days of [30, STALE_DAYS]) {
      const then = new Date(NOW.getTime() - days * 86_400_000).toISOString()
      const result = balanceFreshness(then, NOW)
      expect(result!.stale, `age ${days} days`).toBe(false)
      expect(result!.text).not.toContain('days ago')
    }
  })
})

describe('daysSince (R-29)', () => {
  it('floors to whole days', () => {
    expect(daysSince('2026-12-02T12:00:00.000Z', NOW)).toBe(2)
    expect(daysSince('2026-12-03T12:30:00.000Z', NOW)).toBe(0)
  })

  it('a future timestamp yields no negative staleness', () => {
    expect(daysSince('2026-12-05T12:00:00.000Z', NOW)).toBe(-1)
    expect(balanceFreshness('2026-12-05T12:00:00.000Z', NOW)!.stale).toBe(false)
  })
})