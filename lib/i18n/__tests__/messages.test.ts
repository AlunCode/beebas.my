/**
 * R-42: en/ms message catalogs must stay in sync — same keys, no empty
 * Malay values. next-intl falls back silently otherwise, which would ship
 * English strings inside the Malay UI without any test catching it.
 */
import { describe, it, expect } from 'vitest'
import en from '@/messages/en.json'
import ms from '@/messages/ms.json'

function flatten(value: Record<string, unknown>, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, val] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (val && typeof val === 'object') {
      Object.assign(out, flatten(val as Record<string, unknown>, path))
    } else {
      out[path] = String(val)
    }
  }
  return out
}

const enFlat = flatten(en)
const msFlat = flatten(ms)

describe('R-42 message catalogs', () => {
  it('have identical keys', () => {
    expect(Object.keys(msFlat).sort()).toEqual(Object.keys(enFlat).sort())
  })

  it('have no empty Malay values', () => {
    for (const [key, value] of Object.entries(msFlat)) {
      expect(value.trim().length, key).toBeGreaterThan(0)
    }
  })

  it('spot-check translated auth and dashboard strings', () => {
    expect(ms.AuthLogin.title).toBe('Selamat kembali')
    expect(ms.Dashboard.heading).toBe('Hutang Anda')
    expect(ms.DebtList.you).toBe('Anda')
  })
})