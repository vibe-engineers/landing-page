import Head from 'next/head'
import Link from 'next/link'
import { useEffect } from 'react'
import { routing } from '@/i18n/routing'
import { alternateLanguages, pageUrl, shareImage } from '@/lib/site'

const home = `/${routing.defaultLocale}`

/** Share previews read the root HTML without following its client-side redirect. */
export async function getStaticProps() {
  const { default: en } = await import('../../messages/en.json')
  return {
    props: {
      title: `${en.siteConfig.name} | ${en.hero.tagline}`,
      description: en.siteConfig.description,
    },
  }
}

/** Opens the default locale on static hosts and offers a link when redirects are disabled. */
export default function Index({
  title,
  description,
}: {
  title: string
  description: string
}) {
  const canonical = pageUrl(routing.defaultLocale)
  const image = shareImage(routing.defaultLocale)
  useEffect(() => {
    window.location.replace(
      home + window.location.search + window.location.hash
    )
  }, [])

  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={canonical} />
        {Object.entries(alternateLanguages('')).map(([locale, href]) => (
          <link key={locale} rel="alternate" hrefLang={locale} href={href} />
        ))}
        <meta property="og:type" content="website" />
        <meta property="og:locale" content="en_US" />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={canonical} />
        <meta property="og:image" content={image.url} />
        <meta property="og:image:alt" content={description} />
        <meta property="og:image:width" content={String(image.width)} />
        <meta property="og:image:height" content={String(image.height)} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content={image.url} />
        <meta name="twitter:image:alt" content={description} />
        <noscript>
          <meta httpEquiv="refresh" content={`0; url=${home}`} />
        </noscript>
      </Head>
      <main lang="en">
        <Link href={home}>Vibe Engineers in English</Link>
      </main>
    </>
  )
}
