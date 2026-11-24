import { routing } from '@/i18n/routing'

export const siteConfig = {
  url: 'https://vibe-engineers.dev',
  links: {
    github: 'https://github.com/vibe-engineers',
    discord: 'https://discord.gg/dBW35GBCPZ',
    email: 'mailto:vibe.engineers.team@gmail.com',
  },
}

export const publicPaths = [
  '',
  '/team',
  '/privacy-policy',
  '/terms-of-service',
] as const
export type PublicPath = (typeof publicPaths)[number]

/** Returns the public URL of a statically exported localized page. */
export function pageUrl(locale: string, path: PublicPath = '') {
  return `${siteConfig.url}/${locale}${path}`
}

/** The English route is also the fallback for readers with other languages. */
export function alternateLanguages(path: PublicPath): Record<string, string> {
  const links = Object.fromEntries(
    routing.locales.map((locale) => [locale, pageUrl(locale, path)] as const)
  )
  return { ...links, 'x-default': pageUrl(routing.defaultLocale, path) }
}

/** Uses the current hero artwork in the language of the shared page. */
export function shareImage(locale: string) {
  const file =
    locale === 'zh' ? 'landscape_thumbnail-zh.jpg' : 'landscape_thumbnail.jpg'
  return { url: `${siteConfig.url}/images/${file}`, width: 1200, height: 630 }
}
