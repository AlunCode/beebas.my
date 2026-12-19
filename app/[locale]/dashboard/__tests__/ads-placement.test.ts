/**
 * R-33 — D-04 condition verification (structural checks over source).
 *
 * D-04 chose "keep ads in the authenticated Free dashboard" with conditions:
 * no ad near debt-entry forms or payoff results, Pro never sees ads, clear
 * disclosure labelling, performance budget. These tests pin the first three;
 * the performance budget is recorded in docs/decisions/D-04.md.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

const dashboardPage = read('app/[locale]/dashboard/page.tsx')
const debtForm = read('app/[locale]/dashboard/_components/debt-form.tsx')
const payoffCalculator = read('app/[locale]/dashboard/_components/payoff-calculator.tsx')
const adBanner = read('app/[locale]/dashboard/_components/ad-banner.tsx')
const publicAdBanner = read('app/_components/public-ad-banner.tsx')

describe('D-04 conditions (R-33): ad placement', () => {
  it('no ad inside the debt-entry form', () => {
    expect(debtForm).not.toContain('AdBanner')
    expect(debtForm).not.toContain('adsbygoogle')
  })

  it('no ad inside the payoff calculator / results block', () => {
    expect(payoffCalculator).not.toContain('AdBanner')
    expect(payoffCalculator).not.toContain('adsbygoogle')
  })

  it('every dashboard AdBanner slot is gated behind !pro (Pro sees no ads)', () => {
    const lines = dashboardPage.split('\n')
    const usageLines = lines
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => line.includes('<AdBanner'))
    expect(usageLines.length).toBeGreaterThan(0)
    for (const { index } of usageLines) {
      const context = lines.slice(Math.max(0, index - 3), index + 1).join('\n')
      expect(context, `AdBanner at line ${index + 1} must be gated by !pro`).toContain('!pro &&')
    }
  })

  it('only the mid and bottom slots exist in the dashboard', () => {
    const slots = [...dashboardPage.matchAll(/<AdBanner\s+slot="(\w+)"/g)].map((m) => m[1])
    expect(slots.sort()).toEqual(['bottom', 'mid'])
  })

  it('both ad components carry the "Ad" disclosure label', () => {
    expect(adBanner).toMatch(/>[\s]*Ad[\s]*</)
    expect(publicAdBanner).toMatch(/>[\s]*Ad[\s]*</)
  })

  it('ad links/units are marked sponsored', () => {
    expect(adBanner).toContain('sponsored')
    expect(publicAdBanner.toLowerCase()).toContain('sponsored')
  })
})