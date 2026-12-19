import { cookies } from 'next/headers'

import { routing } from '@/i18n/routing'

export type Locale = (typeof routing.locales)[number]

export const LOCALE_COOKIE = 'beebas_locale'

export function isLocale(value: string): value is Locale {
  return (routing.locales as readonly string[]).includes(value)
}

export function defaultLocale(): Locale {
  return routing.defaultLocale as Locale
}

/**
 * Build a locale-prefixed path. The default locale (`en`) is unprefixed
 * (`localePrefix: 'as-needed'`), so it returns `path` unchanged.
 */
export function localizedPath(locale: Locale, path: string): string {
  if (locale === routing.defaultLocale) return path
  if (path === '/') return `/${locale}`
  return `/${locale}${path}`
}

/**
 * Make sure an internal path belongs to `locale` (idempotent). Handles paths
 * that already carry a prefix (e.g. `/ms/...` when rendering in `ms`).
 */
export function localizePath(locale: Locale, path: string): string {
  if (locale === routing.defaultLocale) {
    return path.startsWith('/ms/') ? path.slice(3) : path
  }
  if (path === '/') return `/${locale}`
  if (path.startsWith('/ms/')) return path
  if (path.startsWith('/en/')) return `/${locale}${path.slice(4)}`
  return `/${locale}${path}`
}

/** Locale from the cookie set by middleware (used outside [locale]). */
export async function getCurrentLocale(): Promise<Locale> {
  const store = await cookies()
  const value = store.get(LOCALE_COOKIE)?.value
  return value && isLocale(value) ? value : defaultLocale()
}