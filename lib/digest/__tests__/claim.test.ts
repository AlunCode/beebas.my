import { describe, it, expect } from 'vitest'
import { decideDigestClaim, isDigestCandidate, MAX_DIGEST_ATTEMPTS } from '../claim'

describe('decideDigestClaim (R-30: run twice → send once)', () => {
  it('no ledger row → claim and send (first attempt)', () => {
    expect(decideDigestClaim(null)).toEqual({ action: 'send' })
  })

  it('already sent this period → skip (idempotent re-run)', () => {
    expect(decideDigestClaim({ status: 'sent', attempts: 1 })).toEqual({
      action: 'skip',
      reason: 'already_sent',
    })
  })

  it('recorded skipped → skip again (no send)', () => {
    expect(decideDigestClaim({ status: 'skipped', attempts: 1 })).toEqual({
      action: 'skip',
      reason: 'skipped',
    })
  })

  it('failed with attempts left → retry (not duplicated: CAS bump gates it)', () => {
    for (let attempts = 1; attempts < MAX_DIGEST_ATTEMPTS; attempts++) {
      expect(decideDigestClaim({ status: 'failed', attempts })).toEqual({ action: 'send' })
    }
  })

  it('failed at the attempt budget → gave up, no more sends', () => {
    expect(decideDigestClaim({ status: 'failed', attempts: MAX_DIGEST_ATTEMPTS })).toEqual({
      action: 'skip',
      reason: 'gave_up',
    })
    expect(decideDigestClaim({ status: 'failed', attempts: MAX_DIGEST_ATTEMPTS + 1 })).toEqual({
      action: 'skip',
      reason: 'gave_up',
    })
  })

  it('retry timeline: first fail → retry → second fail → give up', () => {
    // run1 claims fresh → send; fails → ledger (failed, 1)
    // run2: failed/1 < 3 → send; fails → (failed, 2)
    // run3: failed/2 < 3 → send; fails → (failed, 3)
    // run4: failed/3 >= 3 → gave_up
    const timeline = [null, { status: 'failed', attempts: 1 }, { status: 'failed', attempts: 2 }, { status: 'failed', attempts: 3 }] as const
    const actions = timeline.map((row) => decideDigestClaim(row).action)
    expect(actions).toEqual(['send', 'send', 'send', 'skip'])
  })
})

describe('isDigestCandidate (R-30 / AP-22 audience)', () => {
  it('pro_lifetime + opted in → included (after AP-22)', () => {
    expect(isDigestCandidate({ subscription_status: 'pro_lifetime', digest_opted_out: false })).toBe(true)
  })

  it('planner paid statuses + opted in → included', () => {
    expect(isDigestCandidate({ subscription_status: 'planner_monthly', digest_opted_out: false })).toBe(true)
    expect(isDigestCandidate({ subscription_status: 'planner_annual', digest_opted_out: false })).toBe(true)
  })

  it('non-paid users excluded (free / cancelled)', () => {
    expect(isDigestCandidate({ subscription_status: 'free', digest_opted_out: false })).toBe(false)
    expect(isDigestCandidate({ subscription_status: 'cancelled', digest_opted_out: false })).toBe(false)
  })

  it('opted-out users excluded (explicit opt-in, Blueprint §13.1)', () => {
    expect(isDigestCandidate({ subscription_status: 'pro', digest_opted_out: true })).toBe(false)
  })
})