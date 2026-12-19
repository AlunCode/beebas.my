import type { Metadata } from 'next'
import { BeeMark } from '@/components/bee-mark'
import { Link } from '@/i18n/navigation'
import { LinkButton } from '@/components/ui/link-button'
import { PublicAdBanner } from '@/app/_components/public-ad-banner'
import { ContactForm } from './_components/contact-form'
import { getTranslations } from 'next-intl/server'

export const metadata: Metadata = {
  title: 'Contact',
  description: 'Get in touch with the Beebas team. We read every message.',
}

export default async function ContactPage() {
  const t = await getTranslations('Marketing')
  return (
    <div className="min-h-screen bg-gray-50">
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

      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-16">
        <div className="text-center mb-10">
          <p className="text-[#FFD000] font-bold text-sm uppercase tracking-widest mb-3">{t('contactGetInTouch')}</p>
          <h1 className="text-4xl font-extrabold tracking-tight text-[#1C1C1C] mb-3">{t('contactH1')}</h1>
          <p className="text-muted-foreground text-lg">
            {t('contactSub')}
          </p>
        </div>

        {/* Contact options */}
        <div className="grid sm:grid-cols-2 gap-4 mb-10">
          <a
            href="mailto:admin@beebas.my"
            className="rounded-2xl bg-white border border-gray-100 shadow-sm p-5 flex items-start gap-4 hover:shadow-md transition-shadow"
          >
            <div className="w-10 h-10 rounded-xl bg-[#FFF8DC] flex items-center justify-center text-xl shrink-0">📧</div>
            <div>
              <p className="font-bold text-[#1C1C1C] text-sm mb-0.5">{t('contactEmail')}</p>
              <p className="text-xs text-muted-foreground">{t('contactEmailAddr')}</p>
              <p className="text-xs text-muted-foreground mt-1">{t('contactReply')}</p>
            </div>
          </a>
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-5 flex items-start gap-4">
            <div className="w-10 h-10 rounded-xl bg-[#FFF8DC] flex items-center justify-center text-xl shrink-0">🐛</div>
            <div>
              <p className="font-bold text-[#1C1C1C] text-sm mb-0.5">{t('contactBug')}</p>
              <p className="text-xs text-muted-foreground">{t('contactBugSub')}</p>
            </div>
          </div>
        </div>

        <p className="text-xs text-muted-foreground text-center mb-10 -mt-4">
          {t('contactDelete')} <Link href="/privacy" className="underline hover:text-[#1C1C1C]">{t('privacyTitle')}</Link>.
        </p>

        <PublicAdBanner className="mb-6" />

        <ContactForm />
      </main>

      {/* Footer */}
      <footer className="bg-[#1C1C1C] px-6 py-8 mt-8">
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
