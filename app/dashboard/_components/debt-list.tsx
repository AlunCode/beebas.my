'use client'

import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { deleteDebt, markDebtPaid } from '@/app/actions/debts'
import { useToast } from './toast-provider'
import { EditDebtDialog } from './edit-debt-dialog'
import { RecordPaymentForm } from './record-payment-form'
import type { milestone_type } from '@/types/database'

const MILESTONE_TOASTS: Record<milestone_type, string> = {
  first_debt_paid:  '🎯 Badge: First Victory!',
  halfway_point:    '⚡ Badge: Halfway There!',
  all_debts_paid:   '🏆 Badge: Debt Free!',
  streak_3_months:  '🔥 Badge: Hot Streak!',
  streak_6_months:  '🌟 Badge: On a Roll!',
  streak_12_months: '👑 Badge: Unstoppable!',
}
import type { Database } from '@/types/database'

type DebtRow = Database['public']['Tables']['debts']['Row']

const TYPE_LABELS: Record<string, string> = {
  credit_card:   'Credit Card',
  personal_loan: 'Personal Loan',
  ptptn:         'PTPTN',
  car_loan:      'Car Loan',
  home_loan:     'Home Loan',
  bnpl:          'BNPL',
  aeon_credit:   'AEON Credit',
  other:         'Other',
}

