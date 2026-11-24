import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import {
  alternateLanguages,
  pageUrl,
  shareImage,
  siteConfig,
  type PublicPath,
} from './site'

const namespaces = {
  '/team': 'teamPage',
  '/privacy-policy': 'privacyPolicy',
  '/terms-of-service': 'termsOfService',
} as const

/** Generates each route's search and sharing metadata at export time. */
export function metadataFor(path: PublicPath) {
  return async ({
    params,
  }: {
    params: Promise<{ locale: string }>
  }): Promise<Metadata> => {
    const { locale } = await params
    const t = await getTranslations({ locale })
    const name = t('siteConfig.name')
    const title = path
      ? `${t(`${namespaces[path]}.title`)} | ${name}`
      : `${name} | ${t('hero.tagline')}`
    const description = t(
      path ? `${namespaces[path]}.description` : 'siteConfig.description'
    )
    const url = pageUrl(locale, path)
    const image = { ...shareImage(locale), alt: t('siteConfig.description') }
    return {
      metadataBase: new URL(siteConfig.url),
      title,
      description,
      alternates: { canonical: url, languages: alternateLanguages(path) },
      openGraph: {
        title,
        description,
        url,
        siteName: name,
        type: 'website',
        locale: locale === 'zh' ? 'zh_CN' : 'en_US',
        images: [image],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [image],
      },
    }
  }
}
