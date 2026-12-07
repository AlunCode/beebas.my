/**
 * R-18 (AP-14) debt input validation tests — plan R-18 test cases.
 * Documented forms: plain decimals only ("1000.5", "0"); commas, exponents,
 * signs, "NaN" and empty strings are rejected (parseFloat would not be).
 */
import { describe, it, expect } from 'vitest'
import { debtInputSchema, fieldErrors, DEBT_TYPE_VALUES } from '../debt'

const valid = {
  name: 'My Credit Card',
  balance: '5000',
  interest_rate: '18.5',
  minimum_payment: '150',
  debt_type: 'credit_card',
}

describe('debtInputSchema — valid input', () => {
  it('accepts a full valid form and parses money strings to numbers', () => {
    const result = debtInputSchema.safeParse(valid)
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.balance).toBe(5000)
    expect(result.data.interest_rate).toBe(18.5)
    expect(result.data.minimum_payment).toBe(150)
    expect(result.data.name).toBe('My Credit Card')
    expect(result.data.custom_category).toBeNull() // optional → null
  })

  it('accepts plain decimals and trims the name', () => {
    const result = debtInputSchema.safeParse({ ...valid, name: '  Car loan  ', balance: '1000.50' })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.name).toBe('Car loan')
    expect(result.data.balance).toBe(1000.5)
  })

  it('accepts balance 0 and the upper bound (plan: 0 – 100,000,000)', () => {
    expect(
      debtInputSchema.safeParse({ ...valid, balance: '0', minimum_payment: '0' }).success
    ).toBe(true)
    expect(
      debtInputSchema.safeParse({ ...valid, balance: '100000000', minimum_payment: '0' }).success
    ).toBe(true)
    expect(debtInputSchema.safeParse({ ...valid, balance: '100000001' }).success).toBe(false)
  })

  it('keeps every debt_type allow-list value valid', () => {
    for (const t of DEBT_TYPE_VALUES) {
      expect(debtInputSchema.safeParse({ ...valid, debt_type: t }).success).toBe(true)
    }
  })
})

describe('debtInputSchema — rejected forms (plan test list)', () => {
  const rejects = (balance: string, why: string) =>
    it(`rejects balance ${JSON.stringify(balance)} (${why})`, () => {
      expect(debtInputSchema.safeParse({ ...valid, balance }).success).toBe(false)
    })

  rejects('abc', 'non-numeric string')
  rejects('', 'empty string')
  rejects('-1', 'negative')
  rejects('1e309', 'exponent / Infinity')
  rejects('NaN', 'Not-a-Number literal')
  rejects('1,000.50', 'commas not accepted — plain decimals only')

  it('rejects a 200-char name (plan: name 1–80)', () => {
    const result = debtInputSchema.safeParse({ ...valid, name: 'x'.repeat(200) })
    expect(result.success).toBe(false)
    if (result.success) return
    expect(fieldErrors(result.error).name).toContain('80')
  })

  it('rejects interest rate 101 (plan: 0–100%)', () => {
    expect(debtInputSchema.safeParse({ ...valid, interest_rate: '101' }).success).toBe(false)
  })

  it('enforces ≤4 decimal places on the interest rate', () => {
    expect(debtInputSchema.safeParse({ ...valid, interest_rate: '12.3456' }).success).toBe(true)
    expect(debtInputSchema.safeParse({ ...valid, interest_rate: '12.34567' }).success).toBe(false)
  })

  it('rejects minimum_payment above the balance (cross-field)', () => {
    const result = debtInputSchema.safeParse({ ...valid, balance: '100', minimum_payment: '101' })
    expect(result.success).toBe(false)
    if (result.success) return
    expect(fieldErrors(result.error).minimum_payment).toContain('balance')
  })

  it('rejects an unknown debt_type', () => {
    expect(debtInputSchema.safeParse({ ...valid, debt_type: 'crypto' }).success).toBe(false)
  })

  it('bounds the custom category label', () => {
    expect(
      debtInputSchema.safeParse({ ...valid, custom_category: 'y'.repeat(51) }).success
    ).toBe(false)
    expect(
      debtInputSchema.safeParse({ ...valid, custom_category: '   ' }).success
    ).toBe(true) // blank → trimmed → null
  })
})

describe('ownership and error shape (plan R-18)', () => {
  it('strips a client-supplied user_id — owner comes from the session only', () => {
    const result = debtInputSchema.safeParse({ ...valid, user_id: 'someone-else' })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect('user_id' in result.data).toBe(false)
  })

  it('fieldErrors produces the { field: message } shape in plain English', () => {
    const result = debtInputSchema.safeParse({ ...valid, balance: 'abc', name: '' })
    expect(result.success).toBe(false)
    if (result.success) return
    const errors = fieldErrors(result.error)
    expect(Object.keys(errors).sort()).toEqual(['balance', 'name'])
    for (const message of Object.values(errors)) {
      expect(typeof message).toBe('string')
      expect(message.length).toBeGreaterThan(0)
      expect(message).not.toMatch(/at Object|ZodError|node_modules/) // no stack traces
    }
  })
})