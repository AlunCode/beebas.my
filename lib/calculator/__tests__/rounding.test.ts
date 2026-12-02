import { describe, it, expect } from 'vitest'
import { toSen, toRM, monthlyInterestSen, rateToHundredths } from '../money'
import { calculate } from '../engine'
import type { CalculatorInput } from '../types'

/**
 * R-22 (AP-16): integer sen + BigInt interest, half-up at interest posting.
 * Table from remediation plan §7 R-22.
 */

const START = new Date('2026-01-01')

describe('toSen (string-based parse, never x*100)', () => {
  it('parses plain amounts', () => {
    expect(toSen('100')).toBe(10000)
    expect(toSen('100.00')).toBe(10000)
    expect(toSen('0.05')).toBe(5)
    expect(toSen(100)).toBe(10000)
  })

  it('half-up at 2dp: 1.005 → 101 sen (not 100.49999 drift)', () => {
    expect(toSen('1.005')).toBe(101)
    expect(toSen(1.005)).toBe(101)
  })

  it('0.1 + 0.2 float artifact → 30 sen', () => {
    expect(toSen(0.1 + 0.2)).toBe(30)
  })

  it('rejects negative and non-finite', () => {
    expect(() => toSen('-1')).toThrow()
    expect(() => toSen(NaN)).toThrow()
    expect(() => toSen(Infinity)).toThrow()
    expect(() => toSen('abc')).toThrow()
  })
})

describe('R-22 rounding table (plan §7)', () => {
  it('#1 balance RM0.01, 12% → interest rounds to 0 sen; clears; no negative', () => {
    expect(monthlyInterestSen(1, rateToHundredths(12))).toBe(0)
    const r = calculate({
      debts: [{ id: 'd', name: 'D', balance: 0.01, interestRate: 12, minimumPayment: 0.01 }],
      extraPayment: 0,
      strategy: 'snowball',
      startDate: START,
    })
    expect(r.totalInterestPaid).toBe(0)
    expect(r.debtFreeMonths).toBe(1)
    expect(r.months[0].totalBalance).toBe(0)
  })

  it('#2 balance RM0.50, 12% → 0.5 sen → 1 sen (half-up)', () => {
    expect(monthlyInterestSen(50, rateToHundredths(12))).toBe(1)
  })

  it('#3 balance RM0.05, min RM0.05, 0% → cleared in 1 month, exactly 5 sen', () => {
    const r = calculate({
      debts: [{ id: 'd', name: 'D', balance: 0.05, interestRate: 0, minimumPayment: 0.05 }],
      extraPayment: 0,
      strategy: 'snowball',
      startDate: START,
    })
    expect(r.debtFreeMonths).toBe(1)
    expect(r.totalAmountPaid).toBe(0.05)
    expect(r.totalInterestPaid).toBe(0)
  })

  it('#4 balance RM333.33, 12% → 333.33 sen → 333 sen', () => {
    expect(monthlyInterestSen(33333, rateToHundredths(12))).toBe(333)
  })

  it('#5 balance RM100.00, 18% → exactly 150 sen', () => {
    expect(monthlyInterestSen(10000, rateToHundredths(18))).toBe(150)
  })

  it('#6 balance RM1,000,000,000.00, 24% → no precision loss, no NaN', () => {
    const balSen = toSen('1000000000.00')
    expect(balSen).toBe(100000000000)
    const interest = monthlyInterestSen(balSen, rateToHundredths(24))
    expect(Number.isFinite(interest)).toBe(true)
    expect(Number.isNaN(interest)).toBe(false)
    // 1e11 sen × 24% / 12 = 2e9 sen = RM20,000,000
    expect(interest).toBe(2000000000)
  })

  it('#8 conservation: Σ payments − interest = principal (sen-exact)', () => {
    const input: CalculatorInput = {
      debts: [
        { id: 'a', name: 'A', balance: 3333.33, interestRate: 12, minimumPayment: 111.11 },
        { id: 'b', name: 'B', balance: 777.77, interestRate: 5.5, minimumPayment: 50 },
      ],
      extraPayment: 100,
      strategy: 'snowball',
      startDate: START,
    }
    const r = calculate(input)
    const principalSen = toSen('3333.33') + toSen('777.77')
    const paidSen = toSen(r.totalAmountPaid.toFixed(2))
    const interestSen = toSen(r.totalInterestPaid.toFixed(2))
    expect(paidSen - interestSen).toBe(principalSen)
  })

  it('#9 determinism: same inputs 10× → identical output', () => {
    const input: CalculatorInput = {
      debts: [
        { id: 'a', name: 'A', balance: 1234.56, interestRate: 7.25, minimumPayment: 65.43 },
        { id: 'b', name: 'B', balance: 999.99, interestRate: 18, minimumPayment: 40 },
      ],
      extraPayment: 77.77,
      strategy: 'avalanche',
      startDate: START,
    }
    const first = JSON.stringify(calculate(input))
    for (let i = 0; i < 9; i++) {
      expect(JSON.stringify(calculate(input))).toBe(first)
    }
  })

  it('no float drift: 0.1+0.2 inputs produce exact sen totals', () => {
    const r = calculate({
      debts: [{ id: 'd', name: 'D', balance: 0.1 + 0.2, interestRate: 0, minimumPayment: 0.1 + 0.2 }],
      extraPayment: 0,
      strategy: 'snowball',
      startDate: START,
    })
    // 0.30 RM → 30 sen; min 30 sen → cleared month 1
    expect(r.totalAmountPaid).toBe(0.3)
    expect(toSen(r.totalAmountPaid.toFixed(2))).toBe(30)
  })
})

describe('toRM', () => {
  it('round-trips common amounts', () => {
    expect(toRM(toSen('1234.56'))).toBe(1234.56)
    expect(toRM(1)).toBe(0.01)
    expect(toRM(0)).toBe(0)
  })
})
