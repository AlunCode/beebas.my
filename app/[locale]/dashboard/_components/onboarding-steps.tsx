'use client'

import { DebtForm } from './debt-form'
import { BeeMark } from '@/components/bee-mark'
import { useTranslations } from 'next-intl'

const STEPS = [
  {
    number: '1',
    titleKey: 'onboardingStep1Title',
    descKey: 'onboardingStep1Desc',
  },
  {
    number: '2',
    titleKey: 'onboardingStep2Title',
    descKey: 'onboardingStep2Desc',
  },
  {
    number: '3',
    titleKey: 'onboardingStep3Title',
    descKey: 'onboardingStep3Desc',
  },
]

interface Props {
  isPro: boolean
}

export function OnboardingSteps({ isPro }: Props) {
  const t = useTranslations('DashboardExtra')
  return (
    <div className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden">
      <div className="bg-[#1C1C1C] px-6 py-5">
        <p className="text-[#FFD000] font-bold text-sm uppercase tracking-widest mb-1">
          {t('onboardingWelcome')} <BeeMark className="inline-block h-4 w-4 align-[-0.15em]" />
        </p>
        <p className="text-white/60 text-sm">{t('onboardingSubtitle')}</p>
      </div>

      <div className="divide-y divide-gray-100">
        {STEPS.map((step, i) => {
          const isActive = i === 0
          return (
            <div key={step.number} className="px-6 py-5 flex items-start gap-4">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-extrabold shrink-0 mt-0.5 ${
                isActive ? 'bg-[#FFD000] text-[#1C1C1C]' : 'bg-gray-100 text-gray-300'
              }`}>
                {step.number}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <p className={`font-bold text-sm ${isActive ? 'text-[#1C1C1C]' : 'text-gray-400'}`}>
                    {t(step.titleKey)}
                  </p>
                  {!isActive && (
                    <span className="text-[10px] font-semibold text-gray-300 uppercase tracking-widest">
                      {t('afterStep', { n: i + 1 })}
                    </span>
                  )}
                </div>
                <p className={`text-xs leading-relaxed ${isActive ? 'text-muted-foreground' : 'text-gray-300'}`}>
                  {t(step.descKey)}
                </p>
                {isActive && (
                  <div className="mt-4">
                    <DebtForm debtCount={0} isPro={isPro} />
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
