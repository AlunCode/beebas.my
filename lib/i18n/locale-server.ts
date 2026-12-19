import { cookies } from 'next/headers'

import { LOCALE_COOKIE, defaultLocale, isLocale, type Locale } from './path'

/** Locale from the cookie set by middleware (server-only; safe outside [locale]). */
export async function getCurrentLocale(): Promise<Locale> {
  const store = await cookies()
  const value = store.get(LOCALE_COOKIE)?.value
  return value && isLocale(value) ? value : defaultLocale()
}