import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/types/database'
import { getCurrentLocale } from '@/lib/i18n/locale-server'
import { localizedPath, type Locale } from '@/lib/i18n/path'

type UserRow = Database['public']['Tables']['users']['Row']

export async function getAuthUser(locale?: Locale) {
  const activeLocale = locale ?? (await getCurrentLocale())
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect(localizedPath(activeLocale, '/login'))

  const { data: dbUser } = await supabase
    .from('users')
    .select('*')
    .eq('id', user.id)
    .single()

  if (!dbUser) redirect(localizedPath(activeLocale, '/login'))

  return dbUser as UserRow
}

export function isPro(user: UserRow) {
  const proStatuses = ['pro', 'pro_lifetime', 'planner_monthly', 'planner_annual']
  return proStatuses.includes(user.subscription_status)
}

export function isLifetime(user: UserRow) {
  return user.subscription_status === 'pro_lifetime'
}

export function isPlanner(user: UserRow) {
  return user.role === 'planner' ||
    ['planner_monthly', 'planner_annual'].includes(user.subscription_status)
}