'use client'

import { useLocale } from 'next-intl'

import { Link, usePathname } from '@/i18n/navigation'

export function LocaleSwitcher({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const locale = useLocale()
  const pathname = usePathname()

  const base =
    'px-2 py-1 rounded-lg font-bold transition-colors'
  const active =
    tone === 'dark'
      ? 'bg-[#FFD000] text-[#1C1C1C]'
      : 'bg-[#1C1C1C] text-[#FFD000]'
  const idle =
    tone === 'dark'
      ? 'text-white/50 hover:text-white'
      : 'text-muted-foreground hover:text-[#1C1C1C]'

  return (
    <div className="flex items-center gap-1">
      <Link
        href={pathname}
        locale="en"
        aria-label="English"
        className={`${base} ${locale === 'en' ? active : idle}`}
      >
        EN
      </Link>
      <Link
        href={pathname}
        locale="ms"
        aria-label="Bahasa Melayu"
        className={`${base} ${locale === 'ms' ? active : idle}`}
      >
        BM
      </Link>
    </div>
  )
}