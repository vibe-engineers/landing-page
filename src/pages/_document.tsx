import { Head, Html, Main, NextScript } from 'next/document'
import { routing } from '@/i18n/routing'

/** The fallback routes in the Pages Router use English. */
export default function Document() {
  return (
    <Html lang={routing.defaultLocale}>
      <Head />
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
