import { describe, it, expect } from 'vitest'
import { calculate } from '../engine'
import type { CalculatorInput, Debt } from '../types'

/**
 * R-23 (AP-17 approved): excess-fund cascade (H5) + D-07 budget rule (option b).
 * Payment order: interest → minimums → extra to priority → cascade on clear → rollover.
 * When budget < Σ minimums: scale proportionally to budget + BUDGET_BELOW_MINIMUMS.
 */

const START = new Date('2026-01-01')

function input(
  debts: Debt[],
  extraPayment: number,
  monthlyBudget?: number
): CalculatorInput {
  return { debts, extraPayment, monthlyBudget, strategy: 'snowball', startDate: START }
}

describe('R-23 mid-month cascade (H5 fix)', () => {
  it('#1 leftover extra reaches next debt same month (0% interest)', () => {
    // A 100/min20, B 500/min50, extra 130 (=budget 200 − mins 70)
    // M1: A pays 20+80=100 cleared, leftover 50 → B pays 50+50=100 → B=400
    // M2: extraPool=130+20=150 → B pays 50+150=200 → B=200
    // M3: B pays 50+150=200 → 0. Total 600, interest 0, 3 months.
    const r = calculate(
      input(
        [
          { id: 'a', name: 'A', balance: 100, interestRate: 0, minimumPayment: 20 },
          { id: 'b', name: 'B', balance: 500, interestRate: 0, minimumPayment: 50 },
        ],
        130
      )
    )
    expect(r.debtFreeMonths).toBe(3)
    expect(r.totalAmountPaid).toBe(600)
    expect(r.totalInterestPaid).toBe(0)

    const m1a = r.months[0].debts.find((d) => d.debtId === 'a')!
    const m1b = r.months[0].debts.find((d) => d.debtId === 'b')!
    expect(m1a.paid).toBe(100) // 20 min + 80 extra
    expect(m1a.balance).toBe(0)
    expect(m1b.paid).toBe(100) // 50 min + 50 cascaded
    expect(m1b.balance).toBe(400)
  })

  it('#2 cascade passes through two cleared debts into the third same month', () => {
    const r = calculate(
      input(
        [
          { id: 'x', name: 'X', balance: 50, interestRate: 0, minimumPayment: 10 },
          { id: 'y', name: 'Y', balance: 80, interestRate: 0, minimumPayment: 10 },
          { id: 'z', name: 'Z', balance: 1000, interestRate: 0, minimumPayment: 50 },
        ],
        200
      )
    )
    const m1 = r.months[0].debts
    expect(m1.find((d) => d.debtId === 'x')!.balance).toBe(0)
    expect(m1.find((d) => d.debtId === 'y')!.balance).toBe(0)
    // Mins first: X pays 10 (bal 40 left), Y pays 10 (bal 70 left), Z pays 50 (bal 950 left)
    // Extra 200 cascades: 40→X, 70→Y, 90→Z. Z paid = 50 + 90 = 140, bal = 860
    expect(m1.find((d) => d.debtId === 'z')!.paid).toBe(140)
    expect(m1.find((d) => d.debtId === 'z')!.balance).toBe(860)
  })

  it('#3 extra exactly equals priority remaining → nothing cascades', () => {
    const r = calculate(
      input(
        [
          { id: 'a', name: 'A', balance: 100, interestRate: 0, minimumPayment: 0 },
          { id: 'b', name: 'B', balance: 500, interestRate: 0, minimumPayment: 50 },
        ],
        100
      )
    )
    const m1 = r.months[0].debts
    expect(m1.find((d) => d.debtId === 'a')!.paid).toBe(100)
    expect(m1.find((d) => d.debtId === 'b')!.paid).toBe(50) // min only
    expect(m1.find((d) => d.debtId === 'b')!.balance).toBe(450)
  })

  it('#4 minimum > remaining balance → pays remaining, no negative', () => {
    const r = calculate(
      input([{ id: 'a', name: 'A', balance: 30, interestRate: 0, minimumPayment: 100 }], 0)
    )
    expect(r.debtFreeMonths).toBe(1)
    expect(r.totalAmountPaid).toBe(30)
    expect(r.months[0].totalBalance).toBe(0)
  })
})

