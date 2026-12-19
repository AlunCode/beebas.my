import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { BeeMark } from '@/components/bee-mark'
import { LocaleSwitcher } from '@/components/ui/locale-switcher'
import { headers } from 'next/headers'
import { LinkButton } from '@/components/ui/link-button'
import { getAuthUser, isPro } from '@/lib/auth/get-user'
import { createClient } from '@/lib/supabase/server'
import { LogoutButton } from './_components/logout-button'
import { DebtForm } from './_components/debt-form'
import { DebtList } from './_components/debt-list'
import { PayoffCalculator } from './_components/payoff-calculator'
import { BillingPortalButton } from '@/app/[locale]/pricing/_components/billing-portal-button'
import { AdBanner } from './_components/ad-banner'
import { ToastProvider } from './_components/toast-provider'
import { CoupleModeCard } from './_components/couple-mode'
import { DigestSettings } from './_components/digest-settings'
import { MilestoneBadges } from './_components/milestone-badges'
import { OnboardingSteps } from './_components/onboarding-steps'
import { balanceFreshness, daysSince, formatMytDate } from '@/lib/dashboard/freshness'
import type { Locale } from '@/lib/i18n/path'

export default async function DashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ upgraded?: string; coupled?: string; subscription?: string }>
}) {
  const { locale: localeParam } = await params
  const locale = localeParam as Locale
  const t = await getTranslations('Dashboard')
  const user = await getAuthUser(locale)
  const pro = isPro(user)
  const search = await searchParams
  const justUpgraded = search.upgraded === 'true'
  const justCoupled = search.coupled === 'true'
  const justCancelled = search.subscription === 'cancelled'

  const headersList = await headers()
  const origin = `${headersList.get('x-forwarded-proto') ?? 'https'}://${headersList.get('host') ?? 'beebas.my'}`

  const supabase = await createClient()

  // Fetch partner email when in couple mode (R-14/AP-11: id+email only,
  // via the get_partner_profile() RPC — the partner users-row policy is gone)
  let partnerEmail: string | null = null
  if (user.partner_id) {
    const { data: partnerRows } = await supabase.rpc('get_partner_profile')
    partnerEmail = partnerRows?.[0]?.email ?? null
  }

  // R-16: is there a pending invite to revoke? (inviter's own rows only —
  // RLS on the view restricts to auth.uid() = inviter_id.)
  let hasPendingInvite = false
  if (!user.partner_id) {
    const { data: pending } = await supabase
      .from('couple_invites_public')
      .select('id')
      .is('consumed_at', null)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .limit(1)
    hasPendingInvite = (pending?.length ?? 0) > 0
  }

  // Fetch debts for current user + partner (if linked) and earned milestones in parallel.
  // R-16 (owner 2026-12-04): milestones are shared with the partner too.
  const userIds = user.partner_id ? [user.id, user.partner_id] : [user.id]
  const [{ data: debts }, { data: milestones }] = await Promise.all([
    supabase.from('debts').select('*').in('user_id', userIds).is('archived_at', null).order('created_at', { ascending: true }),
    supabase.from('milestones').select('type').in('user_id', userIds),
  ])

  const debtList = debts ?? []
  const visibleDebts = pro ? debtList : debtList.slice(0, 3)
  const earnedMilestones = (milestones ?? []).map(m => m.type)

  // R-29 (Blueprint §5.3): most recent balance change across the shared
  // ACTIVE debt list (the debts_updated_at trigger bumps this on every
  // edit/archive). Payments never change balances (D-05 manual model),
  // so they are deliberately not counted.
  const lastBalanceChange = debtList.reduce<string | null>(
    (latest, d) => (latest === null || d.updated_at > latest ? d.updated_at : latest),
    null
  )
  const freshness = balanceFreshness(lastBalanceChange, new Date())
  const freshnessDays = lastBalanceChange ? daysSince(lastBalanceChange, new Date()) : 0
  const freshnessDate = lastBalanceChange ? formatMytDate(lastBalanceChange) : ''

  const planLabel = !pro
    ? debtList.length <= 3
      ? t('planFreeUsed', { count: debtList.length })
      : t('planFree')
    : user.partner_id
      ? t('planCouple')
      : t('planPro')

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Navbar */}
      <nav className="bg-[#1C1C1C] px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#FFD000] flex items-center justify-center text-base"><BeeMark className="h-4 w-4" /></div>
          <span className="text-[#FFD000] font-bold text-lg tracking-tight">Beebas</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-white/40 hidden sm:block">{user.email}</span>
          {pro ? (
            <span className="text-xs bg-[#FFD000] text-[#1C1C1C] font-bold px-2.5 py-1 rounded-full">{t('proBadge')}</span>
          ) : (
            <Link href="/pricing" className="text-xs bg-white/10 text-white/60 font-medium px-2.5 py-1 rounded-full hover:bg-white/20 transition-colors cursor-pointer">
              {t('navbarUpgrade')}
            </Link>
          )}
          {pro && <BillingPortalButton />}
          <LogoutButton />
          <LocaleSwitcher tone="dark" />
        </div>
      </nav>

      <ToastProvider>
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Upgrade success banner */}
        {justUpgraded && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-5 py-4 flex items-center gap-3">
            <span className="text-2xl">🎉</span>
            <div>
              <p className="font-bold text-emerald-800">{t('bannerUpgradedTitle')}</p>
              <p className="text-sm text-emerald-700">{t('bannerUpgradedText')}</p>
            </div>
          </div>
        )}

        {/* Couple mode linked banner */}
        {justCoupled && user.partner_id && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-5 py-4 flex items-center gap-3">
            <span className="text-2xl">👫</span>
            <div>
              <p className="font-bold text-emerald-800">{t('bannerCoupledTitle')}</p>
              <p className="text-sm text-emerald-700">{t('bannerCoupledText')}</p>
            </div>
          </div>
        )}

        {/* Cancellation notice */}
        {justCancelled && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-4 flex items-start gap-3">
            <span className="text-2xl">⏳</span>
            <div className="flex-1">
              <p className="font-bold text-amber-800">{t('bannerCancelledTitle')}</p>
              <p className="text-sm text-amber-700 mt-1">{t('bannerCancelledText')}</p>
              <p className="text-xs text-amber-600 mt-2">{t('bannerCancelledHint')}</p>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1C1C1C]">{t('heading')}</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {debtList.length === 0
                ? t('emptyText')
                : t('debtCount', { count: debtList.length, plan: planLabel })}
            </p>
            {freshness && (
              <p className={`text-xs mt-1 ${freshness.stale ? 'text-amber-600 font-semibold' : 'text-muted-foreground'}`}>
                {freshness.stale
                  ? t('freshnessStale', { date: freshnessDate, days: freshnessDays })
                  : t('freshness', { date: freshnessDate })}
              </p>
            )}
          </div>
          <div className="shrink-0">
            <DebtForm debtCount={debtList.length} isPro={pro} />
          </div>
        </div>

        {/* Free plan limit banner — only when exactly at the limit (hidden debts card handles >3) */}
        {!pro && debtList.length === 3 && (
          <div className="rounded-2xl bg-[#FFF8DC] border border-[#FFD000]/40 px-5 py-4 flex items-center justify-between gap-4">
            <div>
              <p className="font-bold text-[#1C1C1C] text-sm">{t('limitBannerTitle')}</p>
              <p className="text-xs text-[#8B6000] mt-0.5">{t('limitBannerText')}</p>
            </div>
            <LinkButton href="/pricing" className="shrink-0 rounded-xl bg-[#FFD000] hover:bg-[#f0c400] text-[#1C1C1C] font-bold border-0 shadow-none text-sm h-9">
                {t('upgradeCta')}
              </LinkButton>
          </div>
        )}

        {/* Debt list */}
        {debtList.length > 0 && <DebtList debts={visibleDebts} totalCount={debtList.length} isPro={pro} currentUserId={user.id} />}

        {/* Empty state — onboarding */}
        {debtList.length === 0 && <OnboardingSteps isPro={pro} />}

        {/* Ad — between debt list and payoff plan (free users only) */}
        {!pro && debtList.length > 0 && (
          <AdBanner slot="mid" adSlot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_MID} />
        )}

        {/* Payoff plan */}
        {visibleDebts.length > 0 && (
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-[#1C1C1C] mb-4">{t('payoffPlanTitle')}</h2>
            <PayoffCalculator debts={visibleDebts} isPro={pro} />
          </div>
        )}

        {/* Ad — bottom of page (free users with debts) */}
        {!pro && debtList.length > 0 && (
          <AdBanner slot="bottom" adSlot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_BOTTOM} />
        )}

        {/* Couple mode card */}
        <CoupleModeCard
          key={user.partner_id ?? 'unlinked'}
          isPro={pro}
          partnerId={user.partner_id}
          partnerEmail={partnerEmail}
          existingCode={user.couple_invite_code}
          hasPendingInvite={hasPendingInvite}
          origin={origin}
        />

        {/* Milestone badges */}
        <MilestoneBadges earned={earnedMilestones} isPro={pro} />

        {/* Email digest settings — Pro only */}
        {pro && <DigestSettings optedOut={user.digest_opted_out ?? false} />}

        {/* Account data export (R-26: all users, own data only) */}
        <div className="rounded-2xl bg-white border border-gray-100 p-5 flex items-center justify-between gap-4">
          <div>
            <p className="font-bold text-[#1C1C1C] text-sm">{t('dataTitle')}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t('dataText')}
            </p>
          </div>
          <LinkButton
            href="/api/account/export"
            className="shrink-0 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-[#1C1C1C] font-bold shadow-none text-sm h-9 px-4"
          >
            {t('downloadJson')}
          </LinkButton>
        </div>

        {/* Soft upsell for free users with debts */}
        {!pro && debtList.length > 0 && debtList.length < 3 && (
          <div className="rounded-2xl bg-[#1C1C1C] px-6 py-5 flex items-center justify-between gap-4">
            <div>
              <p className="font-bold text-white text-sm">{t('upsellTitle')} <BeeMark className="inline-block h-4 w-4 align-[-0.15em]" /></p>
              <p className="text-xs text-white/50 mt-0.5">{t('upsellText')}</p>
            </div>
            <LinkButton href="/pricing" className="shrink-0 rounded-xl bg-[#FFD000] hover:bg-[#f0c400] text-[#1C1C1C] font-bold border-0 shadow-none text-sm h-9">
                {t('seePlans')}
              </LinkButton>
          </div>
        )}
      </main>
      </ToastProvider>
    </div>
  )
}