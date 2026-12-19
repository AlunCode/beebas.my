import { useTranslations } from 'next-intl'
import type { milestone_type } from '@/types/database'

/** Badge toast lines shared by debt-list and the record-payment form (R-31). */
export function useMilestoneToasts(): Record<milestone_type, string> {
  const t = useTranslations('DashboardExtra')
  return {
    first_debt_paid: t('toastFirstVictory'),
    halfway_point: t('toastHalfway'),
    all_debts_paid: t('toastDebtFree'),
    streak_3_months: t('toastStreak3'),
    streak_6_months: t('toastStreak6'),
    streak_12_months: t('toastStreak12'),
  }
}