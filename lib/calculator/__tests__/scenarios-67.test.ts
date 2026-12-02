import { describe, it, expect } from 'vitest'
import { calculate, calculateBoth } from '../engine'
import type { CalculatorInput, Debt } from '../types'

/**
 * R-20 — Blueprint §6.7 required test scenarios.
 * Active tests pass on the CURRENT engine. Scenarios whose expected result
 * depends on a later work item or undecided rule are `it.todo` with the
 * blocking ID in the title — they are NOT guessed (plan R-20).
 */

const START = new Date('2026-01-01')

function input(
  debts: Debt[],
  extraPayment: number,
  strategy: 'snowball' | 'avalanche' = 'snowball'
): CalculatorInput {
  return { debts, extraPayment, strategy, startDate: START }
}

// ─── §6.7 rows that are testable today ────────────────────────────────────────

describe('§6.7 one debt, no extra', () => {
  it('RM1000, min RM100, 0% → 10 months, interest 0, total paid 1000', () => {
    const r = calculate(
      input([{ id: 'd', name: 'D', balance: 1000, interestRate: 0, minimumPayment: 100 }], 0)
    )
    expect(r.debtFreeMonths).toBe(10)
    expect(r.totalInterestPaid).toBe(0)
    expect(r.totalAmountPaid).toBe(1000)
  })
})

describe('§6.7 strategy comparison with identical inputs', () => {
  it('one debt → snowball and avalanche are identical', () => {
    const debts: Debt[] = [
      { id: 'd', name: 'D', balance: 5000, interestRate: 12, minimumPayment: 150 },
    ]
    const both = calculateBoth({ debts, extraPayment: 100, startDate: START })
    expect(both.snowball.debtFreeMonths).toBe(both.avalanche.debtFreeMonths)
    expect(both.snowball.totalInterestPaid).toBe(both.avalanche.totalInterestPaid)
    expect(both.snowball.payoffOrder.map((p) => p.debtId)).toEqual(
      both.avalanche.payoffOrder.map((p) => p.debtId)
    )
  })
})

describe('§6.7 zero interest', () => {
  it('total interest exactly 0; no float drift', () => {
    const r = calculate(
      input(
        [
          { id: 'a', name: 'A', balance: 3333.33, interestRate: 0, minimumPayment: 111.11 },
          { id: 'b', name: 'B', balance: 777.77, interestRate: 0, minimumPayment: 50 },
        ],
        0
      )
    )
    expect(r.totalInterestPaid).toBe(0)
    expect(r.months[r.months.length - 1].totalBalance).toBe(0)
  })
})

describe('§6.7 very high rate', () => {
  it('24% annual: no overflow/NaN; terminates', () => {
    const r = calculate(
      input([{ id: 'h', name: 'H', balance: 2000, interestRate: 24, minimumPayment: 100 }], 0)
    )
    expect(Number.isFinite(r.totalInterestPaid)).toBe(true)
    expect(Number.isNaN(r.totalInterestPaid)).toBe(false)
    expect(r.debtFreeMonths).toBeGreaterThan(0)
    expect(r.debtFreeMonths).toBeLessThanOrEqual(600)
  })
})

describe('§6.7 600-month limit (current behaviour)', () => {
  it('negative amortisation runs to the cap', () => {
    const r = calculate(
      input([{ id: 'n', name: 'N', balance: 10000, interestRate: 24, minimumPayment: 50 }], 0)
    )
    // Current engine: no hitMaxMonths flag yet — pins months === 600
    expect(r.debtFreeMonths).toBe(600)
  })
})

describe('§6.7 snowball / avalanche ordering', () => {
  // 0% interest + equal minimums so payoff order follows strategy priority
  // (with interest/unequal minimums, payoffOrder is chronological — a debt
  // with a large minimum can clear before the priority debt).
  const debts: Debt[] = [
    { id: 'cc', name: 'CC', balance: 4000, interestRate: 0, minimumPayment: 100 },
    { id: 'loan', name: 'Loan', balance: 9000, interestRate: 0, minimumPayment: 100 },
    { id: 'car', name: 'Car', balance: 6000, interestRate: 0, minimumPayment: 100 },
  ]

  it('snowball pays smallest balance first', () => {
    const r = calculate(input(debts, 0, 'snowball'))
    expect(r.payoffOrder.map((p) => p.debtId)).toEqual(['cc', 'car', 'loan'])
  })

  it('avalanche pays highest rate first (equal rates → input order here)', () => {
    // Rates are all 0 for clean arithmetic; avalanche then falls back to
    // input order under the CURRENT engine (AP-15 will add balance tiebreak).
    const rated: Debt[] = [
      { id: 'hi', name: 'Hi', balance: 9000, interestRate: 20, minimumPayment: 100 },
      { id: 'mid', name: 'Mid', balance: 4000, interestRate: 8, minimumPayment: 100 },
      { id: 'lo', name: 'Lo', balance: 6000, interestRate: 5, minimumPayment: 100 },
    ]
    // With 20%/8%/5% and equal minimums, highest rate burns down fastest
    // relative to balance in this engine — assert priority via month-1 extra
    // allocation instead of raw payoffOrder.
    const withExtra = calculate(input(rated, 300, 'avalanche'))
    // Priority debt (highest rate = hi) receives the extra in month 1
    const month1Priority = withExtra.months[0].debts.find((d) => d.debtId === 'hi')
    const month1Other = withExtra.months[0].debts.find((d) => d.debtId === 'mid')
    expect(month1Priority!.paid).toBeGreaterThan(month1Other!.paid)
    expect(withExtra.payoffOrder[0].debtId).toBe('hi')
  })
})


