import type { Metadata } from "next"
import Script from "next/script"
import { headers } from "next/headers"
import { currencyForLocale } from "@/lib/currency/display"
import { CurrencyProvider } from "@/components/currency-provider"
import "./globals.css"

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://beebas.my'
const ADSENSE_ID = process.env.NEXT_PUBLIC_ADSENSE_PUBLISHER_ID

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: {
    default: 'Beebas — Get Out of Debt Faster',
    template: '%s | Beebas',
  },
  description: 'Debt snowball and avalanche tracker. See exactly when you\'ll be debt-free. Track credit cards, car loans, and more. Free to start.',
  keywords: ['debt tracker', 'debt snowball', 'debt avalanche', 'debt payoff calculator', 'credit card debt', 'debt free', 'debt repayment calculator'],
  authors: [{ name: 'Beebas' }],
  creator: 'Beebas',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: BASE_URL,
    siteName: 'Beebas',
    title: 'Beebas — Get Out of Debt Faster',
    description: 'Debt tracker. See your exact debt-free date in 3 minutes. Free.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Beebas — Debt Tracker',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Beebas — Get Out of Debt Faster',
    description: 'Debt tracker. See your exact debt-free date in 3 minutes. Free.',
    images: ['/og-image.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  // Locale-based display currency (global site): ms/MY → RM, else USD.
  const acceptLanguage = (await headers()).get("accept-language")
  const currency = currencyForLocale(acceptLanguage)
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <CurrencyProvider currency={currency}>{children}</CurrencyProvider>

        {/* Google AdSense — loads only when publisher ID is configured */}
        {ADSENSE_ID && (
          <Script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_ID}`}
            crossOrigin="anonymous"
            strategy="afterInteractive"
          />
        )}
      </body>
    </html>
  )
}