function fmt(n: number) {
  return `RM ${n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

interface Props {
  debts: DebtRow[]
  totalCount: number
  isPro: boolean
  currentUserId?: string
}

type ConfirmAction = { id: string; name: string; action: 'delete' | 'paid' }

export function DebtList({ debts, totalCount, isPro, currentUserId }: Props) {
  const [localDebts, setLocalDebts] = useState(debts)
  const [localTotalCount, setLocalTotalCount] = useState(totalCount)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [paying, setPaying] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null)
  const [recording, setRecording] = useState<string | null>(null)
  const { toast } = useToast()

  // Sync local state when server data changes (e.g., after revalidation).
  // Using render-time state adjustment per React docs:
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  const [prevDebts, setPrevDebts] = useState(debts)
  const [prevTotalCount, setPrevTotalCount] = useState(totalCount)
  if (debts !== prevDebts) {
    setPrevDebts(debts)
    setLocalDebts(debts)
  }
  if (totalCount !== prevTotalCount) {
    setPrevTotalCount(totalCount)
    setLocalTotalCount(totalCount)
  }

  async function handleDelete(id: string, name: string) {
    setConfirm(null)
    setDeleting(id)
    const result = await deleteDebt(id)
    setDeleting(null)
    if (result?.error) {
      toast(result.error, 'error')
    } else {
      // Optimistic UI: remove debt immediately so it disappears when the toast shows
      setLocalDebts(prev => prev.filter(d => d.id !== id))
      setLocalTotalCount(prev => Math.max(0, prev - 1))
      toast(`"${name}" removed`)
    }
  }

  async function handleMarkPaid(id: string, name: string) {
    setConfirm(null)
    setPaying(id)
    const result = await markDebtPaid(id)
    setPaying(null)
    if (result?.error) {
      toast(result.error, 'error')
      return
    }
    // Optimistic UI: remove debt immediately so it disappears when the toast shows
    setLocalDebts(prev => prev.filter(d => d.id !== id))
    setLocalTotalCount(prev => Math.max(0, prev - 1))
    toast(`"${name}" paid off! 🎉`)
    result.milestones?.forEach((type, i) => {
      setTimeout(() => toast(MILESTONE_TOASTS[type]), (i + 1) * 700)
    })
  }

  if (localDebts.length === 0) return null

  return (
    <div className="space-y-3">
      {localDebts.map(debt => {
        const isConfirming = confirm?.id === debt.id
        const isDeleting = deleting === debt.id
        const isPaying = paying === debt.id
        const isBusy = isDeleting || isPaying

        return (
          <div
            key={debt.id}
            className="bg-white rounded-2xl border border-gray-100 px-5 py-4 shadow-sm"
          >
            {isConfirming ? (
              /* ── Inline confirmation row ── */
              <div className="flex items-center justify-between gap-4">
                <p className="text-sm font-semibold text-[#1C1C1C]">
                  {confirm.action === 'delete'
                    ? `Delete "${confirm.name}"?`
                    : `Mark "${confirm.name}" as fully paid off?`}
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => setConfirm(null)}
                    className="text-sm text-muted-foreground hover:text-[#1C1C1C] font-medium px-3 py-1.5 rounded-lg hover:bg-gray-100 transition-colors"
                  >
                    Cancel
                  </button>
                  <Button
                    onClick={() =>
                      confirm.action === 'delete'
                        ? handleDelete(confirm.id, confirm.name)
                        : handleMarkPaid(confirm.id, confirm.name)
                    }
                    className={`rounded-xl font-bold border-0 shadow-none text-sm h-8 px-4 ${
                      confirm.action === 'delete'
                        ? 'bg-red-500 hover:bg-red-600 text-white'
                        : 'bg-emerald-500 hover:bg-emerald-600 text-white'
                    }`}
                  >
                    {confirm.action === 'delete' ? 'Yes, delete' : 'Yes, mark paid'}
                  </Button>
                </div>
              </div>
            ) : (
              /* ── Normal row ── */
              <div className="flex items-center justify-between gap-4">
                <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="font-bold text-[#1C1C1C] truncate">{debt.name}</span>
                {currentUserId && (
                  <Badge
                    variant="secondary"
                    className={`text-xs shrink-0 rounded-full ${
                      debt.user_id === currentUserId
                        ? 'bg-blue-100 text-blue-700 border-blue-200'
                        : 'bg-purple-100 text-purple-700 border-purple-200'
                    }`}
                  >
                    {debt.user_id === currentUserId ? 'You' : 'Partner'}
                  </Badge>
                )}
                <Badge
                  variant="secondary"
                  className="text-xs shrink-0 bg-[#FFF8DC] text-[#8B6000] border-[#FFD000]/30 rounded-full"
                >
                  {debt.custom_category ?? TYPE_LABELS[debt.debt_type] ?? 'Other'}
                </Badge>
              </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted-foreground">
                    <span className="font-semibold text-[#1C1C1C]">{fmt(debt.balance)}</span>
                    <span>{debt.interest_rate}% p.a.</span>
                    <span>Min. {fmt(debt.minimum_payment)}/mo</span>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                  {/* Record payment (R-28: history only) */}
                  <button
                    onClick={() => setRecording(debt.id)}
                    disabled={isBusy}
                    className="text-muted-foreground hover:text-[#1C1C1C] transition-colors px-2 sm:px-2.5 py-2 sm:py-1.5 rounded-lg hover:bg-gray-100 text-xs font-bold disabled:opacity-40 min-h-[44px] sm:min-h-0"
                    aria-label="Record a payment"
                  >
                    Payment
                  </button>

                  {/* Mark paid */}
                  <button
                    onClick={() => setConfirm({ id: debt.id, name: debt.name, action: 'paid' })}
                    disabled={isBusy}
                    className="text-emerald-600 hover:text-emerald-700 transition-colors px-2 sm:px-2.5 py-2 sm:py-1.5 rounded-lg hover:bg-emerald-50 text-xs font-bold disabled:opacity-40 flex items-center gap-1.5 min-h-[44px] sm:min-h-0"
                    aria-label="Mark as paid off"
                  >
                    {isPaying ? (
                      <svg className="animate-spin size-3.5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                    Paid off
                  </button>

                  {/* Edit */}
                  <EditDebtDialog debt={debt} isPro={isPro} />

                  {/* Delete */}
                  <button
                    onClick={() => setConfirm({ id: debt.id, name: debt.name, action: 'delete' })}
                    disabled={isBusy}
                    className="text-muted-foreground hover:text-red-500 transition-colors p-2 rounded-lg hover:bg-red-50 disabled:opacity-40 min-h-[44px] min-w-[44px] flex items-center justify-center"
                    aria-label="Delete debt"
                  >
                    {isDeleting ? (
                      <svg className="animate-spin size-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
                        <path d="M10 11v6M14 11v6" />
                        <path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>
            )}
            {recording === debt.id && (
              <RecordPaymentForm
                debtId={debt.id}
                debtName={debt.name}
                onCancel={() => setRecording(null)}
              />
            )}
          </div>
        )
      })}

      {!isPro && localTotalCount <= 3 && (
        <p className="text-xs text-center text-muted-foreground pt-1">
          {localDebts.length}/3 debts used on free plan.{' '}
          {localDebts.length >= 3 && <span className="font-semibold text-[#1C1C1C]">Upgrade for unlimited.</span>}
        </p>
      )}

      {!isPro && localTotalCount > 3 && (
        <div className="rounded-2xl border-2 border-dashed border-[#FFD000]/40 bg-[#FFF8DC]/50 px-5 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xl">🔒</span>
            <div>
              <p className="font-bold text-[#1C1C1C] text-sm">
                {localTotalCount - localDebts.length} more debt{localTotalCount - localDebts.length > 1 ? 's' : ''} hidden
              </p>
              <p className="text-xs text-[#8B6000] mt-0.5">
                Your data is safe — re-subscribe to Pro to see all {localTotalCount} debts.
              </p>
            </div>
          </div>
          <a href="/pricing" className="shrink-0 rounded-xl bg-[#FFD000] hover:bg-[#f0c400] text-[#1C1C1C] font-bold text-sm px-4 h-9 flex items-center transition-colors">
            Resubscribe →
          </a>
        </div>
      )}
    </div>
  )
}
