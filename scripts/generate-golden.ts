/**
 * Generate golden-current.json from the CURRENT engine (R-20).
 * Run: node --experimental-strip-types scripts/generate-golden.ts
 * Do NOT regenerate after R-22/R-23 without reviewing diffs.
 */
import { writeFileSync } from 'node:fs'
import { calculate, calculateBoth } from '../lib/calculator/engine.ts'
import type { CalculatorInput } from '../lib/calculator/types.ts'
import { goldenScenarios } from '../lib/calculator/__fixtures__/golden-scenarios.ts'

const scenarios = goldenScenarios.map((s) => {
  const input: CalculatorInput = {
    debts: s.input.debts,
    extraPayment: s.input.extraPayment,
    strategy: s.input.strategy,
    startDate: new Date(s.input.startDateISO),
  }
  const result = s.kind === 'calculateBoth' ? calculateBoth(input) : calculate(input)
  return { id: s.id, note: s.note, kind: s.kind, input: s.input, result }
})

const out = {
  generator: 'scripts/generate-golden.ts',
  engineNote:
    'Captured from CURRENT engine before R-22/R-23. Includes known-wrong behaviour (H5 dropped extra, float rounding, no cap flag). Regenerating requires diff review.',
  scenarioCount: scenarios.length,
  scenarios,
}

const path = new URL('../lib/calculator/__fixtures__/golden-current.json', import.meta.url)
writeFileSync(path, JSON.stringify(out, null, 2) + '\n', 'utf8')
console.log(`Wrote golden-current.json with ${scenarios.length} scenarios`)
