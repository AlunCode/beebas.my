import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { BeeMark } from '@/components/bee-mark'
import { Link } from '@/i18n/navigation'
import { LinkButton } from '@/components/ui/link-button'
import { createClient } from '@/lib/supabase/server'
import { Button } from '@/components/ui/button'
import { UpgradeButton } from './_components/upgrade-button'
import { BillingPortalButton } from './_components/billing-portal-button'
import { PublicAdBanner } from '@/app/_components/public-ad-banner'
import { currencyForLocale, type DisplayCurrency } from '@/lib/currency/display'
import { getTranslations } from 'next-intl/server'

export const metadata: Metadata = {
  title: 'Pricing — Beebas',
  description: 'Start free. Upgrade to Pro for unlimited debts, PDF export, couple mode, and more.',
}

// Display-only price labels per locale currency (base currency: MYR).
// USD values are display equivalents — keep in sync with the USD
// currency_options on the Stripe prices if/when they are configured.
const PRICE_DISPLAY: Record<DisplayCurrency, {
  free: string; monthly: string; annual: string; lifetime: string
  monthlyTrial: string; schemaMonthly: string; schemaAnnual: string
}> = {
  MYR: {
    free: 'RM 0', monthly: 'RM 19', annual: 'RM 149', lifetime: 'RM 80',
    monthlyTrial: '14-day free trial, then RM 19/month',
    schemaMonthly: '19', schemaAnnual: '149',
  },
  USD: {
    free: '$0', monthly: '$3.99', annual: '$31.99', lifetime: '$16.99',
    monthlyTrial: '14-day free trial, then $3.99/month',
    schemaMonthly: '3.99', schemaAnnual: '31.99',
  },
}

const PRICING_FAQS = [
  { qKey: 'pricingFaqQ1', aKey: 'pricingFaqA1' },
  { qKey: 'pricingFaqQ2', aKey: 'pricingFaqA2' },
  { qKey: 'pricingFaqQ3', aKey: 'pricingFaqA3' },
  { qKey: 'pricingFaqQ4', aKey: 'pricingFaqA4' },
  { qKey: 'pricingFaqQ5', aKey: 'pricingFaqA5' },
  { qKey: 'pricingFaqQ6', aKey: 'pricingFaqA6' },
  { qKey: 'pricingFaqQ7', aKey: 'pricingFaqA7' },
]

const MONTHLY_PRICE_ID = process.env.STRIPE_PRO_MONTHLY_PRICE_ID!
const ANNUAL_PRICE_ID = process.env.STRIPE_PRO_ANNUAL_PRICE_ID!
const LIFETIME_PRICE_ID = process.env.STRIPE_PRO_LIFETIME_PRICE_ID!

const FREE_FEATURES_KEYS = ['pfFree1', 'pfFree2', 'pfFree3', 'pfFree4', 'pfFree5']

const PRO_FEATURES_KEYS = ['pfPro1', 'pfPro2', 'pfPro3', 'pfPro4', 'pfPro5', 'pfPro6', 'pfPro7', 'pfPro8', 'pfPro9']

const pricingFaqJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: PRICING_FAQS.map(() => ({
    '@type': 'Question',
    name: '', // populated server-side per locale below
    acceptedAnswer: { '@type': 'Answer', text: '' },
  })),
}

