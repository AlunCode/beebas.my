'use client'

import { createContext, useContext } from 'react'
import type { DisplayCurrency } from '@/lib/currency/display'

/**
 * Display-currency context. The root layout computes the value once from the
 * request's Accept-Language (server side), so server and client render the
 * same currency — no hydration mismatch. Consumers call useDisplayCurrency().
 */
const CurrencyContext = createContext<DisplayCurrency>('USD')

export function CurrencyProvider({
  currency,
  children,
}: {
  currency: DisplayCurrency
  children: React.ReactNode
}) {
  return <CurrencyContext.Provider value={currency}>{children}</CurrencyContext.Provider>
}

export function useDisplayCurrency(): DisplayCurrency {
  return useContext(CurrencyContext)
}