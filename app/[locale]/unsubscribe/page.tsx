import { Link } from '@/i18n/navigation'
import { BeeMark } from '@/components/bee-mark'
import { LinkButton } from '@/components/ui/link-button'
import { unsubscribeByUid } from '@/app/actions/digest'
import { getTranslations } from 'next-intl/server'

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ uid?: string }>
}) {
  const { uid } = await searchParams
  const t = await getTranslations('Marketing')

  let result: { success?: boolean; error?: string } = {}
  if (uid) {
    result = await unsubscribeByUid(uid)
  }

  const success = result.success === true
  const invalid = !uid || !!result.error

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
          <div className="w-14 h-14 rounded-full bg-[#FFF8DC] flex items-center justify-center text-2xl mx-auto mb-5">
            {success ? '✓' : <BeeMark className="h-6 w-6" />}
          </div>

          {invalid ? (
            <>
              <h1 className="text-xl font-extrabold text-[#1C1C1C] mb-2">{t('unsubscribeInvalid')}</h1>
              <p className="text-sm text-muted-foreground mb-6">
                {t('unsubscribeInvalidSub')}
              </p>
            </>
          ) : (
            <>
              <h1 className="text-xl font-extrabold text-[#1C1C1C] mb-2">{t('unsubscribed')}</h1>
              <p className="text-sm text-muted-foreground mb-6">
                {t('unsubscribedSub')}
              </p>
            </>
          )}

          <LinkButton href={t('navDashboard')} className="rounded-xl bg-[#FFD000] hover:bg-[#f0c400] text-[#1C1C1C] font-bold border-0 shadow-none">
              {t('unsubGoDashboard')}
            </LinkButton>
        </div>
        <p className="text-center text-xs text-muted-foreground mt-4">
          <Link href="/" className="hover:underline">Beebas</Link> · {t('unsubscribeTagline')}
        </p>
      </div>
    </div>
  )
}
