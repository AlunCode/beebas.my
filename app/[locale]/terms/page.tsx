import type { Metadata } from 'next'
import { BeeMark } from '@/components/bee-mark'
import { Link } from '@/i18n/navigation'
import { LinkButton } from '@/components/ui/link-button'
import { getTranslations } from 'next-intl/server'

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'Terms of Service for Beebas — please read before using our service.',
}

function Section({ titleKey, children }: { titleKey: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-extrabold text-[#1C1C1C]">{titleKey}</h2>
      <div className="text-muted-foreground leading-relaxed space-y-3 text-sm">{children}</div>
    </section>
  )
}

export default async function TermsPage() {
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
        <div className="mb-12">
          <h1 className="text-4xl font-extrabold tracking-tight text-[#1C1C1C] mb-3">{t('termsTitle')}</h1>
          <p className="text-sm text-muted-foreground">{t('termsLastUpdated', { date: '25 April 2026' })}</p>
          <p className="text-muted-foreground mt-4 leading-relaxed">
            {t('termsIntro')}
          </p>
        </div>

        <div className="space-y-10">
          <Section titleKey={t('termsS1Title')}>
            <p>{t('termsS1P1')}</p>
            <p>{t('termsS1P2')}</p>
          </Section>
          <Section titleKey={t('termsS2Title')}>
            <p>{t('termsS2P1')}</p>
          </Section>
          <Section titleKey={t('termsS3Title')}>
            <p>{t('termsS3P1')}</p>
            <p>{t('termsS3P2')}</p>
            <p>{t('termsS3P3')}</p>
          </Section>
          <Section titleKey={t('termsS4Title')}>
            <p>{t('termsS4P1')}</p>
            <p>
              <strong className="text-[#1C1C1C]">{t('termsS4PaymentsLabel')} </strong>{t('termsS4Payments')}
            </p>
            <p>
              <strong className="text-[#1C1C1C]">{t('termsS4CancellationLabel')} </strong>{t('termsS4Cancellation')}
            </p>
            <p>
              <strong className="text-[#1C1C1C]">{t('termsS4RefundsLabel')} </strong>{t('termsS4Refunds')}
              <a href="mailto:hello@beebas.my" className="text-[#1C1C1C] underline hover:text-[#FFD000]">hello@beebas.my</a>.
            </p>
            <p>
              <strong className="text-[#1C1C1C]">{t('termsS4PriceChangesLabel')} </strong>{t('termsS4PriceChanges')}
            </p>
          </Section>
          <Section titleKey={t('termsS5Title')}>
            <p>{t('termsS5P1')}</p>
            <ul className="list-disc pl-5 space-y-1.5">
              {['termsS5Li1','termsS5Li2','termsS5Li3','termsS5Li4','termsS5Li5','termsS5Li6'].map(k => (
                <li key={k}>{t(k)}</li>
              ))}
            </ul>
          </Section>
          <Section titleKey={t('termsS6Title')}>
            <p>{t('termsS6P1')} <Link href="/privacy" className="text-[#1C1C1C] underline hover:text-[#FFD000]">{t('privacyTitle')}</Link>.</p>
            <p>{t('termsS6P2')} <a href="mailto:hello@beebas.my" className="text-[#1C1C1C] underline hover:text-[#FFD000]">hello@beebas.my</a>.</p>
          </Section>
          <Section titleKey={t('termsS7Title')}>
            <p>{t('termsS7P1')}</p>
            <p>{t('termsS7P2')}</p>
          </Section>
          <Section titleKey={t('termsS8Title')}>
            <p>{t('termsS8P1')}</p>
          </Section>
          <Section titleKey={t('termsS9Title')}>
            <p>{t('termsS9P1')}</p>
          </Section>
          <Section titleKey={t('termsS10Title')}>
            <p>{t('termsS10P1')}</p>
            <p>{t('termsS10P2')}</p>
          </Section>
          <Section titleKey={t('termsS11Title')}>
            <p>{t('termsS11P1')}</p>
            <p>{t('termsS11P2')}</p>
          </Section>
          <Section titleKey={t('termsS12Title')}>
            <p>{t('termsS12P1')}</p>
          </Section>
          <Section titleKey={t('termsS13Title')}>
            <p>{t('termsS13P1')}</p>
          </Section>
          <Section titleKey={t('termsS14Title')}>
            <p>{t('termsS14P1')} <a href="mailto:hello@beebas.my" className="text-[#1C1C1C] underline hover:text-[#FFD000]">hello@beebas.my</a>.</p>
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
