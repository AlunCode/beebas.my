import type { MetadataRoute } from 'next'

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://beebas.my'

/** Build en and ms variants of a path. `en` keeps the path unprefixed
 *  (localePrefix: 'as-needed'), `ms` gets the /ms prefix. */
function localized(urlPath: string): { en: string; ms: string } {
  const en = `${BASE}${urlPath}`
  const ms = `${BASE}/ms${urlPath === '' ? '' : urlPath === '/' ? '' : urlPath}`
  return { en, ms }
}

const PAGES: { urlPath: string; lastModified: Date; changeFrequency: MetadataRoute.Sitemap[0]['changeFrequency']; priority: number }[] = [
  { urlPath: '/', lastModified: new Date('2026-04-25'), changeFrequency: 'weekly', priority: 1 },
  { urlPath: '/pricing', lastModified: new Date('2026-04-25'), changeFrequency: 'monthly', priority: 0.9 },
  { urlPath: '/blog', lastModified: new Date('2026-04-24'), changeFrequency: 'weekly', priority: 0.8 },
  { urlPath: '/blog/how-to-clear-debt-faster-in-malaysia', lastModified: new Date('2026-04-24'), changeFrequency: 'monthly', priority: 0.8 },
  { urlPath: '/blog/ptptn-payoff-strategies-malaysia', lastModified: new Date('2026-04-20'), changeFrequency: 'monthly', priority: 0.8 },
  { urlPath: '/blog/credit-card-minimum-payment-trap-malaysia', lastModified: new Date('2026-04-15'), changeFrequency: 'monthly', priority: 0.8 },
  { urlPath: '/blog/how-to-negotiate-with-your-bank-in-malaysia', lastModified: new Date('2026-04-10'), changeFrequency: 'monthly', priority: 0.8 },
  { urlPath: '/about', lastModified: new Date('2026-04-25'), changeFrequency: 'monthly', priority: 0.6 },
  { urlPath: '/contact', lastModified: new Date('2026-04-25'), changeFrequency: 'monthly', priority: 0.5 },
  { urlPath: '/privacy', lastModified: new Date('2026-04-24'), changeFrequency: 'yearly', priority: 0.4 },
  { urlPath: '/terms', lastModified: new Date('2026-04-25'), changeFrequency: 'yearly', priority: 0.4 },
]

export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = []
  for (const page of PAGES) {
    const { en, ms } = localized(page.urlPath)
    entries.push({ url: en, lastModified: page.lastModified, changeFrequency: page.changeFrequency, priority: page.priority })
    entries.push({ url: ms, lastModified: page.lastModified, changeFrequency: page.changeFrequency, priority: page.priority })
  }
  return entries
}
