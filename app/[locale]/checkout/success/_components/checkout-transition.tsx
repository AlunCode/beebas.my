'use client'

import { useEffect, useState } from 'react'
import { BeeMark } from '@/components/bee-mark'
import { Link } from '@/i18n/navigation'
import { useRouter } from 'next/navigation'

/**
 * Client transition after Stripe checkout (R-07 / AP-04 Option A).
 *
 * The server page is read-only — the webhook updates subscription_status.
 * We poll the server component (router.refresh) until the status flips to
 * paid, bounded at MAX_POLLS; then show a timeout message with a support link.
 */
const POLL_MS = 2000
const MAX_POLLS = 15 // 15 × 2s = 30s bounded

export function CheckoutTransition({ status }: { status: 'paid' | 'pending' }) {
  const router = useRouter()
  const [polls, setPolls] = useState(0)
  const timedOut = polls >= MAX_POLLS

  useEffect(() => {
    if (status === 'paid') {
      const timer = setTimeout(() => {
        router.replace('/dashboard?upgraded=true')
      }, 900)
      return () => clearTimeout(timer)
    }

    // pending: re-render the server page until the webhook lands the update
    if (timedOut) return
    const timer = setTimeout(() => {
      setPolls((p) => p + 1)
      router.refresh()
    }, POLL_MS)
    return () => clearTimeout(timer)
  }, [status, polls, timedOut, router])

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center max-w-sm px-4">
        <div className="w-20 h-20 rounded-full bg-[#FFD000] flex items-center justify-center mx-auto mb-6 text-3xl">
          <BeeMark className="h-8 w-8" />
        </div>

        {status === 'paid' ? (
          <>
            <div className="animate-spin rounded-full h-10 w-10 border-3 border-[#FFD000] border-t-transparent mx-auto mb-4" />
            <h2 className="text-xl font-bold text-[#1C1C1C] mb-2">Almost there!</h2>
            <p className="text-sm text-gray-500">Setting up your Pro account…</p>
          </>
        ) : timedOut ? (
          <>
            <h2 className="text-xl font-bold text-[#1C1C1C] mb-2">Still confirming…</h2>
            <p className="text-sm text-gray-500 mb-4">
              Payment confirmation is taking a little longer than usual. Your
              access will unlock automatically — check your dashboard in a moment.
            </p>
            <p className="text-xs text-gray-400 mb-5">
              Need help?{' '}
              <Link href="/contact" className="underline text-[#8B6000] font-medium">
                Contact support
              </Link>
            </p>
            <Link
              href="/dashboard"
              className="inline-block rounded-xl bg-[#1C1C1C] hover:bg-black text-white font-bold text-sm px-6 h-10 leading-10"
            >
              Go to dashboard
            </Link>
          </>
        ) : (
          <>
            <div className="animate-spin rounded-full h-10 w-10 border-3 border-[#FFD000] border-t-transparent mx-auto mb-4" />
            <h2 className="text-xl font-bold text-[#1C1C1C] mb-2">Confirming your payment…</h2>
            <p className="text-sm text-gray-500">
              This usually takes a few seconds. Do not close this tab.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
