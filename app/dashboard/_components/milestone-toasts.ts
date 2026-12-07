import type { milestone_type } from '@/types/database'

/** Badge toast lines shared by debt-list and the record-payment form (R-31). */
export const MILESTONE_TOASTS: Record<milestone_type, string> = {
  first_debt_paid:  '🎯 Badge: First Victory!',
  halfway_point:    '⚡ Badge: Halfway There!',
  all_debts_paid:   '🏆 Badge: Debt Free!',
  streak_3_months:  '🔥 Badge: Hot Streak!',
  streak_6_months:  '🌟 Badge: On a Roll!',
  streak_12_months: '👑 Badge: Unstoppable!',
}