describe('§6.7 rollover of cleared minimum', () => {
  it('extra+rollover finishes sooner than minimum-only', () => {
    const debts: Debt[] = [
      { id: 's', name: 'S', balance: 500, interestRate: 0, minimumPayment: 100 },
      { id: 'l', name: 'L', balance: 5000, interestRate: 0, minimumPayment: 100 },
    ]
    const withExtra = calculate(input(debts, 100))
    const minOnly = calculate(input(debts, 0))
    expect(withExtra.debtFreeMonths).toBeLessThan(minOnly.debtFreeMonths)
  })
})

// ─── R-21: input validation, zero-balance, cap flag (implemented) ─────────────

describe('R-21 input validation', () => {
  it('throws CalculationInputError naming the field for negative balance', () => {
    expect(() =>
      calculate({
        debts: [{ id: 'd', name: 'D', balance: -1, interestRate: 10, minimumPayment: 50 }],
        extraPayment: 0,
        strategy: 'snowball',
        startDate: START,
      })
    ).toThrowError(/debts\[0\]\.balance/)
  })

  it('throws for NaN interest rate', () => {
    expect(() =>
      calculate({
        debts: [{ id: 'd', name: 'D', balance: 1000, interestRate: NaN, minimumPayment: 50 }],
        extraPayment: 0,
        strategy: 'snowball',
        startDate: START,
      })
    ).toThrowError(/interestRate/)
  })

  it('throws for negative extraPayment', () => {
    expect(() =>
      calculate({
        debts: [{ id: 'd', name: 'D', balance: 1000, interestRate: 10, minimumPayment: 50 }],
        extraPayment: -10,
        strategy: 'snowball',
        startDate: START,
      })
    ).toThrowError(/extraPayment/)
  })

  it('throws for Infinity minimumPayment', () => {
    expect(() =>
      calculate({
        debts: [{ id: 'd', name: 'D', balance: 1000, interestRate: 10, minimumPayment: Infinity }],
        extraPayment: 0,
        strategy: 'snowball',
        startDate: START,
      })
    ).toThrowError(/minimumPayment/)
  })

  it('CalculationInputError has .field property', () => {
    try {
      calculate({
        debts: [{ id: 'd', name: 'D', balance: -5, interestRate: 10, minimumPayment: 50 }],
        extraPayment: 0,
        strategy: 'snowball',
        startDate: START,
      })
      expect.unreachable('should have thrown')
    } catch (e) {
      expect(e).toBeInstanceOf(Error)
      expect((e as Error).name).toBe('CalculationInputError')
      expect((e as { field?: string }).field).toBe('debts[0].balance')
    }
  })
})

describe('R-21 zero-balance debt', () => {
  it('is ignored with ZERO_BALANCE_IGNORED warning, not silently cleared', () => {
    const r = calculate(
      input(
        [
          { id: 'z', name: 'Empty', balance: 0, interestRate: 10, minimumPayment: 50 },
          { id: 'n', name: 'Normal', balance: 1000, interestRate: 10, minimumPayment: 100 },
        ],
        0
      )
    )
    expect(r.warnings.map((w) => w.code)).toContain('ZERO_BALANCE_IGNORED')
    // Only the normal debt appears in schedules
    expect(r.inputSnapshot.debts.map((d) => d.id)).toEqual(['n'])
    for (const m of r.months) {
      expect(m.debts.every((d) => d.debtId === 'n')).toBe(true)
    }
  })
})

describe('R-21 600-month cap flag', () => {
  it('hitMaxMonths true + debtFreeDate null + MAX_MONTHS_REACHED when capped', () => {
    const r = calculate(
      input([{ id: 'n', name: 'N', balance: 10000, interestRate: 24, minimumPayment: 50 }], 0)
    )
    expect(r.hitMaxMonths).toBe(true)
    expect(r.debtFreeDate).toBeNull()
    expect(r.debtFreeMonths).toBe(600)
    expect(r.warnings.map((w) => w.code)).toContain('MAX_MONTHS_REACHED')
  })

  it('hitMaxMonths false + debtFreeDate set when debts clear normally', () => {
    const r = calculate(
      input([{ id: 'd', name: 'D', balance: 1000, interestRate: 0, minimumPayment: 100 }], 0)
    )
    expect(r.hitMaxMonths).toBe(false)
    expect(r.debtFreeDate).toBe('2026-11')
    expect(r.warnings.map((w) => w.code)).not.toContain('MAX_MONTHS_REACHED')
  })
})

// ─── §6.7 rows blocked on later work items — NOT guessed ──────────────────────

describe('§6.7 blocked scenarios (explicit todos)', () => {
  it.todo('R-23 (H5, D-07): extra clears debt mid-period — leftover cascades to next debt same month')
  it.todo('R-23 (D-07a): budget below total minimums → pay minimums + BUDGET_BELOW_MINIMUMS warning')
  it.todo('R-22: rounding edge cases RM0.01 / RM0.05 / large balance / fractional interest (AP-16)')
  it.todo('AP-15: equal balances → deterministic tie-break (rate desc, then id asc) regardless of input order')
  it.todo('AP-15: equal rates avalanche → falls back to balance asc')
  it.todo('AP-15: owner-approved reference examples as regression fixtures (reference-cases.json)')
})

