/**
 * R-30: cron route guards — missing/invalid CRON_SECRET → 401, and the
 * period key is computed in Asia/Kuala_Lumpur (Blueprint §5.4), not UTC.
 * The happy path is exercised by the claim/candidate unit tests + staging.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { NextRequest } from 'next/server'
import { GET, digestPeriod } from '@/app/api/cron/monthly-digest/route'

function req(auth: string | null): NextRequest {
  return {
    headers: { get: (key: string) => (key === 'authorization' ? auth : null) },
  } as unknown as NextRequest
}

describe('GET /api/cron/monthly-digest guards (R-30)', () => {
  beforeAll(() => {
    process.env.CRON_SECRET = 'test-secret'
  })
  afterAll(() => {
    delete process.env.CRON_SECRET
  })

  it('missing CRON_SECRET header → 401', async () => {
    expect((await GET(req(null))).status).toBe(401)
  })

  it('wrong bearer token → 401', async () => {
    expect((await GET(req('Bearer wrong'))).status).toBe(401)
  })
})

describe('digestPeriod (R-30: period key in MYT)', () => {
  it('16:30 UTC on the 31st is already next month in MYT', () => {
    // 2026-12-31 16:30Z = 2027-01-01 00:30 in Asia/Kuala_Lumpur
    expect(digestPeriod(new Date('2026-12-31T16:30:00.000Z'))).toBe('2027-01')
    expect(new Date('2026-12-31T16:30:00.000Z').toISOString().slice(0, 7)).toBe('2026-12')
  })

  it('the1st at16:00 MYT (cron time) keeps the same month', () => {
    // cron fires 08:00 UTC =16:00 MYT on the1st
    expect(digestPeriod(new Date('2027-01-01T08:00:00.000Z'))).toBe('2027-01')
  })

  it('formats as YYYY-MM', () => {
    expect(digestPeriod(new Date('2026-12-01T00:00:00.000Z'))).toMatch(/^\d{4}-\d{2}$/)
  })
})