/**
 * R-25 / AP-19 — password policy validator tests (plan R-25 unit cases).
 * "Same as old password" is not testable: the reset flow never receives the
 * previous password (documented in lib/auth/password.ts).
 */
import { describe, it, expect } from 'vitest'
import { validatePassword, PASSWORD_MIN_LENGTH } from '../password'

describe('validatePassword (R-25 / AP-19 — matches signup)', () => {
  it('rejects an empty password', () => {
    expect(validatePassword('')).toBe('Password is required')
  })

  it('rejects a too-short password', () => {
    expect(validatePassword('abc1234')).toBe('Password must be at least 8 characters')
    expect(validatePassword('1234567')).toBe('Password must be at least 8 characters')
  })

  it('accepts exactly the minimum length and anything longer', () => {
    expect(validatePassword('12345678')).toBeNull()
    expect(validatePassword('a-much-longer-passphrase')).toBeNull()
  })

  it('uses the same minimum as the signup form (input minLength={8})', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8)
  })
})