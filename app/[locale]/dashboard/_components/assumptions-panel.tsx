'use client'

import type { CalculationWarning } from '@/lib/calculator/types'

/**
 * R-24 (AP-18): single source of calculation assumptions on the dashboard.
 * Every estimate figure links here. Copy is English (owner may edit — AP-18);
 * BM labels can be added when localisation lands (R-42).
 */

interface Props {
  assumptions: string[]
  warnings: CalculationWarning[]
}

export function AssumptionsPanel({ assumptions, warnings }: Props) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
        How this estimate is calculated
      </p>

      {warnings.length > 0 && (
        <div className="mb-3 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3">
          <p className="text-xs font-bold text-amber-800 uppercase tracking-wide mb-1.5">
            Warnings
          </p>
          <ul className="space-y-1">
            {warnings.map((w) => (
              <li key={w.code} className="text-xs text-amber-900 leading-relaxed">
                • {w.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <ul className="space-y-1.5">
        {assumptions.map((a) => (
          <li key={a} className="text-xs text-muted-foreground leading-relaxed">
            • {a}
          </li>
        ))}
      </ul>

      <p className="text-[11px] text-muted-foreground/70 mt-3 pt-3 border-t border-gray-100">
        Estimates only — not financial advice. BeeBas does not make payments
        or negotiate with creditors. Verify balances and terms with your
        creditor; their statements take precedence.
      </p>
    </div>
  )
}
