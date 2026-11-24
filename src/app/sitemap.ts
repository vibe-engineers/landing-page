import type { MetadataRoute } from 'next'
import { routing } from '@/i18n/routing'
import { alternateLanguages, pageUrl, publicPaths } from '@/lib/site'

export const dynamic = 'force-static'

/** Lists each public page alongside the translations of that same page. */
export default function sitemap(): MetadataRoute.Sitemap {
  return publicPaths.flatMap((path) =>
    routing.locales.map((locale) => ({
      url: pageUrl(locale, path),
      alternates: { languages: alternateLanguages(path) },
    }))
  )
}
