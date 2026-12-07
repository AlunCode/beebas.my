/**
 * R-29: "Balances last updated" indicator (Blueprint §5.3, §5.4).
 *
 * Pure and unit-tested: MYT date rendering and the stale-data nudge
 * (nudge only when the data is MORE than 35 days old — plan test: at
 * 36 days, not at 30).
 */

/** UTC timestamp → e.g. "2 Dec 2026" in Asia/Kuala_Lumpur (Blueprint §5.4). */
export function formatMytDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso))
}

export const STALE_DAYS = 35

/** Whole days between the last update and now. */
export function daysSince(iso: string, now: Date): number {
  return Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000)
}

/**
 * The dashboard indicator. Returns null when there is nothing to show
 * (no debts / no timestamp — plan test: no debts → no indicator).
 */
export function balanceFreshness(
  lastUpdatedIso: string | null | undefined,
  now: Date
): { text: string; stale: boolean } | null {
  if (!lastUpdatedIso) return null
  const days = daysSince(lastUpdatedIso, now)
  const dateLabel = formatMytDate(lastUpdatedIso)
  const stale = days > STALE_DAYS
  return {
    text: stale
      ? `Balances last updated ${dateLabel} — that was ${days} days ago. Update your balances to keep the plan accurate.`
      : `Balances last updated ${dateLabel}`,
    stale,
  }
}