/**
 * R-17 (AP-13) rate-limit utility tests.
 * DB-side window/atomicity semantics are pgTAP-tested in
 * supabase/tests/rate_limits.test.sql; these cover the client contract:
 * pass-through results, hashed keys, independence, failure modes, thresholds.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  RATE_LIMITS,
  rateLimit,
  hashRateKey,
  getClientIp,
  rateLimitMessage,
  type RateLimitClient,
} from '../rate-limit'

function fakeClient(handler: (args: Record<string, unknown>) => { allowed: boolean; retry_after_sec: number }) {
  const calls: Record<string, unknown>[] = []
  const client: RateLimitClient = {
    rpc: async (_fn, args) => {
      calls.push(args)
      return { data: [handler(args)], error: null }
    },
  }
  return { client, calls }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('rateLimit results', () => {
  it('under limit → ok with retryAfter 0', async () => {
    const { client } = fakeClient(() => ({ allowed: true, retry_after_sec: 0 }))
    const res = await rateLimit('login', ['1.2.3.4', 'a@b.c'], { client })
    expect(res).toEqual({ ok: true, retryAfter: 0 })
  })

  it('at limit → blocked with retryAfter passed through', async () => {
    const { client } = fakeClient(() => ({ allowed: false, retry_after_sec: 42 }))
    const res = await rateLimit('login', ['1.2.3.4', 'a@b.c'], { client })
    expect(res).toEqual({ ok: false, retryAfter: 42 })
  })

  it('window expiry → allowed again (RPC rolls the window; client passes it through)', async () => {
    let blocked = true
    const { client } = fakeClient(() => {
      if (blocked) {
        blocked = false
        return { allowed: false, retry_after_sec: 10 }
      }
      return { allowed: true, retry_after_sec: 0 }
    })
    expect((await rateLimit('login', ['k'], { client })).ok).toBe(false)
    expect((await rateLimit('login', ['k'], { client })).ok).toBe(true)
  })

  it('separate keys are independent (different p_key)', async () => {
    const { client, calls } = fakeClient(() => ({ allowed: true, retry_after_sec: 0 }))
    await rateLimit('login', ['ip-a', 'one@example.com'], { client })
    await rateLimit('login', ['ip-b', 'two@example.com'], { client })
    expect(calls).toHaveLength(2)
    expect(calls[0].p_key).not.toBe(calls[1].p_key)
  })

  it('one atomic RPC per hit — concurrency safety lives in the single SQL upsert', async () => {
    const { client, calls } = fakeClient(() => ({ allowed: true, retry_after_sec: 0 }))
    await Promise.all(Array.from({ length: 5 }, () => rateLimit('signup', ['ip-x'], { client })))
    expect(calls).toHaveLength(5)
    expect(new Set(calls.map((c) => c.p_key)).size).toBe(1)
  })

  it('keys never contain raw email/IP — stored as action:sha256hex', async () => {
    const { client, calls } = fakeClient(() => ({ allowed: true, retry_after_sec: 0 }))
    await rateLimit('login', ['203.0.113.9', 'Victim@Example.COM'], { client })
    const key = String(calls[0].p_key)
    expect(key).toMatch(/^login:[0-9a-f]{64}$/)
    expect(key).not.toContain('victim')
    expect(key).not.toContain('203.0.113.9')
    // Normalisation: same parts (case/whitespace) → same hash
    expect(hashRateKey([' Victim@Example.COM '])).toBe(hashRateKey(['victim@example.com']))
  })
})

describe('failure modes (plan R-17)', () => {
  it('fail-closed: login denies when the limiter errors', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const client: RateLimitClient = {
      rpc: async () => ({ data: null, error: { message: 'db down' } }),
    }
    const res = await rateLimit('login', ['ip'], { client })
    expect(res).toEqual({ ok: false, retryAfter: RATE_LIMITS.login.windowSec })
  })

  it('fail-open: contact allows (logged) when the limiter throws', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const client: RateLimitClient = {
      rpc: async () => {
        throw new Error('boom')
      },
    }
    const res = await rateLimit('contact', ['ip'], { client })
    expect(res).toEqual({ ok: true, retryAfter: 0 })
    expect(spy).toHaveBeenCalled()
  })
})

describe('config matches AP-13 thresholds (plan R-17 table)', () => {
  it('holds every rule', () => {
    expect(RATE_LIMITS.login).toEqual({ limit: 10, windowSec: 900, failClosed: true })
    expect(RATE_LIMITS.signup).toEqual({ limit: 5, windowSec: 3600, failClosed: true })
    expect(RATE_LIMITS.forgotPassword).toEqual({ limit: 5, windowSec: 3600, failClosed: true })
    expect(RATE_LIMITS.contact).toEqual({ limit: 5, windowSec: 3600, failClosed: false })
    expect(RATE_LIMITS.createInvite).toEqual({ limit: 10, windowSec: 86400, failClosed: true })
    expect(RATE_LIMITS.lookupInvite).toEqual({ limit: 20, windowSec: 600, failClosed: true })
    expect(RATE_LIMITS.redeemInvite).toEqual({ limit: 10, windowSec: 3600, failClosed: true })
    expect(RATE_LIMITS.createCheckout).toEqual({ limit: 20, windowSec: 3600, failClosed: true })
    expect(RATE_LIMITS.export).toEqual({ limit: 3, windowSec: 86400, failClosed: true })
  })
})

describe('helpers', () => {
  it('getClientIp prefers the first X-Forwarded-For entry', () => {
    const h = new Headers({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' })
    expect(getClientIp(h)).toBe('1.2.3.4')
    expect(getClientIp(new Headers({ 'x-real-ip': '5.6.7.8' }))).toBe('5.6.7.8')
    expect(getClientIp(new Headers())).toBe('unknown')
  })

  it('rateLimitMessage is generic and non-revealing', () => {
    expect(rateLimitMessage(30)).toContain('Too many attempts')
    expect(rateLimitMessage(30)).toContain('1 minute')
    expect(rateLimitMessage(0)).toContain('1 minute') // never "0 minutes"
  })
})