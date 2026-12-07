/**
 * D-15 / R-31: streak milestones — 3/6/12 CONSECUTIVE calendar months with
 * at least one recorded payment (owner decision 2026-12-05).
 *
 * - Months are calendar months of payment_date (stored as MYT dates —
 *   recordPayment writes them per Blueprint §5.4).
 * - Only the user's OWN payments count (user_id = self).
 * - The current MYT month has GRACE while in progress: if it has no
 *   payment yet, the run may end at the previous month instead of failing.
 * Pure + unit-tested (lib/debts/__tests__/streaks.test.ts).
 */
import type { milestone_type } from '@/types/database'

export const STREAK_THRESHOLDS = [
  { months: 3, type: 'streak_3_months' },
  { months: 6, type: 'streak_6_months' },
  { months: 12, type: 'streak_12_months' },
] as const

/** payment_date ('YYYY-MM-DD') → 'YYYY-MM' month key. */
export function monthKey(paymentDate: string): string {
  return paymentDate.slice(0, 7)
}

/** 'YYYY-MM' → the previous calendar month ('YYYY-MM'). */
export function previousMonth(key: string): string {
  const [y, m] = key.split('-').map(Number)
  const py = m === 1 ? y - 1 : y
  const pm = m === 1 ? 12 : m - 1
  return `${py}-${String(pm).padStart(2, '0')}`
}

/** Current calendar month key in Asia/Kuala_Lumpur (Blueprint §5.4). */
export function currentMonthKey(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
    year: 'numeric',
    month: '2-digit',
  }).format(now)
}

/** Length of the consecutive-paid-month run ending now (grace: current month). */
export function computeStreak(paymentDates: string[], now: Date): number {
  if (paymentDates.length === 0) return 0

  const paid = new Set(paymentDates.map(monthKey))
  const nowKey = currentMonthKey(now)

  // Grace: an unpaid in-progress month does not break the streak — start
  // from it only when paid, otherwise fall back to the previous month.
  const cursor = paid.has(nowKey) ? nowKey : previousMonth(nowKey)
  if (!paid.has(cursor)) return 0

  let streak = 0
  let walk = cursor
  while (paid.has(walk)) {
    streak++
    walk = previousMonth(walk)
  }
  return streak
}

/** Which streak milestones this run reaches that the user has not earned yet. */
export function streakAwardsFor(streak: number, earned: string[]): milestone_type[] {
  return STREAK_THRESHOLDS.filter(
    (t) => streak >= t.months && !earned.includes(t.type)
  ).map((t) => t.type)
}