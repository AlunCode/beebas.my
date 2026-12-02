import { describe, it, expect } from 'vitest'
import { calculate, calculateBoth } from '../engine'
import type { CalculatorInput, PayoffResult } from '../types'
import golden from '../__fixtures__/golden-current.json'
import baseline from '../__fixtures__/calculation-baseline.json'
import { goldenScenarios } from '../__fixtures__/golden-scenarios'

/**
 * R-20/R-21 characterisation tests.
 * 1. Full deep-equal vs golden-current.json (regenerated after R-21 schema).
 * 2. Calculation-core numbers vs calculation-baseline.json (pre-R-21) —
 *    proves R-21 added fields without changing money maths.
 *    Exceptions: zero-balance scenario (R-21 now excludes those debts)
 *    and debtFreeDate when the 600-month cap is hit (now null by design).
 */

function toInput(s: (typeof goldenScenarios)[number]): CalculatorInput {
  return {
    debts: s.input.debts,
    extraPayment: s.input.extraPayment,
    strategy: s.input.strategy,
    startDate: new Date(s.input.startDateISO),
  }
}

type Core = {
  strategy: string
  months: unknown
  debtFreeMonths: number
  totalInterestPaid: number
  totalAmountPaid: number
  interestSavedVsMinimum: number
  payoffOrder: unknown
  priorityReason: string
}

function coreOf(r: PayoffResult): Core {
  return {
    strategy: r.strategy,
    months: r.months,
    debtFreeMonths: r.debtFreeMonths,
    totalInterestPaid: r.totalInterestPaid,
    totalAmountPaid: r.totalAmountPaid,
    interestSavedVsMinimum: r.interestSavedVsMinimum,
    payoffOrder: r.payoffOrder,
    priorityReason: r.priorityReason,
  }
}

/** Scenarios whose calculation core intentionally changed in R-21. */
const R21_EXPECTED_DIFF = new Set(['zero-balance-debt-present'])

/** Strip debtFreeDate — R-21 made it null on cap; money maths must not include it. */
function stripDate(o: object): object {
  const copy = { ...(o as Record<string, unknown>) }
  delete copy.debtFreeDate
  return copy
}

describe('golden characterisation (R-20/R-21)', () => {
  it('fixture has ≥15 scenarios as required by the plan', () => {
    expect(golden.scenarios.length).toBeGreaterThanOrEqual(15)
    expect(golden.scenarios.length).toBe(goldenScenarios.length)
    expect(baseline.scenarios.length).toBe(golden.scenarios.length)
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

  it.each(baseline.scenarios.map((s) => [s.id, s] as const))(
    'calculation numbers unchanged vs pre-R-21 baseline: %s',
    (_id, entry) => {
      if (R21_EXPECTED_DIFF.has(entry.id)) return // documented exception

      const spec = goldenScenarios.find((g) => g.id === entry.id)
      expect(spec, `baseline scenario ${entry.id} missing`).toBeTruthy()
      const input = toInput(spec!)
      const actual =
        entry.kind === 'calculateBoth' ? calculateBoth(input) : calculate(input)

      if (entry.kind === 'calculateBoth') {
        const a = actual as { snowball: PayoffResult; avalanche: PayoffResult }
        expect(coreOf(a.snowball)).toEqual(stripDate(entry.core.snowball as object))
        expect(coreOf(a.avalanche)).toEqual(stripDate(entry.core.avalanche as object))
      } else {
        expect(coreOf(actual as PayoffResult)).toEqual(stripDate(entry.core as object))
      }
    }
  )

  it('R-21: cap scenario has hitMaxMonths, null debtFreeDate, warnings, version', () => {
    const scenario = golden.scenarios.find((s) => s.id === 'negative-amort-600-cap')!
    const result = scenario.result as PayoffResult
    expect(result.hitMaxMonths).toBe(true)
    expect(result.debtFreeDate).toBeNull()
    expect(result.debtFreeMonths).toBe(600)
    expect(result.warnings.map((w) => w.code)).toContain('MAX_MONTHS_REACHED')
    expect(result.warnings.map((w) => w.code)).toContain('NEGATIVE_AMORTISATION')
    expect(result.calculationVersion).toBe('1.2.0-r23')
    expect(result.assumptions.length).toBeGreaterThan(0)
    expect(result.inputSnapshot.debts.length).toBe(1)
  })

  it('R-21: normal scenario has hitMaxMonths false, a date, version, no cap warning', () => {
    const scenario = golden.scenarios.find((s) => s.id === 'single-0pct-no-extra-snowball')!
    const result = scenario.result as PayoffResult
    expect(result.hitMaxMonths).toBe(false)
    expect(result.debtFreeDate).toBe('2026-11')
    expect(result.warnings.map((w) => w.code)).not.toContain('MAX_MONTHS_REACHED')
    expect(result.calculationVersion).toBe('1.2.0-r23')
  })

  it('R-23 fixed H5: leftover extra cascades to next debt same month (was dropped)', () => {
    // Pre-R-23 (bug): Large only got its minimum (100) in month 1 — leftover 800 wasted.
    // Post-R-23 (fix): Small cleared with 150 extra, 850 cascades to Large.
    const scenario = golden.scenarios.find((s) => s.id === 'extra-clears-first-immediately')
    expect(scenario).toBeTruthy()
    const result = scenario!.result as PayoffResult
    const month1Large = result.months[0].debts.find((d) => d.debtId === 'l')
    expect(month1Large).toBeTruthy()
    // 100 min + 850 cascaded extra = 950 (was 100 before R-23)
    expect(month1Large!.paid).toBe(950)
    expect(result.debtFreeMonths).toBe(5) // was 6 before R-23
  })

  it('equal balances: AP-15 tie-break orders by rate desc regardless of input order', () => {
    // Pre-AP-15 stable sort kept input order (b,a,c). Post-AP-15: rate desc (a=20%, b=10%, c=5%).
    const eq = golden.scenarios.find((s) => s.id === 'equal-balances-snowball')!
    const firstMonth = (eq.result as PayoffResult).months[0]
    expect(firstMonth.debts.map((d) => d.debtId)).toEqual(['a', 'b', 'c'])
  })
})
