/**
 * R-30 (AP-22): monthly-digest send claims — pure decision logic so the
 * "run twice in one period → send once" and "failed sends retry without
 * duplicating" rules are unit-tested (plan R-30 cases) without touching
 * Resend or the database.
 */
import { isPaidStatus } from '@/lib/billing/entitlement-status'

/** Give up after this many send attempts for one period (plan: "retries up to N"). */
export const MAX_DIGEST_ATTEMPTS = 3

export type DigestLedgerRow = {
  status: 'sent' | 'failed' | 'skipped'
  attempts: number
}

export type DigestDecision =
  | { action: 'send' }
  | { action: 'skip'; reason: 'already_sent' | 'skipped' | 'gave_up' }

/**
 * Decide what to do for one (user, period) given the existing ledger row
 * (null = no row yet → we claim it and send the first attempt).
 */
export function decideDigestClaim(
  existing: DigestLedgerRow | null,
  maxAttempts: number = MAX_DIGEST_ATTEMPTS
): DigestDecision {
  if (!existing) return { action: 'send' } // fresh claim → first attempt
  if (existing.status === 'sent') return { action: 'skip', reason: 'already_sent' }
  if (existing.status === 'skipped') return { action: 'skip', reason: 'skipped' }
  // status === 'failed': retry until the attempt budget is spent.
  if (existing.attempts >= maxAttempts) return { action: 'skip', reason: 'gave_up' }
  return { action: 'send' }
}

/**
 * AP-22 audience: paid statuses (R-06 isPaidStatus replaces the old literal
 * 'pro' filter) AND explicit opt-in (Blueprint §13.1).
 */
export function isDigestCandidate(user: {
  subscription_status: string
  digest_opted_out: boolean
}): boolean {
  return isPaidStatus(user.subscription_status) && !user.digest_opted_out
}