import type { Metadata } from 'next'
import { BeeMark } from '@/components/bee-mark'
import { Link } from '@/i18n/navigation'
import { LinkButton } from '@/components/ui/link-button'
import { PublicAdBanner } from '@/app/_components/public-ad-banner'
import { getTranslations } from 'next-intl/server'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How Beebas collects, uses, and protects your personal data — in plain language.',
}

function Section({ titleKey, children }: { titleKey: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-extrabold text-[#1C1C1C]">{titleKey}</h2>
      <div className="text-muted-foreground leading-relaxed space-y-3 text-sm">{children}</div>
    </section>
  )
}

export default async function PrivacyPage() {
  const t = await getTranslations('Marketing')
  return (
    <div className="min-h-screen bg-white">
      {/* Navbar */}
      <nav className="bg-[#1C1C1C] px-6 py-4 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#FFD000] flex items-center justify-center text-base"><BeeMark className="h-4 w-4" /></div>
          <span className="text-[#FFD000] font-bold text-lg tracking-tight">Beebas</span>
        </Link>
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

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        {/* Header */}
        <div className="mb-12">
          <h1 className="text-4xl font-extrabold tracking-tight text-[#1C1C1C] mb-3">{t('privacyTitle')}</h1>
          <p className="text-sm text-muted-foreground">{t('privacyLastUpdated', { date: '4 December 2026' })}</p>
          <p className="text-muted-foreground mt-4 leading-relaxed">
            {t('privacyIntro')}
          </p>
        </div>

        <div className="space-y-10">
          <Section titleKey={t('privacyS1Title')}>
            <p>{t('privacyS1P1')} <a href="mailto:hello@beebas.my" className="text-[#1C1C1C] underline hover:text-[#FFD000]">hello@beebas.my</a>.</p>
          </Section>

          <Section titleKey={t('privacyS2Title')}>
            <p>
              <strong className="text-[#1C1C1C]">{t('privacyS2AccountLabel')} </strong>{t('privacyS2Account')}
            </p>
            <p>
              <strong className="text-[#1C1C1C]">{t('privacyS2DebtLabel')} </strong>{t('privacyS2Debt')}
            </p>
            <p>
              <strong className="text-[#1C1C1C]">{t('privacyS2PaymentLabel')} </strong>{t('privacyS2Payment')}
            </p>
            <p>
              <strong className="text-[#1C1C1C]">{t('privacyS2UsageLabel')} </strong>{t('privacyS2Usage')}
            </p>
          </Section>

          <Section titleKey={t('privacyS3Title')}>
            <ul className="list-disc pl-5 space-y-1.5">
              {['privacyS3Li1','privacyS3Li2','privacyS3Li3','privacyS3Li4','privacyS3Li5','privacyS3Li6'].map(k => (
                <li key={k}>{t(k)}</li>
              ))}
            </ul>
            <p>{t('privacyS3NoSell')}</p>
          </Section>

          <Section titleKey={t('privacyS4Title')}>
            <p>{t('privacyS4P1')}</p>
            <ul className="list-disc pl-5 space-y-1.5">
              {['privacyS4Li1','privacyS4Li2','privacyS4Li3'].map(k => (
                <li key={k}>{t(k)}</li>
              ))}
            </ul>
            <p>{t('privacyS4P2')}</p>
          </Section>

          <PublicAdBanner className="my-2" />

          <Section titleKey={t('privacyS5Title')}>
            <p>{t('privacyS5P1')}</p>
            <ul className="list-disc pl-5 space-y-2">
              {['privacyS5Li1','privacyS5Li2','privacyS5Li3','privacyS5Li4','privacyS5Li5'].map(k => (
                <li key={k}>{t(k)}</li>
              ))}
            </ul>
          </Section>

          <Section titleKey={t('privacyS6Title')}>
            <p>{t('privacyS6P1')}</p>
            <p>{t('privacyS6P2')} <a href="mailto:hello@beebas.my" className="text-[#1C1C1C] underline hover:text-[#FFD000]">hello@beebas.my</a> with the subject &quot;{t('privacyS6Subject')}&quot;. {t('privacyS6P3')}</p>
            <p>
              <strong className="text-[#1C1C1C]">{t('privacyS6KeepLabel')} </strong>{t('privacyS6Keep')}
            </p>
          </Section>

          <Section titleKey={t('privacyS7Title')}>
            <p>{t('privacyS7P1')}</p>
            <ul className="list-disc pl-5 space-y-1.5">
              {['privacyS7Li1','privacyS7Li2','privacyS7Li3','privacyS7Li4'].map(k => (
                <li key={k}>{t(k)}</li>
              ))}
            </ul>
            <p>{t('privacyS7P2')} <a href="mailto:hello@beebas.my" className="text-[#1C1C1C] underline hover:text-[#FFD000]">hello@beebas.my</a>. {t('privacyS7P3')}</p>
          </Section>

          <Section titleKey={t('privacyS8Title')}>
            <p>{t('privacyS8P1')}</p>
          </Section>

          <Section titleKey={t('privacyS9Title')}>
            <p>{t('privacyS9P1')}</p>
          </Section>

          <Section titleKey={t('privacyS10Title')}>
            <p>{t('privacyS10P1')} <a href="mailto:hello@beebas.my" className="text-[#1C1C1C] underline hover:text-[#FFD000]">hello@beebas.my</a></p>
          </Section>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-[#1C1C1C] px-6 py-8 mt-16">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-[#FFD000] flex items-center justify-center text-xs"><BeeMark className="h-3 w-3" /></div>
            <span className="text-[#FFD000] font-bold text-sm">Beebas</span>
          </div>
          <div className="flex items-center gap-5 text-xs text-white/40">
            <Link href="/about" className="hover:text-white/70 transition-colors">{t('navAbout')}</Link>
            <Link href="/blog" className="hover:text-white/70 transition-colors">{t('navBlog')}</Link>
            <Link href="/contact" className="hover:text-white/70 transition-colors">{t('navContact')}</Link>
            <Link href="/privacy" className="hover:text-white/70 transition-colors">{t('privacyTitle')}</Link>
            <Link href="/terms" className="hover:text-white/70 transition-colors">{t('termsTitle')}</Link>
            <Link href="/pricing" className="hover:text-white/70 transition-colors">{t('navPricing')}</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
