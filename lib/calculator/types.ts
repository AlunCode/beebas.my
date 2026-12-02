export type Strategy = 'snowball' | 'avalanche'

/** Bump when calculation behaviour changes (R-22 = integer-sen maths; R-23 = cascade). */
export const CALC_ENGINE_VERSION = '1.1.0-r22'

export type WarningCode =
  | 'NEGATIVE_AMORTISATION'
  | 'BUDGET_BELOW_MINIMUMS'
  | 'MAX_MONTHS_REACHED'
  | 'ZERO_BALANCE_IGNORED'

export interface CalculationWarning {
  code: WarningCode
  message: string
}

/** Typed engine input error — names the offending field (R-21). */
export class CalculationInputError extends Error {
  readonly field: string
  constructor(field: string, message: string) {
    super(message)
    this.name = 'CalculationInputError'
    this.field = field
  }
}

export interface Debt {
  id: string
  name: string
  balance: number        // current balance in RM
  interestRate: number   // annual rate, e.g. 18 for 18%
  minimumPayment: number // monthly minimum in RM
}

export interface DebtPayoffSnapshot {
  debtId: string
  name: string
  balance: number    // remaining balance after this month's payment
  interest: number   // interest charged this month
  paid: number       // total amount paid this month (interest + principal)
}

export interface MonthlySnapshot {
  month: number              // 1-indexed months from today
  date: string               // "YYYY-MM"
  debts: DebtPayoffSnapshot[]
  totalBalance: number
  totalInterestThisMonth: number
}

export interface DebtPayoffEvent {
  debtId: string
  name: string
  month: number
  date: string
}

/** Normalised copy of the inputs the engine actually ran with. */
export interface InputSnapshot {
  debts: Debt[]
  extraPayment: number
  strategy: Strategy
  startDateISO: string
}

export interface PayoffResult {
  strategy: Strategy
  months: MonthlySnapshot[]
  /** "YYYY-MM", or null when the 600-month cap was hit (do not render a date). */
  debtFreeDate: string | null
  debtFreeMonths: number      // total months until debt-free (600 if capped)
  totalInterestPaid: number
  totalAmountPaid: number
  interestSavedVsMinimum: number  // vs paying minimums only
  payoffOrder: DebtPayoffEvent[]
  // ── R-21 additive schema ──
  calculationVersion: string
  hitMaxMonths: boolean
  warnings: CalculationWarning[]
  inputSnapshot: InputSnapshot
  assumptions: string[]
}

export interface CalculatorInput {
  debts: Debt[]
  extraPayment: number   // additional monthly payment on top of minimums
  strategy: Strategy
  startDate?: Date       // defaults to today
}