describe('R-23 D-07: budget below / equal to minimums (option b)', () => {
  it('#5 budget < Σ minimums → proportional scaling + BUDGET_BELOW_MINIMUMS warning', () => {
    const r = calculate(
      input(
        [
          { id: 'a', name: 'A', balance: 1000, interestRate: 0, minimumPayment: 100 },
          { id: 'b', name: 'B', balance: 2000, interestRate: 0, minimumPayment: 150 },
        ],
        0,
        200 // Σ mins = 250, budget = 200
      )
    )
    expect(r.warnings.map((w) => w.code)).toContain('BUDGET_BELOW_MINIMUMS')
    // Proportional: A gets 200×100/250=80, B gets 200×150/250=120
    expect(r.months[0].debts.find((d) => d.debtId === 'a')!.paid).toBe(80)
    expect(r.months[0].debts.find((d) => d.debtId === 'b')!.paid).toBe(120)
    expect(r.months[0].debts.reduce((s, d) => s + d.paid, 0)).toBe(200)
  })

  it('#6 budget = Σ minimums → identical to minimum-only schedule', () => {
    const debts: Debt[] = [
      { id: 'a', name: 'A', balance: 1000, interestRate: 0, minimumPayment: 100 },
      { id: 'b', name: 'B', balance: 2000, interestRate: 0, minimumPayment: 150 },
    ]
    const withBudget = calculate(input(debts, 0, 250))
    const minOnly = calculate(input(debts, 0))
    expect(withBudget.debtFreeMonths).toBe(minOnly.debtFreeMonths)
    expect(withBudget.totalAmountPaid).toBe(minOnly.totalAmountPaid)
    expect(withBudget.totalInterestPaid).toBe(minOnly.totalInterestPaid)
    expect(withBudget.warnings.map((w) => w.code)).not.toContain('BUDGET_BELOW_MINIMUMS')
  })

  it('#7 conservation with cascade: Σ paid − interest = principal (sen-exact)', () => {
    const r = calculate(
      input(
        [
          { id: 'a', name: 'A', balance: 3333.33, interestRate: 12, minimumPayment: 111.11 },
          { id: 'b', name: 'B', balance: 777.77, interestRate: 5.5, minimumPayment: 50 },
        ],
        200
      )
    )
    const principalSen = 333333 + 77777
    const paidSen = Math.round(r.totalAmountPaid * 100)
    const interestSen = Math.round(r.totalInterestPaid * 100)
    expect(paidSen - interestSen).toBe(principalSen)
  })

  it('#8 avalanche cascade respects rate ordering', () => {
    const r = calculate({
      debts: [
        { id: 'lo', name: 'Lo', balance: 200, interestRate: 5, minimumPayment: 20 },
        { id: 'hi', name: 'Hi', balance: 400, interestRate: 20, minimumPayment: 20 },
      ],
      extraPayment: 150,
      strategy: 'avalanche',
      startDate: START,
    })
    const m1hi = r.months[0].debts.find((d) => d.debtId === 'hi')!
    const m1lo = r.months[0].debts.find((d) => d.debtId === 'lo')!
    expect(m1hi.paid).toBeGreaterThan(m1lo.paid)
  })

  it('#9 budget mode: monthly paid never exceeds budget (0% interest)', () => {
    const budget = 400
    const r = calculate(
      input(
        [
          { id: 'a', name: 'A', balance: 5000, interestRate: 0, minimumPayment: 100 },
          { id: 'b', name: 'B', balance: 3000, interestRate: 0, minimumPayment: 80 },
        ],
        0,
        budget
      )
    )
    for (const m of r.months) {
      const paid = m.debts.reduce((s, d) => s + d.paid, 0)
      expect(paid).toBeLessThanOrEqual(budget)
    }
  })
})

