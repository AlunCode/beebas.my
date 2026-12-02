import { describe, it, expect } from 'vitest'
import { calculate, calculateBoth } from '../engine'
import type { CalculatorInput, Strategy } from '../types'
import refCases from '../__fixtures__/reference-cases.json'

/**
 * R-20 / AP-15 (approved 2026-12-02):
 * 1. Deterministic tie-break — output identical under input permutation.
 * 2. Active reference regression fixtures from reference-cases.json.
 */

const START = new Date('2026-01-01')

function toInput(c: (typeof refCases.cases)[number]): CalculatorInput {
  return {
    debts: c.input.debts,
    extraPayment: c.input.extraPayment,
    strategy: c.input.strategy as Strategy,
    startDate: new Date(c.input.startDateISO),
  }
}

describe('AP-15 deterministic tie-break', () => {
  const equalBalances = [
    { id: 'b', name: 'B', balance: 5000, interestRate: 10, minimumPayment: 100 },
    { id: 'a', name: 'A', balance: 5000, interestRate: 20, minimumPayment: 100 },
    { id: 'c', name: 'C', balance: 5000, interestRate: 5, minimumPayment: 100 },
  ]

  it('snowball equal balances → order identical under input permutation (rate desc, id asc)', () => {
    const forward = calculate({
      debts: equalBalances, extraPayment: 100, strategy: 'snowball', startDate: START,
    })
    const reversed = calculate({
      debts: [...equalBalances].reverse(), extraPayment: 100, strategy: 'snowball', startDate: START,
    })
    // Equal balances → rate desc: a(20%), b(10%), c(5%)
    expect(forward.months[0].debts.map((d) => d.debtId)).toEqual(['a', 'b', 'c'])
    expect(reversed.months[0].debts.map((d) => d.debtId)).toEqual(['a', 'b', 'c'])
    expect(forward.payoffOrder.map((p) => p.debtId)).toEqual(reversed.payoffOrder.map((p) => p.debtId))
    expect(forward.totalInterestPaid).toBe(reversed.totalInterestPaid)
  })

  it('avalanche equal rates → balance asc then id asc, permutation-invariant', () => {
    const equalRates = [
      { id: 'x', name: 'X', balance: 8000, interestRate: 10, minimumPayment: 150 },
      { id: 'y', name: 'Y', balance: 2000, interestRate: 10, minimumPayment: 150 },
      { id: 'z', name: 'Z', balance: 5000, interestRate: 10, minimumPayment: 150 },
    ]
    const forward = calculate({
      debts: equalRates, extraPayment: 100, strategy: 'avalanche', startDate: START,
    })
    const reversed = calculate({
      debts: [...equalRates].reverse(), extraPayment: 100, strategy: 'avalanche', startDate: START,
    })
    // Equal rates → balance asc: y(2000), z(5000), x(8000)
    expect(forward.months[0].debts.map((d) => d.debtId)).toEqual(['y', 'z', 'x'])
    expect(reversed.months[0].debts.map((d) => d.debtId)).toEqual(['y', 'z', 'x'])
    expect(forward.totalInterestPaid).toBe(reversed.totalInterestPaid)
  })

  it('exact duplicate balance+rate → id asc tie-break', () => {
    const dupes = [
      { id: 'zeta', name: 'Z', balance: 1000, interestRate: 8, minimumPayment: 50 },
      { id: 'alpha', name: 'A', balance: 1000, interestRate: 8, minimumPayment: 50 },
    ]
    const r = calculate({ debts: dupes, extraPayment: 0, strategy: 'snowball', startDate: START })
    expect(r.months[0].debts.map((d) => d.debtId)).toEqual(['alpha', 'zeta'])
  })
})

describe('AP-15 approved reference fixtures', () => {
  it('reference-cases.json is marked APPROVED', () => {
    expect(refCases.status).toBe('APPROVED')
    expect(refCases.cases.length).toBeGreaterThanOrEqual(3)
  })

  it.each(refCases.cases.filter((c) => c.expected && 'debtFreeMonths' in (c.expected ?? {})).map((c) => [c.id, c] as const))(
    'fixture %s matches frozen expectations',
    (_id, c) => {
      const r = calculate(toInput(c))
      const exp = c.expected as { debtFreeMonths: number; totalInterestPaid: number; totalAmountPaid: number }
      expect(r.debtFreeMonths).toBe(exp.debtFreeMonths)
      expect(r.totalInterestPaid).toBe(exp.totalInterestPaid)
      expect(r.totalAmountPaid).toBe(exp.totalAmountPaid)
    }
  )

  it('fixture ref-avalanche-vs-snowball-same-total: equal rates → equal interest', () => {
    const c = refCases.cases.find((x) => x.id === 'ref-avalanche-vs-snowball-same-total')!
    const both = calculateBoth(toInput(c) as Omit<CalculatorInput, 'strategy'>)
    const exp = c.expected as {
      snowballInterest: number; avalancheInterest: number
      snowballMonths: number; avalancheMonths: number
    }
    expect(both.snowball.totalInterestPaid).toBe(exp.snowballInterest)
    expect(both.avalanche.totalInterestPaid).toBe(exp.avalancheInterest)
    expect(both.snowball.debtFreeMonths).toBe(exp.snowballMonths)
    expect(both.avalanche.debtFreeMonths).toBe(exp.avalancheMonths)
    expect(both.snowball.totalInterestPaid).toBe(both.avalanche.totalInterestPaid)
  })
})
