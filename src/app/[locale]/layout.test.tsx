import { createTranslator } from 'next-intl'
import en from '../../../messages/en.json'
import zh from '../../../messages/zh.json'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, test, vi } from 'vitest'

const {
  getMessagesMock,
  setRequestLocaleMock,
  nextIntlProps,
  themeProviderProps,
} = vi.hoisted(() => ({
  getMessagesMock: vi.fn().mockResolvedValue({ greeting: 'hello' }),
  setRequestLocaleMock: vi.fn(),
  nextIntlProps: [] as Array<Record<string, unknown>>,
  themeProviderProps: [] as Array<Record<string, unknown>>,
}))

vi.mock('next-intl/server', () => ({
  getMessages: getMessagesMock,
  getTranslations: ({ locale }: { locale: string }) =>
    createTranslator({ locale, messages: locale === 'zh' ? zh : en }),
  setRequestLocale: setRequestLocaleMock,
}))

vi.mock('next-intl', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next-intl')>()),
  NextIntlClientProvider: ({ children, ...props }: any) => {
    nextIntlProps.push(props)
    return <div data-testid="next-intl-provider">{children}</div>
  },
}))

vi.mock('@/components/common/theme-provider', () => ({
  ThemeProvider: ({ children, ...props }: any) => {
    themeProviderProps.push(props)
    return <div data-testid="theme-provider">{children}</div>
  },
}))

vi.mock('@/components/common/ui/toaster', () => ({
  Toaster: () => <div data-testid="toaster" />,
}))

import RootLayout, {
  generateStaticParams,
  viewport,
} from '@/app/[locale]/layout'
import { metadataFor } from '@/lib/page-metadata'

/**
 * Resets hoisted spies and captured props before each test.
 */
function resetLayoutMocks() {
  nextIntlProps.length = 0
  themeProviderProps.length = 0
  getMessagesMock.mockClear()
  setRequestLocaleMock.mockClear()
}

/**
 * Validates the exported metadata and viewport configuration.
 */
async function exportsMetadataAndViewportConfiguration() {
  const metadata = await metadataFor('')({
    params: Promise.resolve({ locale: 'en' }),
  })
  for (const locale of ['en', 'zh']) {
    const result = await metadataFor('')({
      params: Promise.resolve({ locale }),
    })
    const description = (locale === 'zh' ? zh : en).siteConfig.description
    expect(result.description).toBe(description)
    expect(result.openGraph?.description).toBe(description)
    expect(result.twitter?.description).toBe(description)
  }
  expect(metadata.title).toBe('Vibe Engineers | Bring vibes into your code.')
  expect(metadata.metadataBase?.origin).toBe('https://vibe-engineers.dev')
  expect(metadata.openGraph?.url).toBe('https://vibe-engineers.dev/en')
  expect(metadata.alternates?.canonical).toBe(metadata.openGraph?.url)
  expect(viewport.themeColor).toEqual([
    { media: '(prefers-color-scheme: light)', color: '#f5f5f5' },
    { media: '(prefers-color-scheme: dark)', color: '#09090b' },
  ])
}

/**
 * Ensures static params are generated for each supported locale.
 */
function generatesStaticParamsForTheSupportedLocales() {
  expect(generateStaticParams()).toEqual([{ locale: 'en' }, { locale: 'zh' }])
}

/**
 * Confirms the layout wraps children with translation and theme providers.
 */
async function wrapsTheAppWithInternationalizationAndThemingProviders() {
  const result = await RootLayout({
    children: <div data-testid="page-content">Content</div>,
    params: Promise.resolve({ locale: 'en' }),
  })

  const markup = renderToStaticMarkup(result)
  const parser = new DOMParser()
  const doc = parser.parseFromString(markup, 'text/html')

  expect(setRequestLocaleMock).toHaveBeenCalledWith('en')
  expect(getMessagesMock).toHaveBeenCalledWith({ locale: 'en' })

  const html = doc.documentElement
  expect(html.getAttribute('lang')).toBe('en')

  const intlProvider = doc.querySelector('[data-testid="next-intl-provider"]')
  expect(intlProvider).not.toBeNull()
  expect(nextIntlProps[0]).toMatchObject({
    locale: 'en',
    messages: { greeting: 'hello' },
  })

  const themeProvider = doc.querySelector('[data-testid="theme-provider"]')
  expect(themeProvider).not.toBeNull()
  expect(themeProviderProps[0]).toMatchObject({
    attribute: 'class',
    defaultTheme: 'system',
    enableSystem: true,
  })

  expect(doc.querySelector('[data-testid="page-content"]')).not.toBeNull()
  expect(doc.querySelector('[data-testid="toaster"]')).not.toBeNull()
}

describe('Root layout', () => {
  beforeEach(resetLayoutMocks)

  test.each([
    ['/team', 'teamPage'],
    ['/terms-of-service', 'termsOfService'],
    ['/privacy-policy', 'privacyPolicy'],
  ] as const)(
    'keeps the title and both language links specific to %s',
    async (path, key) => {
      for (const [locale, messages] of [
        ['en', en],
        ['zh', zh],
      ] as const) {
        const result = await metadataFor(path)({
          params: Promise.resolve({ locale }),
        })
        expect(result.title).toBe(`${messages[key].title} | Vibe Engineers`)
        expect(result.openGraph?.title).toBe(result.title)
        expect(result.twitter?.description).toBe(messages[key].description)
        expect(result.alternates).toEqual({
          canonical: `https://vibe-engineers.dev/${locale}${path}`,
          languages: {
            en: `https://vibe-engineers.dev/en${path}`,
            zh: `https://vibe-engineers.dev/zh${path}`,
            'x-default': `https://vibe-engineers.dev/en${path}`,
          },
        })
      }
    }
  )

  test(
    'exports metadata and viewport configuration',
    exportsMetadataAndViewportConfiguration
  )

  test(
    'generates static params for the supported locales',
    generatesStaticParamsForTheSupportedLocales
  )

  test(
    'wraps the app with internationalization and theming providers',
    wrapsTheAppWithInternationalizationAndThemingProviders
  )
})
