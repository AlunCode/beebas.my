import type { Metadata } from 'next'
import { BeeMark } from '@/components/bee-mark'
import { Link } from '@/i18n/navigation'
import { LinkButton } from '@/components/ui/link-button'
import { PublicAdBanner } from '@/app/_components/public-ad-banner'
import { getTranslations } from 'next-intl/server'

export const metadata: Metadata = {
  title: 'About',
  description: 'The story behind Beebas — built by someone who was drowning in debt and needed a better way out.',
}

export default async function AboutPage() {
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
          <p className="text-[#FFD000] font-bold text-sm uppercase tracking-widest mb-3">{t('aboutStoryTitle')}</p>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#1C1C1C] mb-6 leading-tight">
            {t('aboutStoryH1')}
          </h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            {t('aboutStoryP1')}
          </p>
        </div>

        {/* Story */}
        <div className="prose prose-gray max-w-none space-y-6 text-[#1C1C1C]">
          <div className="rounded-2xl bg-[#FFF8DC] border border-[#FFD000]/30 px-6 py-5">
            <p className="font-bold text-[#1C1C1C] mb-2">{t('aboutHonestTitle')}</p>
            <p className="text-sm text-[#8B6000] leading-relaxed">
              {t('aboutHonestP')}
            </p>
          </div>

          <p className="text-muted-foreground leading-relaxed">
            {t('aboutSpreadsheetP')}
          </p>

          <p className="text-muted-foreground leading-relaxed">
            {t('aboutSharedP')}
          </p>

          <h2 className="text-xl font-extrabold text-[#1C1C1C] pt-4">{t('aboutWhyTitle')}</h2>
          <p className="text-muted-foreground leading-relaxed">
            {t('aboutWhyP')}
          </p>

          <h2 className="text-xl font-extrabold text-[#1C1C1C] pt-4">{t('aboutBeliefsTitle')}</h2>
          <ul className="space-y-3 text-muted-foreground">
            <li className="flex items-start gap-3">
              <span className="text-[#FFD000] font-bold mt-0.5 shrink-0">→</span>
              <span>{t('aboutBelief1')}</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-[#FFD000] font-bold mt-0.5 shrink-0">→</span>
              <span>{t('aboutBelief2')}</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-[#FFD000] font-bold mt-0.5 shrink-0">→</span>
              <span>{t('aboutBelief3')}</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-[#FFD000] font-bold mt-0.5 shrink-0">→</span>
              <span>{t('aboutBelief4')}</span>
            </li>
          </ul>

          <h2 className="text-xl font-extrabold text-[#1C1C1C] pt-4">{t('aboutTeamTitle')}</h2>
          <p className="text-muted-foreground leading-relaxed">
            {t('aboutTeamP')}
          </p>

          <h2 className="text-xl font-extrabold text-[#1C1C1C] pt-4">{t('aboutDisclaimerTitle')}</h2>
          <p className="text-muted-foreground leading-relaxed text-sm">
            {t('aboutDisclaimerP')}
          </p>
        </div>

        <PublicAdBanner className="mt-10" />

        {/* CTA */}
        <div className="mt-8 rounded-2xl bg-[#1C1C1C] px-6 py-8 text-center">
          <div className="text-3xl mb-3"><BeeMark className="h-8 w-8" /></div>
          <h3 className="text-white font-extrabold text-xl mb-2">{t('readyTitle')}</h3>
          <p className="text-white/50 text-sm mb-5">{t('readySub')}</p>
          <LinkButton href="/signup" className="rounded-xl bg-[#FFD000] hover:bg-[#f0c400] text-[#1C1C1C] font-bold border-0 shadow-none px-8 h-11">
              {t('readyCta')}
            </LinkButton>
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
