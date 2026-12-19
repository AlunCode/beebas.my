import { headers } from 'next/headers'
import { getRequestConfig } from 'next-intl/server'

import { routing } from './routing'
import en from '@/messages/en.json'
import ms from '@/messages/ms.json'

const messagesByLocale = { en, ms }

export default getRequestConfig(async ({ requestLocale }) => {
  const h = await headers()
  const headerLocale = h.get('x-intl-locale')
  const requested = (await requestLocale) ?? (headerLocale === 'ms' ? 'ms' : headerLocale === 'en' ? 'en' : undefined)
  const locale = requested ?? routing.defaultLocale
  return {
    locale,
    messages: messagesByLocale[locale as keyof typeof messagesByLocale] ?? en,
  }
})