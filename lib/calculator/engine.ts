import type {
  CalculatorInput,
  CalculationWarning,
  Debt,
  DebtPayoffEvent,
  DebtPayoffSnapshot,
  InputSnapshot,
  MonthlySnapshot,
  PayoffResult,
  Strategy,
} from './types'
import { CALC_ENGINE_VERSION, CalculationInputError } from './types'

const MAX_MONTHS = 600 // 50-year safety cap

/** Blueprint §6.3 / D-06: generic approximation only — shown in UI (R-24). */
const DEFAULT_ASSUMPTIONS: string[] = [
  'Monthly interest is estimated as balance × annual rate ÷ 12 (generic approximation for all debt types).',
  'Minimum payments are applied before extra payments.',
  'Snowball orders debts by smallest balance; avalanche by highest interest rate.',
  "A cleared debt's minimum rolls into the following months' extra pool.",
  'Results are estimates — actual creditor statements and settlement amounts take precedence.',
  'BeeBas does not make payments and does not provide regulated financial advice.',
]

function formatMonth(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function addMonths(date: Date, n: number): Date {
  const d = new Date(date)
  d.setMonth(d.getMonth() + n)
  return d
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/**
 * R-21: validate inputs and drop zero-balance debts (with warning).
 * Throws CalculationInputError naming the offending field.
 */
function prepareInput(input: CalculatorInput): {
  debts: Debt[]
  warnings: CalculationWarning[]
} {
  const { extraPayment, strategy } = input

  if (typeof extraPayment !== 'number' || !Number.isFinite(extraPayment) || extraPayment < 0) {
    throw new CalculationInputError(
      'extraPayment',
      `extraPayment must be a finite number ≥ 0 (got ${String(extraPayment)})`
    )
  }
  if (strategy !== 'snowball' && strategy !== 'avalanche') {
    throw new CalculationInputError('strategy', `Unknown strategy: ${String(strategy)}`)
  }
  if (!Array.isArray(input.debts)) {
    throw new CalculationInputError('debts', 'debts must be an array')
  }

  const warnings: CalculationWarning[] = []
  const debts: Debt[] = []

  input.debts.forEach((d, i) => {
    const where = `debts[${i}]`
    if (!d || typeof d !== 'object') {
      throw new CalculationInputError(where, 'Each debt must be an object')
    }
    const fields: [string, number][] = [
      ['balance', d.balance],
      ['interestRate', d.interestRate],
      ['minimumPayment', d.minimumPayment],
    ]
    for (const [name, value] of fields) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
        throw new CalculationInputError(
          `${where}.${name}`,
          `${where}.${name} must be a finite number ≥ 0 (got ${String(value)})`
        )
      }
    }
    if (d.balance === 0) {
      warnings.push({
        code: 'ZERO_BALANCE_IGNORED',
        message: `Debt "${d.name || d.id}" has a zero balance and was excluded from the schedule.`,
      })
      return
    }
    debts.push({ ...d })
  })

  return { debts, warnings }
}

function buildInputSnapshot(input: CalculatorInput, debts: Debt[]): InputSnapshot {
  const startDate = input.startDate ?? new Date()
  return {
    debts: debts.map((d) => ({ ...d })),
    extraPayment: input.extraPayment,
    strategy: input.strategy,
    startDateISO: startDate.toISOString(),
  }
}

function sortDebts(debts: Debt[], strategy: Strategy): Debt[] {
  const copy = [...debts]
  if (strategy === 'snowball') {
    copy.sort((a, b) => a.balance - b.balance)
  } else {
    copy.sort((a, b) => b.interestRate - a.interestRate)
  }
  return copy
}

