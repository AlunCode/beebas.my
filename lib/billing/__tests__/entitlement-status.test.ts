import { describe, it, expect } from 'vitest'
import {
  PAID_STATUSES,
  isPaidStatus,
  statusFromSubscription,
  statusFromCheckoutSession,
  resolveStatusChange,
  clearsCoupleFlag,
} from '../entitlement-status'

/**
 * R-06 table-driven tests — remediation plan §7 R-06 test cases 1–9
 * plus PAID_STATUSES coverage (V-01).
 */

describe('PAID_STATUSES / isPaidStatus (V-01)', () => {
  it('contains exactly the four paid statuses', () => {
    expect([...PAID_STATUSES].sort()).toEqual([
      'planner_annual',
      'planner_monthly',
      'pro',
      'pro_lifetime',
    ])
  })

  it('classifies every status value', () => {
    expect(isPaidStatus('pro')).toBe(true)
    expect(isPaidStatus('pro_lifetime')).toBe(true)
    expect(isPaidStatus('planner_monthly')).toBe(true)
    expect(isPaidStatus('planner_annual')).toBe(true)
    expect(isPaidStatus('free')).toBe(false)
    expect(isPaidStatus('cancelled')).toBe(false)
    expect(isPaidStatus('bogus')).toBe(false)
  })
})

describe('statusFromSubscription (characterisation)', () => {
  it('#1a active → pro (no plan_type)', () => {
    expect(statusFromSubscription({ status: 'active' })).toBe('pro')
  })

  it('#1b trialing → pro', () => {
    expect(statusFromSubscription({ status: 'trialing' })).toBe('pro')
  })

  it('#1c active/trialing + planner plan_type → planner status', () => {
    expect(
      statusFromSubscription({ status: 'active', metadata: { plan_type: 'planner_monthly' } })
    ).toBe('planner_monthly')
    expect(
      statusFromSubscription({ status: 'trialing', metadata: { plan_type: 'planner_annual' } })
    ).toBe('planner_annual')
  })

  it('#1d canceled → cancelled', () => {
    expect(statusFromSubscription({ status: 'canceled' })).toBe('cancelled')
  })

  it('#1e past_due → free (current webhook behaviour, characterised)', () => {
    expect(statusFromSubscription({ status: 'past_due' })).toBe('free')
  })

  it('#1f incomplete → null (no write)', () => {
    expect(statusFromSubscription({ status: 'incomplete' })).toBeNull()
  })

  it('other non-active statuses → free (current webhook else-branch)', () => {
    expect(statusFromSubscription({ status: 'unpaid' })).toBe('free')
    expect(statusFromSubscription({ status: 'paused' })).toBe('free')
    expect(statusFromSubscription({ status: 'incomplete_expired' })).toBe('free')
    expect(statusFromSubscription({ status: 'something_new' })).toBe('free')
  })
})

describe('statusFromCheckoutSession', () => {
  it('#2 mode=payment + paid → pro_lifetime', () => {
    expect(statusFromCheckoutSession({ mode: 'payment', payment_status: 'paid' })).toBe(
      'pro_lifetime'
    )
  })

  it('#3 mode=payment + unpaid → null', () => {
    expect(statusFromCheckoutSession({ mode: 'payment', payment_status: 'unpaid' })).toBeNull()
    expect(statusFromCheckoutSession({ mode: 'payment', payment_status: null })).toBeNull()
    expect(statusFromCheckoutSession({ mode: 'payment' })).toBeNull()
  })

  it('#4 mode=subscription → null (subscription.* events own that path)', () => {
    expect(statusFromCheckoutSession({ mode: 'subscription', payment_status: 'paid' })).toBeNull()
    expect(statusFromCheckoutSession({ mode: 'setup' })).toBeNull()
  })
})

describe('resolveStatusChange', () => {
  it('#5 pro_lifetime → free is blocked', () => {
    expect(resolveStatusChange('pro_lifetime', 'free')).toBeNull()
  })

  it('#6 pro_lifetime → cancelled is blocked', () => {
    expect(resolveStatusChange('pro_lifetime', 'cancelled')).toBeNull()
  })

  it('#7 free → pro allowed (upgrade)', () => {
    expect(resolveStatusChange('free', 'pro')).toBe('pro')
  })

  it('#8 pro → pro_lifetime allowed (upgrade)', () => {
    expect(resolveStatusChange('pro', 'pro_lifetime')).toBe('pro_lifetime')
  })

  it('#9 planner status never downgraded by a non-planner event', () => {
    // A pro-sub event (no planner plan_type) cannot touch a planner account
    expect(resolveStatusChange('planner_monthly', 'free', { planType: undefined })).toBeNull()
    expect(resolveStatusChange('planner_annual', 'cancelled', { planType: undefined })).toBeNull()
    expect(resolveStatusChange('planner_monthly', 'pro', { planType: undefined })).toBeNull()
    // Even a planner-plan event proposing a non-planner status needs planType match
    expect(resolveStatusChange('planner_monthly', 'free', { planType: 'pro' })).toBeNull()
  })

  it('planner event CAN change planner status (own subscription ended)', () => {
    expect(
      resolveStatusChange('planner_monthly', 'cancelled', { planType: 'planner_monthly' })
    ).toBe('cancelled')
    expect(
      resolveStatusChange('planner_monthly', 'planner_annual', { planType: 'planner_annual' })
    ).toBe('planner_annual')
  })

  it('pro_lifetime downgrade only via authoritative refund/dispute path (R-12)', () => {
    expect(
      resolveStatusChange('pro_lifetime', 'free', { authoritativeDowngrade: true })
    ).toBe('free')
    expect(
      resolveStatusChange('pro_lifetime', 'cancelled', { authoritativeDowngrade: true })
    ).toBe('cancelled')
  })

  it('null proposed → null (no write)', () => {
    expect(resolveStatusChange('pro', null)).toBeNull()
    expect(resolveStatusChange('free', null)).toBeNull()
  })

  it('same as current → null (idempotent)', () => {
    expect(resolveStatusChange('pro', 'pro')).toBeNull()
    expect(resolveStatusChange('free', 'free')).toBeNull()
    expect(resolveStatusChange('planner_monthly', 'planner_monthly')).toBeNull()
  })

  it('cancelled → pro allowed (resubscribe)', () => {
    expect(resolveStatusChange('cancelled', 'pro')).toBe('pro')
  })

  it('free → cancelled allowed (subscription deleted without ever active)', () => {
    expect(resolveStatusChange('free', 'cancelled')).toBe('cancelled')
  })
})

describe('clearsCoupleFlag (R-10 / AP-07 (2))', () => {
  it('paid proposals clear the couple-grant flag', () => {
    expect(clearsCoupleFlag('pro')).toBe(true)
    expect(clearsCoupleFlag('pro_lifetime')).toBe(true)
    expect(clearsCoupleFlag('planner_monthly')).toBe(true)
    expect(clearsCoupleFlag('planner_annual')).toBe(true)
  })

  it('non-paid / null proposals never clear the flag', () => {
    expect(clearsCoupleFlag('free')).toBe(false)
    expect(clearsCoupleFlag('cancelled')).toBe(false)
    expect(clearsCoupleFlag(null)).toBe(false)
  })
})
