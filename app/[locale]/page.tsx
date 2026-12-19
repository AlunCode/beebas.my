import { Link } from '@/i18n/navigation'
import { BeeMark } from '@/components/bee-mark'
import { LinkButton } from '@/components/ui/link-button'
import { InterestCalculator } from '@/app/_components/interest-calculator'
import { PublicAdBanner } from '@/app/_components/public-ad-banner'
import { getTranslations } from 'next-intl/server'

// R-32 (AP-23): honest product facts only — no fabricated statistics
// (Blueprint §15.3; claims log: docs/research/claims.md).
const STATS = [
  { value: '2 strategies', labelKey: 'stats2Label' },
  { value: 'Any currency', labelKey: 'statsCurrencyLabel' },
  { value: '3 min', labelKey: 'statsMinLabel' },
  { value: 'Free', labelKey: 'statsFreeLabel' },
]

const FEATURES = [
  {
    icon: '🧮',
    titleKey: 'featureSnowballTitle',
    descKey: 'featureSnowballDesc',
  },
  {
    icon: '📅',
    titleKey: 'featureDateTitle',
    descKey: 'featureDateDesc',
  },
  {
    icon: '💸',
    titleKey: 'featureExtraTitle',
    descKey: 'featureExtraDesc',
  },
  {
    icon: '📊',
    titleKey: 'featureChartTitle',
    descKey: 'featureChartDesc',
  },
  {
    icon: '🎯',
    titleKey: 'featureBadgesTitle',
    descKey: 'featureBadgesDesc',
  },
  {
    icon: '📄',
    titleKey: 'featurePdfTitle',
    descKey: 'featurePdfDesc',
  },
]

const COMPARISON = [
  { featureKey: 'cfSnowball', beebas: true, spreadsheet: false, others: false },
  { featureKey: 'cfChart', beebas: true, spreadsheet: false, others: true },
  { featureKey: 'cfExtra', beebas: true, spreadsheet: false, others: false },
  { featureKey: 'cfCurrency', beebas: true, spreadsheet: true, others: false },
  { featureKey: 'cfCouple', beebas: true, spreadsheet: false, others: false },
  { featureKey: 'cfMobile', beebas: true, spreadsheet: false, others: true },
  { featureKey: 'cfFree', beebas: true, spreadsheet: true, others: false },
]

const FAQ_ITEMS = [
  { qKey: 'faqQ1', aKey: 'faqA1' },
  { qKey: 'faqQ2', aKey: 'faqA2' },
  { qKey: 'faqQ3', aKey: 'faqA3' },
  { qKey: 'faqQ4', aKey: 'faqA4' },
  { qKey: 'faqQ5', aKey: 'faqA5' },
  { qKey: 'faqQ6', aKey: 'faqA6' },
]

const faqJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ_ITEMS.map(() => ({
    '@type': 'Question',
    name: '', // populated server-side per locale below
    acceptedAnswer: { '@type': 'Answer', text: '' },
  })),
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Beebas',
  description: 'Debt snowball and avalanche tracker. See exactly when you\'ll be debt-free.',
  url: 'https://beebas.my',
  applicationCategory: 'FinanceApplication',
  operatingSystem: 'Web',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'MYR',
    availability: 'https://schema.org/InStock',
  },
  featureList: [
    'Debt snowball calculator',
    'Debt avalanche calculator',
    'Payoff chart visualization',
    'Extra payment simulator',
    'Debt-free date countdown',
    'PDF export',
    'Couple mode',
  ],
}

