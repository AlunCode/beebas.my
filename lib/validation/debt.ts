/**
 * R-18 (AP-14): server-side validation for debt actions.
 *
 * Every money field arrives as a string from FormData and is parsed HERE —
 * no server action may call parseFloat() directly (plan R-18). The accepted
 * form is a PLAIN DECIMAL ("1000.5"): commas ("1,000.50"), exponents
 * ("1e309"), signs ("-1"), "NaN" and empty strings are all rejected —
 * parseFloat would silently truncate or accept several of those.
 *
 * Bounds (AP-14, plan R-18): balance 0–100,000,000 · minimum payment 0–
 * balance · interest rate 0–100% with ≤ 4 decimal places · name 1–80 chars ·
 * category from the debt_type allow-list or a short custom label.
 *
 * TODO(R-22): money representation — keep JS-number parsing at this
 * boundary until R-22 settles the conversion (plan: do not change before
 * R-22).
 */
import { z } from 'zod'

/** Mirrors the `debt_type` DB enum (types/database.ts). */
export const DEBT_TYPE_VALUES = [
  'personal_loan',
  'credit_card',
  'ptptn',
  'car_loan',
  'home_loan',
  'bnpl',
  'aeon_credit',
  'other',
] as const

const MAX_BALANCE = 100_000_000
const MAX_RATE = 100
const MAX_RATE_DP = 4
const MAX_NAME = 80
const MAX_CUSTOM_CATEGORY = 50

/** String → bounded number: plain decimal only, then range (and dp) checks. */
function plainDecimal(opts: { max: number; maxDp?: number; label: string }) {
  return z
    .string()
    .trim()
    .regex(
      /^\d+(\.\d+)?$/,
      `${opts.label} must be a plain number (digits and at most one decimal point)`
    )
    .refine(
      (s) => opts.maxDp === undefined || (s.split('.')[1] ?? '').length <= opts.maxDp,
      `${opts.label} allows at most ${opts.maxDp} decimal places`
    )
    .transform((s) => Number(s))
    .refine(
      (n) => Number.isFinite(n) && n >= 0 && n <= opts.max,
      `${opts.label} must be between 0 and ${opts.max.toLocaleString('en-MY')}`
    )
}

/**
 * R-28 (AP-27): "record payment" — HISTORY ONLY under the D-05 manual
 * balance model: recording a payment never changes debt.balance; the user
 * edits the balance separately (the UI says so).
 */
export const paymentInputSchema = z.object({
  amount: plainDecimal({ max: MAX_BALANCE, label: 'Amount' }).refine(
    (n) => n > 0,
    'Amount must be greater than 0'
  ),
  note: z
    .string()
    .trim()
    .max(200, 'Note must be 200 characters or fewer')
    .optional()
    .transform((s) => (s ? s : null)),
})

export type PaymentInput = z.infer<typeof paymentInputSchema>

export const debtInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Name is required')
      .max(MAX_NAME, `Name must be ${MAX_NAME} characters or fewer`),
    balance: plainDecimal({ max: MAX_BALANCE, label: 'Balance' }),
    interest_rate: plainDecimal({
      max: MAX_RATE,
      maxDp: MAX_RATE_DP,
      label: 'Interest rate',
    }),
    minimum_payment: plainDecimal({ max: MAX_BALANCE, label: 'Minimum payment' }),
    debt_type: z.enum(DEBT_TYPE_VALUES),
    custom_category: z
      .string()
      .trim()
      .max(MAX_CUSTOM_CATEGORY, `Category must be ${MAX_CUSTOM_CATEGORY} characters or fewer`)
      .optional()
      .transform((s) => (s ? s : null)),
  })
  .refine(
    (d) =>
      // When a money field already failed its own validation, do not add a
      // second, misleading cross-field error (field-level issues cover it).
      typeof d.balance !== 'number' ||
      typeof d.minimum_payment !== 'number' ||
      d.minimum_payment <= d.balance,
    {
      message: 'Minimum payment cannot exceed the balance',
      path: ['minimum_payment'],
    }
  )

export type DebtInput = z.infer<typeof debtInputSchema>

export type DebtFieldErrors = Record<string, string>

/**
 * Map a ZodError to the plan R-18 error shape: `{ field: message }`.
 * Unknown/extra keys (e.g. a client-supplied user_id) are stripped by the
 * schema — the owner is always derived from the session (Blueprint §12.5).
 */
export function fieldErrors(err: z.ZodError): DebtFieldErrors {
  const errors: DebtFieldErrors = {}
  for (const issue of err.issues) {
    const key = issue.path.join('.') || '_'
    if (!errors[key]) errors[key] = issue.message
  }
  return errors
}