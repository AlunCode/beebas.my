/**
 * Display-currency helpers (global site): locale decides HOW amounts are
 * DISPLAYED only — stored data stays unitless numbers (no migration).
 *   region MY / language ms → MYR ("RM 1,234.50")
 *   everything else         → USD ("$1,234.50")
 */
import { describe, it, expect } from 'vitest'
import { currencyForLocale, formatMoney } from '../display'

describe('currencyForLocale', () => {
  it('maps Malaysian/Malay locales to MYR', () => {
    expect(currencyForLocale('ms-MY')).toBe('MYR')
    expect(currencyForLocale('en-MY')).toBe('MYR')
    expect(currencyForLocale('ms')).toBe('MYR')
    expect(currencyForLocale('en_MY')).toBe('MYR')
  })

  it('maps everything else to USD', () => {
    expect(currencyForLocale('en-US')).toBe('USD')
    expect(currencyForLocale('en-GB')).toBe('USD')
    expect(currencyForLocale('zh-CN')).toBe('USD')
    expect(currencyForLocale('id-ID')).toBe('USD')
    expect(currencyForLocale('')).toBe('USD')
    expect(currencyForLocale(null)).toBe('USD')
    expect(currencyForLocale(undefined)).toBe('USD')
    expect(currencyForLocale('not a locale !!')).toBe('USD')
  })
})

describe('formatMoney', () => {
  it('formats MYR with the RM symbol and thousands separators (2dp default)', () => {
    expect(formatMoney(1234.5, 'MYR')).toBe('RM 1,234.50')
    expect(formatMoney(19, 'MYR')).toBe('RM 19.00')
    expect(formatMoney(0, 'MYR')).toBe('RM 0.00')
  })

  it('formats USD with the $ symbol and thousands separators', () => {
    expect(formatMoney(1234.5, 'USD')).toBe('$1,234.50')
    expect(formatMoney(19, 'USD')).toBe('$19.00')
  })

  it('supports 0-decimal display (rounded half-up like the old calc helper)', () => {
    expect(formatMoney(1234.4, 'MYR', { decimals: 0 })).toBe('RM 1,234')
    expect(formatMoney(1234.5, 'USD', { decimals: 0 })).toBe('$1,235')
  })
})