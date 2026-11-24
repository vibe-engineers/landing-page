import { render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { expect, test } from 'vitest'

import ToolsGrid from '@/components/landing/tools-grid'
import en from '../../../messages/en.json'
import zh from '../../../messages/zh.json'

test.each([
  ['en', en],
  ['zh', zh],
] as const)(
  'includes the visible action and tool name in each %s card link',
  (locale, messages) => {
    render(
      <NextIntlClientProvider locale={locale} messages={messages}>
        <ToolsGrid />
      </NextIntlClientProvider>
    )
    expect(
      screen.getByRole('heading', { name: messages.tools.title })
    ).toBeVisible()
    expect(screen.getByText(messages.tools.subtitle)).toBeVisible()
    expect(screen.getByText(messages.tools.more)).toBeVisible()
    for (const tool of ['vibechecks', 'vibegen', 'viberetry']) {
      const link = screen.getByRole('link', {
        name: new RegExp(`${messages.tools.viewExample}.*${tool}`),
      })
      expect(link).toHaveAttribute('href', `#example-${tool}`)
    }
  }
)