function runSimulation(
  input: CalculatorInput,
  activeDebts: Debt[],
  prepWarnings: CalculationWarning[],
  referenceInterest?: number
): PayoffResult {
  const { strategy, extraPayment, startDate = new Date() } = input

  let remaining = sortDebts(activeDebts, strategy).map(d => ({ ...d, balance: d.balance }))
  const initialTotalBalance = round2(remaining.reduce((s, d) => s + d.balance, 0))

  const months: MonthlySnapshot[] = []
  const payoffOrder: DebtPayoffEvent[] = []
  let extraPool = extraPayment
  let totalInterestPaid = 0
  let totalAmountPaid = 0

  for (let month = 1; month <= MAX_MONTHS; month++) {
    if (remaining.length === 0) break

    const date = formatMonth(addMonths(startDate, month))
    const snapshots: DebtPayoffSnapshot[] = []
    let totalBalanceThisMonth = 0
    let totalInterestThisMonth = 0

    let extraLeft = extraPool

    for (let i = 0; i < remaining.length; i++) {
      const debt = remaining[i]
      const monthlyRate = debt.interestRate / 100 / 12
      const interest = round2(debt.balance * monthlyRate)
      debt.balance = round2(debt.balance + interest)

      let payment = Math.min(debt.minimumPayment, debt.balance)

      if (i === 0 && extraLeft > 0) {
        const extra = Math.min(extraLeft, debt.balance - payment)
        payment = round2(payment + Math.max(extra, 0))
        extraLeft = round2(extraLeft - Math.max(extra, 0))
      }

      debt.balance = round2(Math.max(debt.balance - payment, 0))

      totalInterestPaid = round2(totalInterestPaid + interest)
      totalAmountPaid = round2(totalAmountPaid + payment)
      totalBalanceThisMonth = round2(totalBalanceThisMonth + debt.balance)
      totalInterestThisMonth = round2(totalInterestThisMonth + interest)

      snapshots.push({
        debtId: debt.id,
        name: debt.name,
        balance: debt.balance,
        interest,
        paid: payment,
      })
    }

    months.push({
      month,
      date,
      debts: snapshots,
      totalBalance: totalBalanceThisMonth,
      totalInterestThisMonth,
    })

    const paidOff = remaining.filter(d => d.balance === 0)
    for (const d of paidOff) {
      payoffOrder.push({ debtId: d.id, name: d.name, month, date })
      extraPool = round2(extraPool + d.minimumPayment)
    }
    remaining = remaining.filter(d => d.balance > 0)
  }

  const hitMaxMonths = remaining.length > 0
  const debtFreeMonths = months.length
  const debtFreeDate = hitMaxMonths
    ? null
    : (months[debtFreeMonths - 1]?.date ?? formatMonth(startDate))

  const warnings: CalculationWarning[] = [...prepWarnings]
  if (hitMaxMonths) {
    warnings.push({
      code: 'MAX_MONTHS_REACHED',
      message: `Simulation stopped at the ${MAX_MONTHS}-month safety cap; debts remain outstanding.`,
    })
    const finalTotal = months[months.length - 1]?.totalBalance ?? 0
    if (finalTotal > initialTotalBalance) {
      warnings.push({
        code: 'NEGATIVE_AMORTISATION',
        message:
          'Total balance grew over the horizon — minimum payments appear to be below accruing interest.',
      })
    }
  }

  return {
    strategy,
    months,
    debtFreeDate,
    debtFreeMonths,
    totalInterestPaid,
    totalAmountPaid,
    interestSavedVsMinimum: referenceInterest !== undefined
      ? round2(referenceInterest - totalInterestPaid)
      : 0,
    payoffOrder,
    calculationVersion: CALC_ENGINE_VERSION,
    hitMaxMonths,
    warnings,
    inputSnapshot: buildInputSnapshot(input, activeDebts),
    assumptions: [...DEFAULT_ASSUMPTIONS],
  }
}

export function calculate(input: CalculatorInput): PayoffResult {
  const { debts, warnings } = prepareInput(input)
  const minimumOnly = runSimulation({ ...input, debts, extraPayment: 0 }, debts, warnings)
  return runSimulation({ ...input, debts }, debts, warnings, minimumOnly.totalInterestPaid)
}

export function calculateBoth(input: Omit<CalculatorInput, 'strategy'>): {
  snowball: PayoffResult
  avalanche: PayoffResult
} {
  const { debts, warnings } = prepareInput({ ...input, strategy: 'snowball' })
  const minimumOnly = runSimulation(
    { ...input, strategy: 'snowball', debts, extraPayment: 0 },
    debts,
    warnings
  )
  const baseInterest = minimumOnly.totalInterestPaid

  return {
    snowball: runSimulation({ ...input, strategy: 'snowball', debts }, debts, warnings, baseInterest),
    avalanche: runSimulation({ ...input, strategy: 'avalanche', debts }, debts, warnings, baseInterest),
  }
}

