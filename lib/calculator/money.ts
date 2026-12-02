/**
 * R-22 (AP-16): decimal-safe money helpers.
 * Internal representation: integer sen (RM × 100).
 * Rates: integer hundredths of a percent (18% → 1800).
 * One rounding point: monthly interest posting, half-up.
 * No binary float accumulation — products use BigInt when they could exceed 2^53.
 */

/** Parse an RM amount to integer sen via its decimal string (never `x * 100`). */
export function toSen(value: number | string): number {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new TypeError(`toSen: value must be finite (got ${String(value)})`)
    }
    // String(1.005) === '1.005' (shortest round-trip); String(0.1+0.2) has
    // extra digits but half-up at 2dp still yields the correct sen.
    return parseDecimalToSen(String(value))
  }
  return parseDecimalToSen(value.trim())
}

function parseDecimalToSen(s: string): number {
  const m = s.match(/^(-?)(\d*)(?:\.(\d*))?$/)
  if (!m || (m[2] === '' && (m[3] ?? '') === '')) {
    throw new TypeError(`toSen: not a decimal number: ${JSON.stringify(s)}`)
  }
  const negative = m[1] === '-'
  const whole = m[2] === '' ? '0' : m[2]
  const frac = m[3] ?? ''
  // Half-up at 2 decimal places: look at the 3rd fractional digit onward.
  let sen = Number(whole) * 100
  const firstTwo = (frac + '00').slice(0, 2)
  sen += Number(firstTwo)
  const rest = frac.slice(2)
  if (rest.length > 0 && Number(rest[0]) >= 5) {
    sen += 1
  }
  if (negative && sen !== 0) {
    throw new TypeError(`toSen: negative money not allowed: ${s}`)
  }
  return sen
}

/** Integer sen → RM number (exact 2-dp double for realistic magnitudes). */
export function toRM(sen: number): number {
  return sen / 100
}

/**
 * Monthly interest in sen, half-up.
 * interest = balanceSen × rateHundredths / (100 × 100 × 12)
 *          = balanceSen × rateHundredths / 120000
 * rateHundredths: annual percent × 100 (18% → 1800).
 */
export function monthlyInterestSen(balanceSen: number, rateHundredths: number): number {
  if (rateHundredths === 0 || balanceSen === 0) return 0
  const product = BigInt(balanceSen) * BigInt(rateHundredths)
  const divisor = BigInt(120000)
  const half = divisor / BigInt(2) // half-up for positive values
  return Number((product + half) / divisor)
}

/** Annual rate as integer hundredths of a percent (18 → 1800, 3.5 → 350). */
export function rateToHundredths(annualPercent: number): number {
  return toSen(annualPercent)
}