export default async function PricingPage() {
  const t = await getTranslations('Marketing')
  const acceptLanguage = (await headers()).get('accept-language')
  const currency = currencyForLocale(acceptLanguage)
  const p = PRICE_DISPLAY[currency]

  const pricingJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Beebas Pricing',
    description: t('pricingDesc'),
    url: 'https://beebas.my/pricing',
    mainEntity: {
      '@type': 'Product',
      name: 'Beebas Pro',
      description: 'Unlimited debts, PDF export, couple mode, milestone badges, priority support',
      offers: [
        {
          '@type': 'Offer',
          name: 'Pro Monthly',
          price: p.schemaMonthly,
          priceCurrency: currency,
          priceValidUntil: '2027-12-31',
          availability: 'https://schema.org/InStock',
        },
        {
          '@type': 'Offer',
          name: 'Pro Annual',
          price: p.schemaAnnual,
          priceCurrency: currency,
          priceValidUntil: '2027-12-31',
          availability: 'https://schema.org/InStock',
        },
      ],
    },
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  let subscriptionStatus = 'free'
  if (user) {
    const { data } = await supabase
      .from('users')
      .select('subscription_status')
      .eq('id', user.id)
      .single<{ subscription_status: string }>()
    subscriptionStatus = data?.subscription_status ?? 'free'
  }

  const proStatuses = ['pro', 'pro_lifetime', 'planner_monthly', 'planner_annual']
  const isPro = proStatuses.includes(subscriptionStatus)

  // R-40 (D-09): lifetime cap state — paid purchasers PLUS in-flight
  // reservations (see get_lifetime_cap_state). Drives sold-out messaging.
  const { data: capRows } = await supabase.rpc('get_lifetime_cap_state')
  const cap = Array.isArray(capRows) ? capRows[0] : capRows
  const lifetimeSoldOut = cap?.sold_out === true

  return (
    <div className="min-h-screen bg-gray-50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(pricingJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(pricingFaqJsonLd) }} />
      {/* Navbar */}
      <nav className="bg-[#1C1C1C] px-6 py-4 flex items-center justify-between">
        <Link href={user ? '/dashboard' : '/'} className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#FFD000] flex items-center justify-center text-base"><BeeMark className="h-4 w-4" /></div>
          <span className="text-[#FFD000] font-bold text-lg tracking-tight">Beebas</span>
        </Link>
        <div className="flex items-center gap-3">
          <Link href="/about" className="text-sm text-white/60 hover:text-white transition-colors hidden sm:block">{t('navAbout')}</Link>
          <Link href="/blog" className="text-sm text-white/60 hover:text-white transition-colors hidden sm:block">{t('navBlog')}</Link>
          <Link href="/contact" className="text-sm text-white/60 hover:text-white transition-colors hidden sm:block">{t('navContact')}</Link>
          {user ? (
            <>
              {isPro && <BillingPortalButton />}
              <LinkButton href="/dashboard" size="sm" className="rounded-lg bg-[#FFD000] hover:bg-[#f0c400] text-[#1C1C1C] font-bold border-0 text-xs">
                  {t('navDashboard')}
                </LinkButton>
            </>
          ) : (
            <>
              <Link href="/login" className="text-sm text-white/60 hover:text-white transition-colors">{t('navLogin')}</Link>
              <LinkButton href="/signup" size="sm" className="rounded-lg bg-[#FFD000] hover:bg-[#f0c400] text-[#1C1C1C] font-bold border-0 text-xs">
                  {t('navSignup')}
                </LinkButton>
            </>
          )}
        </div>
      </nav>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-16">
        {/* Header */}
        <div className="text-center mb-14">
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#1C1C1C] mb-4">
            {t('pricingSimpleTitle')}
          </h1>
          <p className="text-lg text-muted-foreground max-w-xl mx-auto">
            {t('pricingSimpleSub')}
          </p>
          {isPro && (
            <div className="inline-flex items-center gap-2 mt-4 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium px-4 py-2 rounded-full">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              {t('pricingProBadge')}
            </div>
          )}
        </div>

        {/* Plans */}
        <div className="grid sm:grid-cols-3 gap-6">
          {/* Free */}
          <PlanCard
            name={t('planFree')}
            price={p.free}
            period={t('planForever')}
            description={t('planFreeDesc')}
            features={FREE_FEATURES_KEYS.map(k => t(k))}
            cta={
              user
                ? isPro
                  ? <Button disabled className="w-full h-11 rounded-xl bg-gray-100 text-gray-400 font-bold border-0 shadow-none">{t('planYourPreviousPlan')}</Button>
                  : <Button disabled className="w-full h-11 rounded-xl bg-gray-100 text-gray-500 font-bold border-0 shadow-none">{t('planCurrentPlan')}</Button>
                : <LinkButton href="/signup" className="block w-full h-11 rounded-xl bg-[#1C1C1C] hover:bg-black text-white font-bold border-0 shadow-none">
                    {t('planGetStarted')}
                  </LinkButton>
            }
          />

          {/* Pro Monthly — featured */}
          <PlanCard
            name={t('planPro')}
            price={p.monthly}
            period={t('planPerMonth')}
            description={t('planProDesc')}
            trialText={p.monthlyTrial}
            features={PRO_FEATURES_KEYS.map(k => t(k))}
            featured
            badge={t('planMostPopular')}
            cta={
              isPro ? (
                <BillingPortalButton />
              ) : user ? (
                <UpgradeButton priceId={MONTHLY_PRICE_ID} label={t('planStartTrial')} />
              ) : (
                <LinkButton href="/signup" className="block w-full h-11 rounded-xl bg-[#FFD000] hover:bg-[#f0c400] text-[#1C1C1C] font-bold border-0 shadow-none">
                    {t('planStartTrial')}
                  </LinkButton>
              )
            }
          />

          {/* Annual */}
          <PlanCard
            isHidden={!lifetimeSoldOut}
            name={t('planAnnual')}
            price={p.annual}
            period={t('planPerYear')}
            description={t('planAnnualDesc')}
            features={PRO_FEATURES_KEYS.map(k => t(k))}
            badge={t('planSave35')}
            savingsBadge
            cta={
              isPro ? (
                <BillingPortalButton />
              ) : user ? (
                <UpgradeButton priceId={ANNUAL_PRICE_ID} label={t('planGetAnnual')} variant="outline" />
              ) : (
                <LinkButton href="/signup" variant="outline" className="block w-full h-11 rounded-xl font-bold shadow-none">
                    {t('planStartFreeUpgrade')}
                  </LinkButton>
              )
            }
          />

          {/* Lifetime */}
          <PlanCard
            isHidden={lifetimeSoldOut}
            name={t('planLifetime')}
            price={p.lifetime}
            period={t('planOneTime')}
            description={t('planLifetimeDesc')}
            features={PRO_FEATURES_KEYS.map(k => t(k))}
            badge={t('planBestDeal')}
            savingsBadge
            cta={
              isPro ? (
                <BillingPortalButton />
              ) : user ? (
                <UpgradeButton priceId={LIFETIME_PRICE_ID} mode="payment" label={t('planGetLifetime')} variant="outline" />
              ) : (
                <LinkButton href="/signup" variant="outline" className="block w-full h-11 rounded-xl font-bold shadow-none">
                    {t('planStartFreeUpgrade')}
                  </LinkButton>
              )
            }
          />
        </div>

        {/* R-40 (D-09): sold-out messaging when the lifetime cap is reached */}
        {lifetimeSoldOut && (
          <div className="mt-6 text-center">
            <p className="text-sm text-muted-foreground">
              {t('lifetimeSoldOut')}
            </p>
          </div>
        )}

        {/* FAQ */}
        <div className="max-w-3xl mx-auto mt-20">
          <div className="text-center mb-10">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1C1C1C] tracking-tight mb-2">
              {t('pricingFaqTitle')}
            </h2>
            <p className="text-muted-foreground">{t('pricingFaqSub')}</p>
          </div>
          <div className="space-y-3">
            {PRICING_FAQS.map(({ qKey, aKey }) => (
              <div key={qKey} className="rounded-2xl border border-gray-100 bg-white shadow-sm px-6 py-5">
                <p className="font-bold text-[#1C1C1C] mb-1.5">{t(qKey)}</p>
                <p className="text-sm text-muted-foreground leading-relaxed">{t(aKey)}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Ad — above disclaimer */}
        <div className="max-w-3xl mx-auto px-4 sm:px-0 mt-10">
          <PublicAdBanner />
        </div>

        {/* Disclaimer */}
        <p className="text-center text-xs text-muted-foreground mt-10 max-w-lg mx-auto">
          {t('pricingDisclaimer')}
        </p>
      </main>
    </div>
  )
}

function PlanCard({
  name, price, period, description, features, featured = false,
  badge, savingsBadge = false, trialText, cta, isHidden = false,
}: {
  name: string
  price: string
  period: string
  description: string
  features: string[]
  featured?: boolean
  badge?: string
  savingsBadge?: boolean
  trialText?: string
  cta: React.ReactNode
  isHidden?: boolean
}) {
  if (isHidden) return null
  return (
    <div className={`relative rounded-2xl p-6 flex flex-col gap-6 ${featured
      ? 'bg-[#1C1C1C] text-white shadow-xl ring-2 ring-[#FFD000]'
      : 'bg-white border border-gray-100 shadow-sm'
      }`}>
      {badge && (
        <div className={`absolute -top-3 left-1/2 -translate-x-1/2 text-xs font-bold px-3 py-1 rounded-full ${savingsBadge
          ? 'bg-emerald-500 text-white'
          : 'bg-[#FFD000] text-[#1C1C1C]'
          }`}>
          {badge}
        </div>
      )}

      <div>
        <p className={`text-sm font-semibold mb-1 ${featured ? 'text-[#FFD000]/70' : 'text-muted-foreground'}`}>
          {name}
        </p>
        <div className="flex items-baseline gap-1">
          <span className="text-4xl font-extrabold tracking-tight">{price}</span>
          <span className={`text-sm ${featured ? 'text-white/50' : 'text-muted-foreground'}`}>/{period}</span>
        </div>
        <p className={`text-sm mt-2 ${featured ? 'text-white/60' : 'text-muted-foreground'}`}>{description}</p>
        {trialText && (
          <p className="text-xs font-semibold text-[#FFD000] mt-1.5">{trialText}</p>
        )}
      </div>

      <ul className="space-y-2 flex-1">
        {features.map(f => (
          <li key={f} className="flex items-start gap-2 text-sm">
            <span className={`mt-0.5 shrink-0 ${featured ? 'text-[#FFD000]' : 'text-emerald-500'}`}>✓</span>
            <span className={featured ? 'text-white/80' : 'text-[#1C1C1C]'}>{f}</span>
          </li>
        ))}
      </ul>

      {cta}
    </div>
  )
}
