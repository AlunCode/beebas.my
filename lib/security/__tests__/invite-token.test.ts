/**
 * R-15 (AP-12) invite-token tests — plan case 1 (≥16 random bytes, 1,000
 * generations never collide) plus hashing/binding helpers.
 */
import { describe, it, expect } from 'vitest'
import {
  generateInviteToken,
  hashInviteToken,
  hashInviteEmail,
  isInviteToken,
} from '../invite-token'

describe('generateInviteToken (plan R-15 test 1)', () => {
  it('tokens are ≥16 random bytes and unique across 1,000 generations', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 1000; i++) {
      const token = generateInviteToken()
      // base64url of ≥16 bytes → at least 22 chars, URL-safe only
      expect(token).toMatch(/^[A-Za-z0-9_-]+$/)
      expect(Buffer.from(token, 'base64url').length).toBeGreaterThanOrEqual(16)
      seen.add(token)
    }
    expect(seen.size).toBe(1000)
  })
})

describe('hashing (DB stores digests only — plan test 2)', () => {
  it('hashInviteToken returns a bytea hex string and never the token', () => {
    const token = generateInviteToken()
    const hash = hashInviteToken(token)
    expect(hash).toMatch(/^\\x[0-9a-f]{64}$/)
    expect(hash).not.toContain(token)
    expect(hashInviteToken(token)).toBe(hash) // deterministic
    expect(hashInviteToken(generateInviteToken())).not.toBe(hash)
  })

  it('hashInviteEmail normalises case/whitespace (same value both sides)', () => {
    expect(hashInviteEmail('  Partner@Example.COM ')).toBe(
      hashInviteEmail('partner@example.com')
    )
    expect(hashInviteEmail('partner@example.com')).toMatch(/^\\x[0-9a-f]{64}$/)
  })
})

describe('isInviteToken dispatch', () => {
  it('new tokens take the token path, legacy 8-char codes the legacy path', () => {
    expect(isInviteToken(generateInviteToken())).toBe(true) // 43 chars
    expect(isInviteToken('ABCD2345')).toBe(false) // legacy 8-char
    expect(isInviteToken('')).toBe(false)
  })
})