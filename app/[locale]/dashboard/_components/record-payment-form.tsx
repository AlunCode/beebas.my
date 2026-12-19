'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { recordPayment } from '@/app/actions/debts'
import { useToast } from './toast-provider'
import { useMilestoneToasts } from './milestone-toasts'
import { useDisplayCurrency } from '@/components/currency-provider'
import { currencyLabel } from '@/lib/currency/display'

/**
 * R-28 (AP-27): minimal "record payment" — HISTORY ONLY (D-05 manual
 * balance model): appends a payments row; the balance is edited separately
 * via the Edit dialog. Renders as an inline panel inside the debt card.
 */
export function RecordPaymentForm({
  debtId,
  debtName,
  onCancel,
}: {
  debtId: string
  debtName: string
  onCancel: () => void
}) {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [pending, startTransition] = useTransition()
  const { toast } = useToast()
  const t = useTranslations('DashboardExtra')
  const currency = useDisplayCurrency()
  const milestoneToasts = useMilestoneToasts()

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const value = amount
    const noteValue = note
    startTransition(async () => {
      const result = await recordPayment(debtId, { amount: value, note: noteValue || undefined })
      if (result?.error) {
        toast(result.error, 'error')
        return
      }
      toast(t('paymentRecorded', { debt: debtName }))
      // D-15 / R-31: streak badges may have been earned by this payment.
      result.milestones?.forEach((type, i) => {
        setTimeout(() => toast(milestoneToasts[type]), (i + 1) * 700)
      })
      setAmount('')
      setNote('')
      onCancel()
    })
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 border-t border-gray-100 pt-3 space-y-2">
      <p className="text-xs text-muted-foreground">
        {t('paymentIntro', { debt: debtName })}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={t('paymentAmountPlaceholder', { currency: currencyLabel(currency) })}
          aria-label={t('paymentAmountLabel')}
          className="h-9 w-32 rounded-lg border border-gray-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
        />
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t('paymentNotePlaceholder')}
          aria-label={t('paymentNoteLabel')}
          maxLength={200}
          className="h-9 flex-1 min-w-[160px] rounded-lg border border-gray-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
        />
        <Button
          type="submit"
          disabled={pending}
          className="h-9 rounded-xl bg-[#1C1C1C] hover:bg-black text-white font-bold border-0 shadow-none text-sm px-4"
        >
          {pending ? t('paymentSaving') : t('paymentSave')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onCancel}
          disabled={pending}
          className="h-9 rounded-xl text-sm font-medium"
        >
{t('paymentCancel')}
        </Button>
      </div>
    </form>
  )
}