export default async function LandingPage() {
  const t = await getTranslations('Marketing')
  return (
    <div className="min-h-screen bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      {/* Navbar */}
      <nav className="bg-[#1C1C1C] px-6 py-4 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#FFD000] flex items-center justify-center text-base"><BeeMark className="h-4 w-4" /></div>
          <span className="text-[#FFD000] font-bold text-lg tracking-tight">Beebas</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/about" className="text-sm text-white/60 hover:text-white transition-colors hidden sm:block">{t('navAbout')}</Link>
          <Link href="/pricing" className="text-sm text-white/60 hover:text-white transition-colors hidden sm:block">{t('navPricing')}</Link>
          <Link href="/blog" className="text-sm text-white/60 hover:text-white transition-colors hidden sm:block">{t('navBlog')}</Link>
          <Link href="/contact" className="text-sm text-white/60 hover:text-white transition-colors hidden sm:block">{t('navContact')}</Link>
          <Link href="/login" className="text-sm text-white/60 hover:text-white transition-colors">{t('navLogin')}</Link>
          <LinkButton href="/signup" size="sm" className="rounded-lg bg-[#FFD000] hover:bg-[#f0c400] text-[#1C1C1C] font-bold border-0 text-xs">
              {t('navSignup')}
            </LinkButton>
        </div>
      </nav>

      {/* Hero */}
      <section className="bg-[#1C1C1C] px-6 py-20 sm:py-28 text-center">
        <div className="max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 bg-[#FFD000]/10 border border-[#FFD000]/30 text-[#FFD000] text-xs font-bold px-3 py-1.5 rounded-full mb-6 uppercase tracking-widest">
            <BeeMark className="inline-block h-3.5 w-3.5" /> {t('heroBadge')}
          </div>
          <h1 className="text-4xl sm:text-6xl font-extrabold text-white tracking-tight leading-tight mb-6">
            {t('heroTitle1')}<br />
            <span className="text-[#FFD000]">{t('heroTitle2')}</span>
          </h1>
          <p className="text-lg sm:text-xl text-white/60 max-w-xl mx-auto mb-10 leading-relaxed">
            {t('heroSub')}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <LinkButton href="/signup" className="h-13 px-8 rounded-xl bg-[#FFD000] hover:bg-[#f0c400] text-[#1C1C1C] font-bold text-base border-0 shadow-none w-full sm:w-auto">
                {t('heroCta')}
              </LinkButton>
            <LinkButton href="#calculator" variant="outline" className="h-13 px-8 rounded-xl border-white/20 text-white/70 hover:bg-white/10 hover:text-white bg-transparent font-bold text-base w-full sm:w-auto">
                {t('heroCalculator')}
              </LinkButton>
          </div>
          <p className="text-white/30 text-xs mt-4">{t('heroCommunity')}</p>
        </div>
      </section>

      {/* Stats strip */}
      <section className="bg-[#FFD000] px-6 py-8">
        <div className="max-w-5xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-6 text-center">
          {STATS.map(s => (
            <div key={s.labelKey}>
              <p className="text-3xl font-extrabold text-[#1C1C1C] tracking-tight">{s.value}</p>
              <p className="text-sm text-[#1C1C1C]/60 font-medium mt-0.5">{t(s.labelKey)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Free calculator */}
      <section id="calculator" className="bg-gray-50 px-6 py-20">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-10">
            <p className="text-[#FFD000] font-bold text-sm uppercase tracking-widest mb-2">{t('calcBadge')}</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#1C1C1C] tracking-tight mb-3">
              {t('calcTitle')}
            </h2>
            <p className="text-muted-foreground text-lg max-w-lg mx-auto">
              {t('calcSub')}
            </p>
          </div>
          <InterestCalculator />
        </div>
      </section>

      {/* Ad — between stats and features */}
      <section className="bg-white px-6 pt-8 pb-0">
        <div className="max-w-5xl mx-auto">
          <PublicAdBanner />
        </div>
      </section>

      {/* Features */}
      <section className="bg-white px-6 py-20">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#1C1C1C] tracking-tight mb-3">
              {t('featuresTitle')}
            </h2>
            <p className="text-muted-foreground text-lg max-w-lg mx-auto">
              {t('featuresSub')}
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map(f => (
              <div key={f.titleKey} className="rounded-2xl border border-gray-100 bg-white p-6 hover:shadow-md transition-shadow">
                <div className="w-11 h-11 rounded-xl bg-[#FFF8DC] flex items-center justify-center text-xl mb-4">{f.icon}</div>
                <h3 className="font-bold text-[#1C1C1C] mb-2">{t(f.titleKey)}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{t(f.descKey)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="bg-gray-50 px-6 py-20">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#1C1C1C] tracking-tight mb-3">
              {t('howTitle')}
            </h2>
          </div>
          <div className="grid sm:grid-cols-3 gap-8">
            {[
              { step: '1', titleKey: 'how1Title', descKey: 'how1Desc' },
              { step: '2', titleKey: 'how2Title', descKey: 'how2Desc' },
              { step: '3', titleKey: 'how3Title', descKey: 'how3Desc' },
            ].map(s => (
              <div key={s.step} className="text-center">
                <div className="w-14 h-14 rounded-full bg-[#FFD000] flex items-center justify-center text-2xl font-extrabold text-[#1C1C1C] mx-auto mb-4">{s.step}</div>
                <h3 className="font-bold text-[#1C1C1C] text-lg mb-2">{t(s.titleKey)}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{t(s.descKey)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Comparison table */}
      <section className="bg-white px-6 py-20">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#1C1C1C] tracking-tight mb-3">
              {t('comparisonTitle')}
            </h2>
          </div>
          <div className="rounded-2xl border border-gray-100 overflow-hidden shadow-sm overflow-x-auto">
            <table className="w-full text-sm min-w-[480px]">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  <th className="text-left px-4 sm:px-5 py-3.5 font-semibold text-muted-foreground">{t('colFeature')}</th>
                  <th className="px-4 sm:px-5 py-3.5 font-bold text-[#1C1C1C] text-center">
                    <span className="inline-flex items-center gap-1.5"><BeeMark className="h-4 w-4" /> Beebas</span>
                  </th>
                  <th className="px-4 sm:px-5 py-3.5 font-semibold text-muted-foreground text-center">{t('colSpreadsheet')}</th>
                  <th className="px-4 sm:px-5 py-3.5 font-semibold text-muted-foreground text-center">{t('colOthers')}</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map((row, i) => (
                  <tr key={row.featureKey} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}>
                    <td className="px-4 sm:px-5 py-3.5 text-[#1C1C1C]">{t(row.featureKey)}</td>
                    <td className="px-4 sm:px-5 py-3.5 text-center">
                      {row.beebas ? <span className="text-emerald-500 font-bold">✓</span> : <span className="text-gray-300">–</span>}
                    </td>
                    <td className="px-4 sm:px-5 py-3.5 text-center">
                      {row.spreadsheet ? <span className="text-emerald-500 font-bold">✓</span> : <span className="text-gray-300">–</span>}
                    </td>
                    <td className="px-4 sm:px-5 py-3.5 text-center">
                      {row.others ? <span className="text-emerald-500 font-bold">✓</span> : <span className="text-gray-300">–</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Ad — between comparison table and pricing teaser */}
      <section className="bg-white px-6 pb-8">
        <div className="max-w-3xl mx-auto">
          <PublicAdBanner />
        </div>
      </section>

      {/* Pricing teaser */}
      <section className="bg-gray-50 px-6 py-20">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#1C1C1C] tracking-tight mb-4">
            {t('pricingTeaserTitle')}
          </h2>
          <p className="text-muted-foreground text-lg mb-8 max-w-xl mx-auto">
            {t('pricingTeaserSub')}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center mb-6">
            <div className="flex items-center gap-2 text-sm text-[#1C1C1C]">
              <span className="text-emerald-500 font-bold">✓</span> {t('pt3Debts')}
            </div>
            <div className="flex items-center gap-2 text-sm text-[#1C1C1C]">
              <span className="text-emerald-500 font-bold">✓</span> {t('ptTrial')}
            </div>
            <div className="flex items-center gap-2 text-sm text-[#1C1C1C]">
              <span className="text-emerald-500 font-bold">✓</span> {t('ptNoCard')}
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <LinkButton href="/signup" className="h-12 px-10 rounded-xl bg-[#FFD000] hover:bg-[#f0c400] text-[#1C1C1C] font-bold text-base border-0 shadow-none">
                {t('ctaGetStarted')}
              </LinkButton>
            <LinkButton href="/pricing" variant="outline" className="h-12 px-10 rounded-xl font-bold text-base">
                {t('ctaSeePlans')}
              </LinkButton>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="bg-white px-6 py-20">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#1C1C1C] tracking-tight mb-3">
              {t('faqTitle')}
            </h2>
            <p className="text-muted-foreground text-lg">{t('faqSub')}</p>
          </div>
          <div className="space-y-4">
            {FAQ_ITEMS.map(({ qKey, aKey }) => (
              <div key={qKey} className="rounded-2xl border border-gray-100 bg-gray-50 px-6 py-5">
                <p className="font-bold text-[#1C1C1C] mb-2">{t(qKey)}</p>
                <p className="text-sm text-muted-foreground leading-relaxed">{t(aKey)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-[#FFD000] px-6 py-20">
        <div className="max-w-2xl mx-auto text-center">
          <div className="text-5xl mb-4"><BeeMark className="h-12 w-12" /></div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#1C1C1C] tracking-tight mb-4">
            {t('finalTitle')}
          </h2>
          <p className="text-[#1C1C1C]/60 text-lg mb-8">
            {t('finalSub')}
          </p>
          <LinkButton href="/signup" className="h-13 px-10 rounded-xl bg-[#1C1C1C] hover:bg-black text-white font-bold text-base border-0 shadow-none">
              {t('finalCta')}
            </LinkButton>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#1C1C1C] px-6 py-10">
        <div className="max-w-5xl mx-auto">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-[#FFD000] flex items-center justify-center text-sm"><BeeMark className="h-3.5 w-3.5" /></div>
              <span className="text-[#FFD000] font-bold tracking-tight">Beebas</span>
            </div>
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-6 gap-y-2 text-sm text-white/40">
              <Link href="/about" className="hover:text-white/70 transition-colors">{t('navAbout')}</Link>
              <Link href="/blog" className="hover:text-white/70 transition-colors">{t('navBlog')}</Link>
              <Link href="/pricing" className="hover:text-white/70 transition-colors">{t('navPricing')}</Link>
              <Link href="/contact" className="hover:text-white/70 transition-colors">{t('navContact')}</Link>
              <Link href="/privacy" className="hover:text-white/70 transition-colors">{t('privacyTitle')}</Link>
              <Link href="/terms" className="hover:text-white/70 transition-colors">{t('termsTitle')}</Link>
              <Link href="/login" className="hover:text-white/70 transition-colors">{t('navLogin')}</Link>
            </div>
          </div>
          <div className="border-t border-white/10 mt-8 pt-8 text-center">
            <p className="text-white/30 text-xs">
              {t('footerCopy', { year: new Date().getFullYear() })}
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
