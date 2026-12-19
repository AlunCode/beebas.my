'use client'

import { useState, useTransition } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { BeeMark } from '@/components/bee-mark'
import { Link } from '@/i18n/navigation'
import { localizedPath, type Locale } from '@/lib/i18n/path'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { leaveCouple, sendCoupleInvite, revokeInvite } from '@/app/actions/couple'
import { useToast } from './toast-provider'
import { Input } from '@/components/ui/input'

interface Props {
  isPro: boolean
  partnerId: string | null
  partnerEmail: string | null
  existingCode: string | null
  hasPendingInvite: boolean
  origin: string
}

export function CoupleModeCard({ isPro, partnerId, partnerEmail, existingCode, hasPendingInvite, origin }: Props) {
  const linked = !!partnerId
  const router = useRouter()
  const t = useTranslations('DashboardExtra')
  const locale = useLocale() as Locale
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [copied, setCopied] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const { toast } = useToast()

  const inviteUrl = existingCode && origin ? `${origin}${localizedPath(locale, `/invite/${existingCode}`)}` : null

  function handleSendEmail() {
    setError(null)
    const email = inviteEmail.trim()
    if (!email) {
      setError(t('coupleInviteEmailError'))
      return
    }
    startTransition(async () => {
      const result = await sendCoupleInvite(email)
      if (result.error) {
        setError(result.error)
      } else {
        setInviteEmail('')
        router.refresh()
        toast(t('coupleInviteSent'))
      }
    })
  }

  function handleLeave() {
    setError(null)
    startTransition(async () => {
      const result = await leaveCouple()
      if (result.error) {
        setError(result.error)
      } else {
        setConfirmLeave(false)
        toast(t('coupleLeft'))
      }
    })
  }

  // R-16 (Blueprint §8.1): revoke the pending invite link.
  function handleRevoke() {
    setError(null)
    startTransition(async () => {
      const result = await revokeInvite()
      if (result.error) {
        setError(result.error)
      } else {
        router.refresh()
        toast(t('coupleInviteRevoked'))
      }
    })
  }

  function copyLink() {
    if (!inviteUrl) return
    navigator.clipboard.writeText(inviteUrl)
    setCopied(true)
    toast(t('coupleInviteCopied'))
    setTimeout(() => setCopied(false), 2000)
  }

  if (!isPro) {
    return (
      <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-[#FFF8DC] flex items-center justify-center shrink-0 text-lg">👫</div>
          <div>
            <p className="font-bold text-[#1C1C1C]">{t('coupleTitle')}</p>
            <p className="text-sm text-muted-foreground mt-0.5">
              {t('coupleProDesc')}
            </p>
          </div>
        </div>
        <Link href="/pricing" className="shrink-0 rounded-xl bg-[#FFD000] hover:bg-[#f0c400] text-[#1C1C1C] font-bold border-0 shadow-none text-sm h-9 px-4">
            {t('coupleUpgrade')}
          </Link>
      </div>
    )
  }

  return (
    <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-[#FFF8DC] flex items-center justify-center text-base">👫</div>
          <p className="font-bold text-[#1C1C1C]">{t('coupleTitle')}</p>
        </div>
        {linked && (
          <span className="inline-flex items-center gap-1.5 text-xs bg-emerald-50 text-emerald-700 font-bold px-3 py-1.5 rounded-full border border-emerald-100">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            {t('coupleConnected')}
          </span>
        )}
      </div>

      {/* Error message */}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</div>
      )}

      {/* LINKED STATE */}
      {linked ? (
        <div className="space-y-5">
          {/* Partner connection visual */}
          <div className="rounded-2xl bg-gradient-to-b from-emerald-50/60 to-white border border-emerald-100/60 p-5">
            <div className="flex items-center justify-center gap-3">
              {/* Current user */}
              <div className="flex flex-col items-center gap-2">
                <div className="w-14 h-14 rounded-full bg-[#1C1C1C] flex items-center justify-center text-xl shadow-sm ring-4 ring-white">
                  <BeeMark className="h-5 w-5" />
                </div>
                <span className="text-xs font-semibold text-[#1C1C1C]">{t('coupleYou')}</span>
              </div>

              {/* Connection line */}
              <div className="flex flex-col items-center gap-1 px-2">
                <div className="flex items-center gap-1">
                  <span className="h-0.5 w-4 bg-emerald-300 rounded-full"></span>
                  <span className="h-0.5 w-5 bg-emerald-400 rounded-full"></span>
                  <span className="h-0.5 w-4 bg-emerald-300 rounded-full"></span>
                </div>
                <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-600">{t('coupleLinked')}</span>
              </div>

              {/* Partner */}
              <div className="flex flex-col items-center gap-2">
                <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center text-xl shadow-sm ring-4 ring-white">
                  👤
                </div>
                <span className="text-xs font-semibold text-[#1C1C1C]">{t('couplePartner')}</span>
              </div>
            </div>
          </div>

          {/* Partner details */}
          <div className="text-center space-y-1">
            <p className="text-sm font-semibold text-[#1C1C1C] truncate max-w-[260px] mx-auto" title={partnerEmail ?? undefined}>
              {partnerEmail}
            </p>
            <p className="text-xs text-muted-foreground">
              {t('coupleDesc')}
            </p>
          </div>

          {/* Leave action */}
          {confirmLeave ? (
            <div className="rounded-xl border border-red-100 bg-red-50 p-4 space-y-3 animate-in fade-in slide-in-from-top-1 duration-200">
              <div className="text-center space-y-0.5">
                <p className="text-sm font-semibold text-red-700">{t('coupleLeaveQuestion')}</p>
                <p className="text-xs text-red-600/80">
                  {t('coupleLeaveWarning')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => setConfirmLeave(false)}
                  disabled={pending}
                  className="flex-1 rounded-xl text-xs font-semibold h-9 border-gray-200"
                >
                  {t('cancel')}
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleLeave}
                  disabled={pending}
                  className="flex-1 rounded-xl text-xs font-bold h-9"
                >
                  {pending ? t('coupleLeavePending') : t('coupleYesLeave')}
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="outline"
              onClick={() => setConfirmLeave(true)}
              className="w-full rounded-xl border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 font-semibold h-10 text-sm"
            >
              {t('coupleLeave')}
            </Button>
          )}
        </div>
      ) : (
        /* INITIAL / NO INVITE STATE */
        <div className="space-y-4">
          {hasPendingInvite && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-xs font-medium text-amber-800">
                {t('couplePendingInvite')}
              </p>
              <Button
                variant="outline"
                onClick={handleRevoke}
                disabled={pending}
                className="shrink-0 rounded-lg border-amber-300 text-amber-700 hover:bg-amber-100 hover:text-amber-800 font-semibold h-8 text-xs px-3"
              >
                {pending ? t('coupleRevoking') : t('coupleRevoke')}
              </Button>
            </div>
          )}
          <div className="rounded-2xl bg-[#FFF8DC]/40 border border-[#FFD000]/20 p-4">
            <p className="text-sm text-[#8B6000] leading-relaxed">
              {t('coupleInviteDesc')}
            </p>
          </div>

          {existingCode && inviteUrl && (
            <div className="flex items-center gap-2 rounded-xl bg-white/70 border border-[#FFD000]/30 px-3 py-2">
              <input
                readOnly
                value={inviteUrl}
                aria-label={t('coupleInviteCopied')}
                className="flex-1 min-w-0 bg-transparent text-xs text-[#1C1C1C] truncate focus:outline-none"
              />
              <button
                type="button"
                onClick={copyLink}
                className="shrink-0 rounded-lg bg-[#1C1C1C] text-white text-xs font-bold px-2.5 py-1.5"
              >
                {copied ? t('coupleCopied') : t('coupleInviteCopied')}
              </button>
            </div>
          )}

          {/* Email form — primary action */}
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              type="email"
              placeholder={t('coupleEmailPlaceholder')}
              value={inviteEmail}
              onChange={e => setInviteEmail(e.target.value)}
              disabled={pending}
              className="flex-1 h-10 rounded-xl border-gray-200 focus:border-[#FFD000] focus:ring-[#FFD000]/30 text-sm"
            />
            <Button
              onClick={handleSendEmail}
              disabled={pending}
              className="shrink-0 rounded-xl bg-[#1C1C1C] hover:bg-black text-white font-bold border-0 shadow-none text-sm h-10 px-5"
            >
              {pending ? t('coupleSending') : t('coupleSendInvite')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
