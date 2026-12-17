/**
 * Display-currency helpers for the global site.
 *
 * Stored data is unitless (user numbers) — these helpers only decide how
 * amounts are SHOWN, based on the visitor's locale:
 *   region MY / language ms → MYR ("RM 1,234.50")
 *   everything else         → USD ("$1,234.50")
 */

export type DisplayCurrency = 'MYR' | 'USD'

const SYMBOLS: Record<DisplayCurrency, string> = { MYR: 'RM', USD: '$' }
const LOCALE_BY_CURRENCY: Record<DisplayCurrency, string> = { MYR: 'en-MY', USD: 'en-US' }

/** Map a BCP-47 locale (or Accept-Language value) to the display currency. */
export function currencyForLocale(locale: string | null | undefined): DisplayCurrency {
  if (!locale) return 'USD'
  const raw = locale.trim()
  if (!raw) return 'USD'
  try {
    const parsed = new Intl.Locale(raw)
    if (parsed.language === 'ms' || parsed.region === 'MY') return 'MYR'
    return 'USD'
  } catch {
    // Not a single well-formed tag (e.g. a full Accept-Language list) — scan it.
    const lower = raw.toLowerCase()
    if (lower.includes('-my') || lower.includes('_my') || lower.startsWith('ms')) return 'MYR'
    return 'USD'
  }
}

/**
 * Format an amount for display.
 * - decimals defaults to 2 ("RM 1,234.50")
 * - `{ decimals: 0 }` rounds half-up like the old calculator display helper
 */
export function formatMoney(
  amount: number,
  currency: DisplayCurrency,
  opts?: { decimals?: 0 | 2 }
): string {
  const decimals = opts?.decimals ?? 2
  const locale = LOCALE_BY_CURRENCY[currency]
  const value = decimals === 0 ? Math.round(amount) : amount
  const formatted = value.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
  // MYR convention keeps a space ("RM 19"); USD does not ("$19").
  const separator = currency === 'MYR' ? ' ' : ''
  return `${SYMBOLS[currency]}${separator}${formatted}`
}

/** Parenthesised symbol for input labels, e.g. "Current balance (RM)" / "(USD)". */
export function currencyLabel(currency: DisplayCurrency): string {
  return currency === 'MYR' ? 'RM' : 'USD'
}