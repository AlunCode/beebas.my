import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { BeeMark } from '@/components/bee-mark'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { login } from '@/lib/auth/actions'
import { localizePath, localizedPath, type Locale } from '@/lib/i18n/path'
import { SubmitButton } from '../_components/submit-button'
import { SocialButtons } from '../_components/social-buttons'


export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ error?: string; message?: string; redirect?: string }>
}) {
  const { locale: localeParam } = await params
  const locale = localeParam as Locale
  const t = await getTranslations('AuthLogin')
  const search = await searchParams
  const redirectTo = localizePath(locale, search.redirect || '/dashboard')
  const dashboardPath = localizedPath(locale, '/dashboard')
  const signupHref =
    redirectTo !== dashboardPath
      ? `${localizedPath(locale, '/signup')}?redirect=${encodeURIComponent(redirectTo)}`
      : localizedPath(locale, '/signup')
  return (
    <div className="min-h-screen flex">
      {/* Left panel — brand */}
      <div className="hidden lg:flex flex-col justify-between w-105 bg-[#1C1C1C] p-12 shrink-0">
        <Link href={localizedPath(locale, '/')} className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#FFD000] flex items-center justify-center text-xl"><BeeMark className="h-5 w-5" /></div>
          <span className="text-[#FFD000] font-bold text-xl tracking-tight">Beebas</span>
        </Link>
        <div>
          <p className="text-4xl font-extrabold text-white leading-tight tracking-tight mb-4">
            {t('panelTitle1')}<br />
            <span className="text-[#FFD000]">{t('panelTitle2')}</span>
          </p>
          <p className="text-white/40 text-sm leading-relaxed">
            {t('panelText')}
          </p>
        </div>
        <p className="text-white/20 text-xs">{t('copyright')}</p>
      </div>

      {/* Right panel — form */}
      <div className="flex-1 flex items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <Link href={localizedPath(locale, '/')} className="flex items-center gap-2 mb-8 lg:hidden">
            <div className="w-8 h-8 rounded-full bg-[#FFD000] flex items-center justify-center text-base"><BeeMark className="h-4 w-4" /></div>
            <span className="font-bold text-lg tracking-tight">Beebas</span>
          </Link>

          <h1 className="text-2xl font-extrabold tracking-tight text-[#1C1C1C] mb-1">{t('title')}</h1>
          <p className="text-sm text-muted-foreground mb-8">{t('subtitle')}</p>

          <LoginMessages searchParams={searchParams} />

          <SocialButtons />

          <div className="flex items-center gap-3 my-6">
            <div className="flex-1 h-px bg-gray-200" />
            <span className="text-xs text-muted-foreground font-medium">{t('orEmail')}</span>
            <div className="flex-1 h-px bg-gray-200" />
          </div>

          <form action={login} className="space-y-5">
            <input type="hidden" name="redirect" value={redirectTo} />
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-sm font-semibold text-[#1C1C1C]">{t('email')}</Label>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="you@example.com"
                required
                autoComplete="email"
                className="h-11 rounded-xl border-gray-200 focus:border-[#FFD000] focus:ring-[#FFD000]/30"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-sm font-semibold text-[#1C1C1C]">{t('password')}</Label>
              <Input
                id="password"
                name="password"
                type="password"
                placeholder="••••••••"
                required
                autoComplete="current-password"
                className="h-11 rounded-xl border-gray-200 focus:border-[#FFD000] focus:ring-[#FFD000]/30"
              />
            </div>
            <div className="flex justify-end -mt-2">
              <Link
                href={localizedPath(locale, '/forgot-password')}
                className="text-xs font-semibold text-[#1C1C1C] underline underline-offset-2"
              >
                {t('forgotPassword')}
              </Link>
            </div>
            <SubmitButton className="w-full h-11 rounded-xl bg-[#FFD000] hover:bg-[#f0c400] text-[#1C1C1C] font-bold text-base shadow-none border-0">
              {t('submit')}
            </SubmitButton>
          </form>

          <p className="text-sm text-center text-muted-foreground mt-6">
            {t('noAccount')}{' '}
            <Link href={signupHref} className="font-semibold text-[#1C1C1C] underline underline-offset-2">
              {t('signupFree')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}

async function LoginMessages({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>
}) {
  const params = await searchParams
  if (params.error) {
    return (
      <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700 mb-5">
        {params.error}
      </div>
    )
  }
  if (params.message) {
    return (
      <div className="rounded-xl bg-[#FFF8DC] border border-[#FFD000]/40 p-3 text-sm text-[#8B6000] mb-5">
        {params.message}
      </div>
    )
  }
  return null
}