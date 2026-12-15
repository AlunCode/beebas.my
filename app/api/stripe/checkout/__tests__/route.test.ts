/**
 * Checkout session creation — dynamic payment methods (stripe-best-practices):
 * `payment_method_types` must be OMITTED so Stripe enables dynamic payment
 * methods from Dashboard settings; hardcoding ['card'] locks out methods that
 * improve conversion.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { POST } from '@/app/api/stripe/checkout/route'
import { stripe } from '@/lib/stripe'
import { createClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/security/rate-limit'

vi.mock('@/lib/stripe', () => ({
  stripe: {
    checkout: { sessions: { create: vi.fn() } },
    customers: { create: vi.fn() },
  },
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/security/rate-limit', () => ({ rateLimit: vi.fn() }))

const mockedCreate = vi.mocked(stripe.checkout.sessions.create)
const mockedCreateClient = vi.mocked(createClient)
const mockedRateLimit = vi.mocked(rateLimit)

function fakeClient(opts: { authed: boolean; stripeCustomerId?: string }) {
  const chain = {
    select: () => chain,
    eq: () => chain,
    single: async () =>
      opts.stripeCustomerId === undefined
        ? { data: null, error: { code: 'PGRST116', message: 'not found' } }
        : { data: { stripe_customer_id: opts.stripeCustomerId }, error: null },
  }
  return {
    auth: {
      getUser: async () => ({
        data: { user: opts.authed ? { id: 'user-1', email: 'a@example.com' } : null },
      }),
    },
    from: () => chain,
  } as unknown as SupabaseClient<Database>
}

function checkoutRequest(body: Record<string, unknown>) {
  return new NextRequest('http://localhost:3000/api/stripe/checkout', {
    method: 'POST',
    headers: { host: 'localhost:3000', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/stripe/checkout (dynamic payment methods)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.STRIPE_SECRET_KEY = 'sk_test_dummy'
    mockedRateLimit.mockResolvedValue({ ok: true, retryAfter: 0 })
    mockedCreate.mockResolvedValue({ url: 'https://checkout.stripe.com/pay/x' } as never)
  })

  it('omits payment_method_types so Stripe can enable dynamic payment methods', async () => {
    mockedCreateClient.mockResolvedValue(
      fakeClient({ authed: true, stripeCustomerId: 'cus_existing' }) as never
    )

    const res = await POST(checkoutRequest({ priceId: 'price_monthly', mode: 'subscription' }))
    expect(res.status).toBe(200)

    const params = mockedCreate.mock.calls[0]?.[0]
    // Best practice: the key must be absent entirely (not set to a list).
    expect(params).toBeDefined()
    expect(params).not.toHaveProperty('payment_method_types')
    // Guards: the rest of the session contract is unchanged.
    expect(params!.mode).toBe('subscription')
    expect(params!.line_items).toEqual([{ price: 'price_monthly', quantity: 1 }])
    expect(params!.success_url).toContain('/checkout/success')
    expect(params!.subscription_data?.trial_period_days).toBe(14)
  })

  it('unauthenticated → 401', async () => {
    mockedCreateClient.mockResolvedValue(fakeClient({ authed: false }) as never)
    const res = await POST(checkoutRequest({ priceId: 'price_monthly' }))
    expect(res.status).toBe(401)
    expect(mockedCreate).not.toHaveBeenCalled()
  })
})