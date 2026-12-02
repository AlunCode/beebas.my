import { describe, it, expect } from 'vitest'
import { calculate, calculateBoth } from '../engine'
import type { CalculatorInput } from '../types'
import golden from '../__fixtures__/golden-current.json'
import { goldenScenarios } from '../__fixtures__/golden-scenarios'

/**
 * R-20 characterisation (golden) tests.
 * Pins CURRENT engine behaviour — including known-wrong H5 dropped-extra
 * and float rounding — BEFORE R-22/R-23 change anything.
 * Regenerate fixtures only with: node --experimental-strip-types scripts/generate-golden.ts
 * and review the diff (plan §7 R-20 / R-22 before-after table).
 */

function toInput(s: (typeof goldenScenarios)[number]): CalculatorInput {
  return {
    debts: s.input.debts,
    extraPayment: s.input.extraPayment,
    strategy: s.input.strategy,
    startDate: new Date(s.input.startDateISO),
  }
}

describe('golden characterisation (R-20)', () => {
  it('fixture has ≥15 scenarios as required by the plan', () => {
    expect(golden.scenarios.length).toBeGreaterThanOrEqual(15)
    expect(golden.scenarios.length).toBe(goldenScenarios.length)
  })

  it.each(golden.scenarios.map((s) => [s.id, s] as const))(
    'matches golden output: %s',
    (_id, scenario) => {
      const spec = goldenScenarios.find((g) => g.id === scenario.id)
      expect(spec, `scenario ${scenario.id} missing from golden-scenarios.ts`).toBeTruthy()
      const input = toInput(spec!)

      const actual =
        scenario.kind === 'calculateBoth' ? calculateBoth(input) : calculate(input)

      expect(actual).toEqual(scenario.result)
    }
  )

  it('golden captures the H5 known-bug (leftover extra dropped) as current behaviour', () => {
    const scenario = golden.scenarios.find((s) => s.id === 'extra-clears-first-immediately')
    expect(scenario).toBeTruthy()
    // Small debt 200 cleared month 1 with extra 1000; today only ~200 extra
    // is applied to priority debt — Large does NOT receive the leftover 800
    // in month 1. After R-23 this golden must be regenerated with a diff.
    const result = scenario!.result as { months: { debts: { debtId: string; paid: number }[] }[] }
    const month1Large = result.months[0].debts.find((d) => d.debtId === 'l')
    expect(month1Large).toBeTruthy()
    // Large only gets its minimum in month 1 under current engine
    expect(month1Large!.paid).toBe(100)
  })

  it('equal balances preserve input order under stable sort (order-sensitivity pin)', () => {
    // Distinct balances are normalised by sortDebts — order-sensitivity only
    // shows on ties. Pin that today's engine keeps input order for ties
    // (AP-15 will replace this with an explicit deterministic tie-break).
    const eq = golden.scenarios.find((s) => s.id === 'equal-balances-snowball')!
    const firstMonth = (eq.result as { months: { debts: { debtId: string }[] }[] }).months[0]
    expect(firstMonth.debts.map((d) => d.debtId)).toEqual(['b', 'a', 'c'])
  })
})
