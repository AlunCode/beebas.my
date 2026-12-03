import { describe, it, expect } from 'vitest'
import { sessionBelongsToUser } from '../checkout-success'

/**
 * R-07 / plan test cases 3–4 (ownership). Page-level no-write behaviour is
 * enforced by scripts/check-entitlement-writes.mjs in CI (plan case 9).
 */

const USER = 'user-uuid-1'
const CUSTOMER = 'cus_abc123'

describe('sessionBelongsToUser', () => {
  it('accepts matching metadata + matching customer', () => {
    expect(
      sessionBelongsToUser(
        { metadata: { supabase_user_id: USER }, customer: CUSTOMER, payment_status: 'paid' },
        USER,
        CUSTOMER
      )
    ).toBe(true)
  })

  it('#3 rejects session whose metadata points at another user', () => {
    expect(
      sessionBelongsToUser(
        { metadata: { supabase_user_id: 'someone-else' }, customer: CUSTOMER },
        USER,
        CUSTOMER
      )
    ).toBe(false)
  })

  it('#3 rejects session with missing metadata', () => {
    expect(sessionBelongsToUser({ customer: CUSTOMER }, USER, CUSTOMER)).toBe(false)
    expect(sessionBelongsToUser({ metadata: {} }, USER, CUSTOMER)).toBe(false)
  })

  it('#4 rejects when session.customer ≠ user.stripe_customer_id', () => {
    expect(
      sessionBelongsToUser(
        { metadata: { supabase_user_id: USER }, customer: 'cus_OTHER' },
        USER,
        CUSTOMER
      )
    ).toBe(false)
  })

  it('#4 rejects when user has a customer id but session has none', () => {
    expect(
      sessionBelongsToUser({ metadata: { supabase_user_id: USER }, customer: null }, USER, CUSTOMER)
    ).toBe(false)
  })

  it('metadata-only check when the user has no stripe_customer_id yet', () => {
    expect(
      sessionBelongsToUser({ metadata: { supabase_user_id: USER }, customer: 'cus_any' }, USER, null)
    ).toBe(true)
    expect(sessionBelongsToUser({ metadata: { supabase_user_id: USER } }, USER, undefined)).toBe(
      true
    )
  })

  it('handles object-form customer', () => {
    expect(
      sessionBelongsToUser(
        { metadata: { supabase_user_id: USER }, customer: { id: CUSTOMER } },
        USER,
        CUSTOMER
      )
    ).toBe(true)
    expect(
      sessionBelongsToUser(
        { metadata: { supabase_user_id: USER }, customer: { id: 'cus_X' } },
        USER,
        CUSTOMER
      )
    ).toBe(false)
  })
})
