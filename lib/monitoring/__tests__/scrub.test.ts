/**
 * R-35 (AP-24) scrub tests — plan fixtures: token in URL, balance in body,
 * cookie header → all redacted; financial values never leave.
 */
import { describe, it, expect } from 'vitest'
import { redactValues, REDACTED, scrubBreadcrumb, scrubEvent, scrubHeaders, scrubUrl } from '../scrub'

describe('scrubUrl (R-35)', () => {
  it('hides the invite code and query entirely', () => {
    const out = scrubUrl('https://beebas.my/invite/abc123xyz?ref=tw')
    expect(out).toBe('/invite/*?[redacted]')
    expect(out).not.toContain('abc123xyz')
  })

  it('hides confirm/reset tokens and unsubscribe uids', () => {
    expect(scrubUrl('https://beebas.my/auth/confirm?token=sekrit123')).toBe(
      '/auth/confirm?[redacted]'
    )
    expect(scrubUrl('/reset-password?token=abc')).toBe('/reset-password?[redacted]')
    const out = scrubUrl('/unsubscribe?uid=123e4567-e89b-12d3-a456-426614174000')
    expect(out).toBe('/unsubscribe?[redacted]')
    expect(out).not.toContain('123e4567')
  })

  it('keeps benign paths and query values', () => {
    expect(scrubUrl('https://beebas.my/dashboard?upgraded=true')).toBe(
      'https://beebas.my/dashboard?upgraded=true'
    )
    expect(scrubUrl('https://beebas.my/pricing')).toBe('https://beebas.my/pricing')
  })

  it('redacts credential-ish query values anywhere else', () => {
    expect(scrubUrl('/api/cron/monthly-digest?x=1&token=abc')).toBe(
      '/api/cron/monthly-digest?x=1&token=[redacted]'
    )
  })
})

describe('scrubHeaders (R-35)', () => {
  it('redacts authorization, cookie and stripe-signature; keeps the rest', () => {
    const out = scrubHeaders({
      authorization: 'Bearer sk-123',
      cookie: 'session=abc',
      'stripe-signature': 't=1,v1=xyz',
      'content-type': 'application/json',
    })!
    expect(out.authorization).toBe(REDACTED)
    expect(out.cookie).toBe(REDACTED)
    expect(out['stripe-signature']).toBe(REDACTED)
    expect(out['content-type']).toBe('application/json')
  })
})

describe('redactValues (R-35: never attach debt data)', () => {
  it('redacts every leaf value but keeps field names and shape', () => {
    const out = redactValues({
      name: 'AmBank credit card',
      balance: 5000,
      interest_rate: 18,
      nested: { payment_date: '2026-12-01', notes: ['salary bonus'] },
      empty: null,
    })
    expect(out).toEqual({
      name: REDACTED,
      balance: REDACTED,
      interest_rate: REDACTED,
      nested: { payment_date: REDACTED, notes: [REDACTED] },
      empty: null,
    })
  })
})

describe('scrubEvent / scrubBreadcrumb (R-35 full fixtures)', () => {
  it('plan fixture: token in URL + balance in body + cookie header → all redacted', () => {
    const event = scrubEvent({
      request: {
        url: 'https://beebas.my/invite/secret-code?token=tok123',
        headers: { authorization: 'Bearer abc', cookie: 'sid=1', accept: 'text/html' },
        data: { balance: 5000, name: 'PTPTN' },
        cookies: 'sid=1',
        query_string: 'token=tok123&ok=1',
      },
      breadcrumbs: [
        { data: { url: 'https://beebas.my/unsubscribe?uid=42', body: { amount: 99 } } },
      ],
      user: { id: 'user-uuid', email: 'a@example.com' },
      extra: { debt_name: 'Car loan' },
    })

    expect(event.request!.url).toBe('/invite/*?[redacted]')
    expect(JSON.stringify(event.request)).not.toContain('tok123')
    expect(event.request!.headers!.authorization).toBe(REDACTED)
    expect(event.request!.headers!.cookie).toBe(REDACTED)
    expect(event.request!.headers!.accept).toBe('text/html')
    expect(event.request!.data).toEqual({ name: REDACTED, balance: REDACTED })
    expect(event.request!.cookies).toBe(REDACTED)
    expect(String(event.request!.query_string)).not.toContain('tok123')
    expect(event.user).toBeUndefined()
    expect(JSON.stringify(event.breadcrumbs)).not.toContain('42')
    expect(JSON.stringify(event.breadcrumbs)).not.toContain('99')
    expect(event.extra).toEqual({ debt_name: REDACTED })
  })

  it('scrubBreadcrumb handles fetch breadcrumbs', () => {
    const out = scrubBreadcrumb({
      category: 'fetch',
      data: {
        url: '/auth/confirm?token=abc',
        headers: { cookie: 'a=b' },
        data: { amount: 100 },
      },
    })
    expect(out.data!.url).toBe('/auth/confirm?[redacted]')
    expect((out.data!.headers as Record<string, unknown>).cookie).toBe(REDACTED)
    expect(out.data!.data).toEqual({ amount: REDACTED })
  })
})