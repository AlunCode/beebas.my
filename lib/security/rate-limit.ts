/**
 * R-17 (AP-13): DB-backed rate limiting — one small utility, all thresholds
 * in RATE_LIMITS (AP-13: DB counter, no new vendor; plan R-17 table).
 *
 * Keys are SHA-256 hashed here: the `rate_limits` table never sees a raw IP
 * or email (Blueprint §11.3). The DB function `rate_limit_hit` is a single
 * atomic upsert, so concurrent hits serialise and counts stay exact.
 *
 * Failure behaviour (plan R-17, AP-13):
 *   - failClosed: true  → limiter/DB failure DENIES the action (auth,
 *     invites, checkout, export — security-sensitive keys).
 *   - failClosed: false → limiter failure ALLOWS with an error log (contact
 *     form — low risk; availability over strictness).
 * forgotPassword / export rules exist here for R-26/R-25 call sites that do
 * not exist yet.
 */
import { createHash } from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'

export type RateLimitRule = {
  /** Max hits per window. */
  limit: number
  /** Window length in seconds. */
  windowSec: number
  /** true → deny when the limiter itself fails; false → allow + log. */
  failClosed: boolean
}

/** All limits live in this one file (AP-13 thresholds, plan R-17 table). */
export const RATE_LIMITS = {
  login: { limit: 10, windowSec: 900, failClosed: true },
  signup: { limit: 5, windowSec: 3600, failClosed: true },
  forgotPassword: { limit: 5, windowSec: 3600, failClosed: true },
  contact: { limit: 5, windowSec: 3600, failClosed: false },
  createInvite: { limit: 10, windowSec: 86400, failClosed: true },
  lookupInvite: { limit: 20, windowSec: 600, failClosed: true },
  redeemInvite: { limit: 10, windowSec: 3600, failClosed: true },
  createCheckout: { limit: 20, windowSec: 3600, failClosed: true },
  export: { limit: 3, windowSec: 86400, failClosed: true },
} as const satisfies Record<string, RateLimitRule>

export type RateLimitAction = keyof typeof RATE_LIMITS

export type RateLimitResult = { ok: boolean; retryAfter: number }

/** Minimal structural client so tests can inject a fake (no supabase types). */
export type RateLimitClient = {
  rpc(
    fn: string,
    args: Record<string, unknown>
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>
}

/** SHA-256 hex of the normalised parts — raw IP/email never leaves this fn. */
export function hashRateKey(parts: Array<string | null | undefined>): string {
  const normalised = parts
    .map((p) => (p ?? '').trim().toLowerCase())
    .join('|')
  return createHash('sha256').update(normalised).digest('hex')
}

/** First X-Forwarded-For entry (behind Vercel/proxy) or x-real-ip. */
export function getClientIp(headersList: Headers): string {
  const fwd = headersList.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0].trim()
  return headersList.get('x-real-ip') ?? 'unknown'
}

/**
 * Count one hit for `action` against the hashed key parts.
 * Returns { ok: false, retryAfter: seconds } once the limit is exceeded.
 */
export async function rateLimit(
  action: RateLimitAction,
  parts: Array<string | null | undefined>,
  opts?: { client?: RateLimitClient }
): Promise<RateLimitResult> {
  const rule = RATE_LIMITS[action]
  const key = `${action}:${hashRateKey(parts)}`

  try {
    const supabase = opts?.client ?? createAdminClient()
    const { data, error } = await supabase.rpc('rate_limit_hit', {
      p_key: key,
      p_limit: rule.limit,
      p_window_sec: rule.windowSec,
    })
    if (error) throw new Error(error.message)

    const row = Array.isArray(data) ? data[0] : data
    const typed = row as { allowed?: boolean; retry_after_sec?: number } | null
    return { ok: typed?.allowed === true, retryAfter: typed?.retry_after_sec ?? 0 }
  } catch (err) {
    console.error(`[rate-limit] ${action} limiter failed:`, err)
    // Fail-closed for security-sensitive keys, fail-open for low-risk ones.
    if (rule.failClosed) return { ok: false, retryAfter: rule.windowSec }
    return { ok: true, retryAfter: 0 }
  }
}

/** Generic, non-revealing message for server actions (plan R-17). */
export function rateLimitMessage(retryAfterSec: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSec / 60))
  return `Too many attempts. Please try again in about ${minutes} minute${minutes === 1 ? '' : 's'}.`
}