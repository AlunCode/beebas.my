/**
 * Fixed golden scenarios for R-20 characterisation tests.
 * Inputs only — outputs live in golden-current.json (generated).
 * startDateISO keeps JSON serialisable; generator/tests parse to Date.
 */
import type { Strategy } from '../types'

export type GoldenScenarioInput = {
  debts: { id: string; name: string; balance: number; interestRate: number; minimumPayment: number }[]
  extraPayment: number
  strategy: Strategy
  startDateISO: string
}

export type GoldenScenario = {
  id: string
  note: string
  kind: 'calculate' | 'calculateBoth'
  input: GoldenScenarioInput
}

export const START_ISO = '2026-01-01'

const sample = (order: 'fwd' | 'rev' = 'fwd'): GoldenScenarioInput['debts'] => {
  const list = [
    { id: 'cc1', name: 'Credit Card', balance: 5000, interestRate: 18, minimumPayment: 150 },
    { id: 'ptptn', name: 'PTPTN', balance: 20000, interestRate: 1, minimumPayment: 200 },
    { id: 'car', name: 'Car Loan', balance: 15000, interestRate: 3.5, minimumPayment: 350 },
  ]
  return order === 'fwd' ? list : [...list].reverse()
}

export const goldenScenarios: GoldenScenario[] = [
  {
    id: 'single-0pct-no-extra-snowball',
    note: '§6.7 one debt, no extra — RM1000 min100 0% → 10 months, interest 0',
    kind: 'calculate',
    input: {
      debts: [{ id: 'd1', name: 'Zero', balance: 1000, interestRate: 0, minimumPayment: 100 }],
      extraPayment: 0,
      strategy: 'snowball',
      startDateISO: START_ISO,
    },
  },
  {
    id: 'single-0pct-no-extra-avalanche',
    note: 'One debt avalanche — must equal snowball for identical inputs',
    kind: 'calculate',
    input: {
      debts: [{ id: 'd1', name: 'Zero', balance: 1000, interestRate: 0, minimumPayment: 100 }],
      extraPayment: 0,
      strategy: 'avalanche',
      startDateISO: START_ISO,
    },
  },
  {
    id: 'single-12pct-with-extra',
    note: 'Single amortising debt with extra payment',
    kind: 'calculate',
    input: {
      debts: [{ id: 'd1', name: 'Loan', balance: 10000, interestRate: 12, minimumPayment: 300 }],
      extraPayment: 200,
      strategy: 'snowball',
      startDateISO: START_ISO,
    },
  },
  {
    id: 'multi-sample-snowball-extra',
    note: 'Canonical 3-debt sample, snowball + extra 200',
    kind: 'calculate',
    input: { debts: sample(), extraPayment: 200, strategy: 'snowball', startDateISO: START_ISO },
  },
  {
    id: 'multi-sample-avalanche-extra',
    note: 'Canonical 3-debt sample, avalanche + extra 200',
    kind: 'calculate',
    input: { debts: sample(), extraPayment: 200, strategy: 'avalanche', startDateISO: START_ISO },
  },
  {
    id: 'multi-sample-snowball-minonly',
    note: 'Canonical sample minimum-only baseline (interestSaved = 0)',
    kind: 'calculate',
    input: { debts: sample(), extraPayment: 0, strategy: 'snowball', startDateISO: START_ISO },
  },
  {
    id: 'equal-balances-snowball',
    note: '§6.7 equal balances snowball — order = input order today (AP-15 tie-break pending)',
    kind: 'calculate',
    input: {
      debts: [
        { id: 'b', name: 'B', balance: 5000, interestRate: 10, minimumPayment: 100 },
        { id: 'a', name: 'A', balance: 5000, interestRate: 20, minimumPayment: 100 },
        { id: 'c', name: 'C', balance: 5000, interestRate: 5, minimumPayment: 100 },
      ],
      extraPayment: 100,
      strategy: 'snowball',
      startDateISO: START_ISO,
    },
  },
  {
    id: 'equal-balances-avalanche',
    note: '§6.7 equal balances avalanche — rate desc then input order',
    kind: 'calculate',
    input: {
      debts: [
        { id: 'b', name: 'B', balance: 5000, interestRate: 10, minimumPayment: 100 },
        { id: 'a', name: 'A', balance: 5000, interestRate: 20, minimumPayment: 100 },
        { id: 'c', name: 'C', balance: 5000, interestRate: 5, minimumPayment: 100 },
      ],
      extraPayment: 100,
      strategy: 'avalanche',
      startDateISO: START_ISO,
    },
  },
  {
    id: 'equal-rates-avalanche',
    note: '§6.7 equal rates avalanche — no balance tiebreak today (AP-15 pending)',
    kind: 'calculate',
    input: {
      debts: [
        { id: 'x', name: 'X', balance: 8000, interestRate: 10, minimumPayment: 150 },
        { id: 'y', name: 'Y', balance: 2000, interestRate: 10, minimumPayment: 150 },
        { id: 'z', name: 'Z', balance: 5000, interestRate: 10, minimumPayment: 150 },
      ],
      extraPayment: 100,
      strategy: 'avalanche',
      startDateISO: START_ISO,
    },
  },
  {
    id: 'zero-interest-multi',
    note: '§6.7 zero interest multi-debt — total interest exactly 0',
    kind: 'calculate',
    input: {
      debts: [
        { id: 'z1', name: 'Z1', balance: 3000, interestRate: 0, minimumPayment: 100 },
        { id: 'z2', name: 'Z2', balance: 6000, interestRate: 0, minimumPayment: 200 },
      ],
      extraPayment: 50,
      strategy: 'snowball',
      startDateISO: START_ISO,
    },
  },
  {
    id: 'high-rate-24pct',
    note: '§6.7 very high rate — 24% annual, terminate without NaN',
    kind: 'calculate',
    input: {
      debts: [{ id: 'h1', name: 'High', balance: 2000, interestRate: 24, minimumPayment: 100 }],
      extraPayment: 0,
      strategy: 'snowball',
      startDateISO: START_ISO,
    },
  },
  {
    id: 'zero-balance-debt-present',
    note: '§6.7 zero balance in list — cleared month 1 today (R-21 will ignore+warn)',
    kind: 'calculate',
    input: {
      debts: [
        { id: 'z', name: 'Empty', balance: 0, interestRate: 10, minimumPayment: 50 },
        { id: 'n', name: 'Normal', balance: 1000, interestRate: 10, minimumPayment: 100 },
      ],
      extraPayment: 0,
      strategy: 'snowball',
      startDateISO: START_ISO,
    },
  },
  {
    id: 'negative-amort-600-cap',
    note: '§6.7 600-month cap — min 50 < interest ~200/mo, balance grows to cap',
    kind: 'calculate',
    input: {
      debts: [{ id: 'n1', name: 'NegAm', balance: 10000, interestRate: 24, minimumPayment: 50 }],
      extraPayment: 0,
      strategy: 'snowball',
      startDateISO: START_ISO,
    },
  },
  {
    id: 'budget-equals-minimums',
    note: 'extra = 0 — budget exactly the sum of minimums',
    kind: 'calculate',
    input: {
      debts: [
        { id: 'm1', name: 'M1', balance: 4000, interestRate: 8, minimumPayment: 120 },
        { id: 'm2', name: 'M2', balance: 7000, interestRate: 12, minimumPayment: 180 },
      ],
      extraPayment: 0,
      strategy: 'snowball',
      startDateISO: START_ISO,
    },
  },
  {
    id: 'extra-clears-first-immediately',
    note: 'H5 KNOWN-BUG pin: large extra, leftover after priority clear is DROPPED today',
    kind: 'calculate',
    input: {
      debts: [
        { id: 's', name: 'Small', balance: 200, interestRate: 0, minimumPayment: 50 },
        { id: 'l', name: 'Large', balance: 5000, interestRate: 0, minimumPayment: 100 },
      ],
      extraPayment: 1000,
      strategy: 'snowball',
      startDateISO: START_ISO,
    },
  },
  {
    id: 'single-small-extra',
    note: 'Single debt small extra — candidate for AP-15 reference case',
    kind: 'calculate',
    input: {
      debts: [{ id: 'd', name: 'D', balance: 1500, interestRate: 9, minimumPayment: 75 }],
      extraPayment: 25,
      strategy: 'snowball',
      startDateISO: START_ISO,
    },
  },
  {
    id: 'three-debt-reversed-input-order',
    note: 'Sample reversed input order — pins current order-sensitivity',
    kind: 'calculate',
    input: { debts: sample('rev'), extraPayment: 200, strategy: 'snowball', startDateISO: START_ISO },
  },
  {
    id: 'both-strategies-sample',
    note: 'calculateBoth on canonical sample — stores both results',
    kind: 'calculateBoth',
    input: { debts: sample(), extraPayment: 200, strategy: 'snowball', startDateISO: START_ISO },
  },
]
