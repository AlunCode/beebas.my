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
import { monthlyInterestSen, rateToHundredths, toRM, toSen } from './money'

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

/** Internal debt working set — all money in integer sen, rates in hundredths of %. */
type SenDebt = {
  id: string
  name: string
  balanceSen: number
  rateHundredths: number
  minPaymentSen: number
}

function formatMonth(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function addMonths(date: Date, n: number): Date {
  const d = new Date(date)
  d.setMonth(d.getMonth() + n)
  return d
}

function validateNumber(field: string, value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new CalculationInputError(
      field,
      `${field} must be a finite number ≥ 0 (got ${String(value)})`
    )
  }
  return value
}

/**
 * R-21/R-22: validate RM inputs, drop zero-balance debts (with warning),
 * convert to integer-sen working set.
 */
function prepareInput(input: CalculatorInput): {
  senDebts: SenDebt[]
  warnings: CalculationWarning[]
  snapshotDebts: Debt[]
} {
  const extraPayment = validateNumber('extraPayment', input.extraPayment)
  if (input.strategy !== 'snowball' && input.strategy !== 'avalanche') {
    throw new CalculationInputError('strategy', `Unknown strategy: ${String(input.strategy)}`)
  }
  if (!Array.isArray(input.debts)) {
    throw new CalculationInputError('debts', 'debts must be an array')
  }

  const warnings: CalculationWarning[] = []
  const senDebts: SenDebt[] = []
  const snapshotDebts: Debt[] = []

  input.debts.forEach((d, i) => {
    const where = `debts[${i}]`
    if (!d || typeof d !== 'object') {
      throw new CalculationInputError(where, 'Each debt must be an object')
    }
    validateNumber(`${where}.balance`, d.balance)
    validateNumber(`${where}.interestRate`, d.interestRate)
    validateNumber(`${where}.minimumPayment`, d.minimumPayment)

    if (d.balance === 0) {
      warnings.push({
        code: 'ZERO_BALANCE_IGNORED',
        message: `Debt "${d.name || d.id}" has a zero balance and was excluded from the schedule.`,
      })
      return
    }
    senDebts.push({
      id: d.id,
      name: d.name,
      balanceSen: toSen(d.balance),
      rateHundredths: rateToHundredths(d.interestRate),
      minPaymentSen: toSen(d.minimumPayment),
    })
    snapshotDebts.push({ ...d })
  })

  // extraPayment converted once for the simulation
  void extraPayment
  return { senDebts, warnings, snapshotDebts }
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

function sortSenDebts(debts: SenDebt[], strategy: Strategy): SenDebt[] {
  const copy = [...debts]
  if (strategy === 'snowball') {
    copy.sort((a, b) => a.balanceSen - b.balanceSen)
  } else {
    copy.sort((a, b) => b.rateHundredths - a.rateHundredths)
  }
  return copy
}

function runSimulation(
  input: CalculatorInput,
  activeDebts: SenDebt[],
  prepWarnings: CalculationWarning[],
  extraPaymentSen: number,
  referenceInterestSen?: number
): { payoff: PayoffResult; totalInterestSen: number } {
  const { strategy, startDate = new Date() } = input

  let remaining = sortSenDebts(activeDebts, strategy).map(d => ({ ...d }))
  const initialTotalBalanceSen = remaining.reduce((s, d) => s + d.balanceSen, 0)

  const months: MonthlySnapshot[] = []
  const payoffOrder: DebtPayoffEvent[] = []
  let extraPoolSen = extraPaymentSen
  let totalInterestSen = 0
  let totalPaidSen = 0

  for (let month = 1; month <= MAX_MONTHS; month++) {
    if (remaining.length === 0) break

    const date = formatMonth(addMonths(startDate, month))
    const snapshots: DebtPayoffSnapshot[] = []
    let totalBalanceSen = 0
    let totalInterestMonthSen = 0

    let extraLeftSen = extraPoolSen

    for (let i = 0; i < remaining.length; i++) {
      const debt = remaining[i]
      const interestSen = monthlyInterestSen(debt.balanceSen, debt.rateHundredths)
      debt.balanceSen += interestSen

      let paymentSen = Math.min(debt.minPaymentSen, debt.balanceSen)

      if (i === 0 && extraLeftSen > 0) {
        const extraSen = Math.min(extraLeftSen, debt.balanceSen - paymentSen)
        paymentSen += Math.max(extraSen, 0)
        extraLeftSen -= Math.max(extraSen, 0)
      }

      debt.balanceSen = Math.max(debt.balanceSen - paymentSen, 0)

      totalInterestSen += interestSen
      totalPaidSen += paymentSen
      totalBalanceSen += debt.balanceSen
      totalInterestMonthSen += interestSen

      snapshots.push({
        debtId: debt.id,
        name: debt.name,
        balance: toRM(debt.balanceSen),
        interest: toRM(interestSen),
        paid: toRM(paymentSen),
      })
    }

    months.push({
      month,
      date,
      debts: snapshots,
      totalBalance: toRM(totalBalanceSen),
      totalInterestThisMonth: toRM(totalInterestMonthSen),
    })

    const paidOff = remaining.filter(d => d.balanceSen === 0)
    for (const d of paidOff) {
      payoffOrder.push({ debtId: d.id, name: d.name, month, date })
      extraPoolSen += d.minPaymentSen
    }
    remaining = remaining.filter(d => d.balanceSen > 0)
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
    const finalBalanceSen = remaining.reduce((s, d) => s + d.balanceSen, 0)
    if (finalBalanceSen > initialTotalBalanceSen) {
      warnings.push({
        code: 'NEGATIVE_AMORTISATION',
        message:
          'Total balance grew over the horizon — minimum payments appear to be below accruing interest.',
      })
    }
  }

  const totalInterestPaid = toRM(totalInterestSen)
  const payoff: PayoffResult = {
    strategy,
    months,
    debtFreeDate,
    debtFreeMonths,
    totalInterestPaid,
    totalAmountPaid: toRM(totalPaidSen),
    interestSavedVsMinimum: referenceInterestSen !== undefined
      ? toRM(referenceInterestSen - totalInterestSen)
      : 0,
    payoffOrder,
    calculationVersion: CALC_ENGINE_VERSION,
    hitMaxMonths,
    warnings,
    inputSnapshot: buildInputSnapshot(input, input.debts.filter((d) => d.balance > 0)),
    assumptions: [...DEFAULT_ASSUMPTIONS],
  }
  return { payoff, totalInterestSen }
}

export function calculate(input: CalculatorInput): PayoffResult {
  const { senDebts, warnings } = prepareInput(input)
  const extraPaymentSen = toSen(input.extraPayment)
  const baseline = runSimulation({ ...input }, senDebts, warnings, 0)
  return runSimulation(
    { ...input },
    senDebts,
    warnings,
    extraPaymentSen,
    baseline.totalInterestSen
  ).payoff
}

export function calculateBoth(input: Omit<CalculatorInput, 'strategy'>): {
  snowball: PayoffResult
  avalanche: PayoffResult
} {
  const { senDebts, warnings } = prepareInput({ ...input, strategy: 'snowball' })
  const extraPaymentSen = toSen(input.extraPayment)
  const baseline = runSimulation({ ...input, strategy: 'snowball' }, senDebts, warnings, 0)
  const baseInterestSen = baseline.totalInterestSen

  return {
    snowball: runSimulation(
      { ...input, strategy: 'snowball' },
      senDebts,
      warnings,
      extraPaymentSen,
      baseInterestSen
    ).payoff,
    avalanche: runSimulation(
      { ...input, strategy: 'avalanche' },
      senDebts,
      warnings,
      extraPaymentSen,
      baseInterestSen
    ).payoff,
  }
}

