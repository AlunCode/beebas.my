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
    // AP-15: balance asc, then rate desc, then id asc (deterministic)
    copy.sort((a, b) =>
      a.balanceSen - b.balanceSen ||
      b.rateHundredths - a.rateHundredths ||
      a.id.localeCompare(b.id)
    )
  } else {
    // AP-15: rate desc, then balance asc, then id asc (deterministic)
    copy.sort((a, b) =>
      b.rateHundredths - a.rateHundredths ||
      a.balanceSen - b.balanceSen ||
      a.id.localeCompare(b.id)
    )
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
  const monthlyBudgetSen =
    input.monthlyBudget !== undefined ? toSen(validateNumber('monthlyBudget', input.monthlyBudget)) : null

  let remaining = sortSenDebts(activeDebts, strategy).map(d => ({ ...d }))
  const initialTotalBalanceSen = remaining.reduce((s, d) => s + d.balanceSen, 0)
  const warnings: CalculationWarning[] = [...prepWarnings]
  let budgetWarningEmitted = false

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

    // ── R-23 step 1–2: accrue interest and pay minimums on every debt ──
    const minPaidSen: number[] = []
    const interestSenArr: number[] = []
    for (const debt of remaining) {
      const interestSen = monthlyInterestSen(debt.balanceSen, debt.rateHundredths)
      debt.balanceSen += interestSen
      const paymentSen = Math.min(debt.minPaymentSen, debt.balanceSen)
      debt.balanceSen = Math.max(debt.balanceSen - paymentSen, 0)
      minPaidSen.push(paymentSen)
      interestSenArr.push(interestSen)
      totalInterestSen += interestSen
      totalInterestMonthSen += interestSen
    }

    // ── R-23 step 3: compute this month's extra budget ──
    let extraLeftSen: number
    if (monthlyBudgetSen !== null) {
      const sumMinsSen = minPaidSen.reduce((s, v) => s + v, 0)
      if (monthlyBudgetSen < sumMinsSen) {
        if (!budgetWarningEmitted) {
          warnings.push({
            code: 'BUDGET_BELOW_MINIMUMS',
            message:
              'Your stated monthly budget is below your total minimum payments. Payments are scaled proportionally to your budget.',
          })
          budgetWarningEmitted = true
        }
        // R-23 / D-07 option (b): scale each minimum proportionally to fit budget
        // Largest remainder method so total equals budgetSen exactly
        const n = remaining.length
        const baseShares = minPaidSen.map((m) =>
          Number((BigInt(m) * BigInt(monthlyBudgetSen)) / BigInt(sumMinsSen))
        )
        const remainders = minPaidSen.map((m) =>
          Number(BigInt(m) * BigInt(monthlyBudgetSen) % BigInt(sumMinsSen))
        )
        const baseTotal = baseShares.reduce((s, v) => s + v, 0)
        let leftover = monthlyBudgetSen - baseTotal
        const order = [...Array(n).keys()].sort((a, b) => remainders[b] - remainders[a])
        for (let i = 0; i < n && leftover > 0; i++) {
          baseShares[order[i]] += 1
          leftover -= 1
        }
        // Cap each proportional payment at what the debt can pay (balance after interest)
        for (let i = 0; i < n; i++) {
          const payable = remaining[i].balanceSen
          minPaidSen[i] = Math.min(baseShares[i], payable)
        }
        extraLeftSen = 0
      } else {
        extraLeftSen = monthlyBudgetSen - sumMinsSen
      }
    } else {
      extraLeftSen = extraPoolSen
    }

    // ── R-23 steps 4–5: apply extra to priority debt, cascade on clear (H5 fix) ──
    const extraPaidSen: number[] = new Array(remaining.length).fill(0)
    for (let i = 0; i < remaining.length && extraLeftSen > 0; i++) {
      const debt = remaining[i]
      const payableSen = debt.balanceSen
      if (payableSen <= 0) continue
      const applySen = Math.min(extraLeftSen, payableSen)
      debt.balanceSen -= applySen
      extraLeftSen -= applySen
      extraPaidSen[i] = applySen
    }

    // ── Build snapshots: paid = min + extra; interest from accrual phase ──
    for (let i = 0; i < remaining.length; i++) {
      const debt = remaining[i]
      const paidSen = minPaidSen[i] + extraPaidSen[i]
      totalPaidSen += paidSen
      totalBalanceSen += debt.balanceSen
      snapshots.push({
        debtId: debt.id,
        name: debt.name,
        balance: toRM(debt.balanceSen),
        interest: toRM(interestSenArr[i]),
        paid: toRM(paidSen),
      })
    }

    months.push({
      month,
      date,
      debts: snapshots,
      totalBalance: toRM(totalBalanceSen),
      totalInterestThisMonth: toRM(totalInterestMonthSen),
    })

    // ── R-23 step 6: rollover cleared minimums into next month's extra pool ──
    const paidOff = remaining.filter(d => d.balanceSen === 0)
    for (const d of paidOff) {
      payoffOrder.push({ debtId: d.id, name: d.name, month, date })
      if (monthlyBudgetSen === null) {
        extraPoolSen += d.minPaymentSen
      }
    }
    remaining = remaining.filter(d => d.balanceSen > 0)
  }

  const hitMaxMonths = remaining.length > 0
  const debtFreeMonths = months.length
  const debtFreeDate = hitMaxMonths
    ? null
    : (months[debtFreeMonths - 1]?.date ?? formatMonth(startDate))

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
  const priorityReason =
    strategy === 'snowball'
      ? 'Smallest balance first (ties: higher rate, then name) — quick wins to keep you motivated.'
      : 'Highest interest rate first (ties: smaller balance) — saves the most money overall.'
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
    priorityReason,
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

