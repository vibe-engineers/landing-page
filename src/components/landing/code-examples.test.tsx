import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, expect, test, vi } from 'vitest'

import en from '../../../messages/en.json'
import zh from '../../../messages/zh.json'
import CodeExamples from '@/components/landing/code-examples'
import { codeExamples, tools } from '@/lib/content'

const toast = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))

/** Renders the real catalog and translated labels, including keyboard interactions. */
function renderExamples(locale: 'en' | 'zh' = 'en') {
  const user = userEvent.setup()
  render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === 'zh' ? zh : en}
    >
      <CodeExamples />
    </NextIntlClientProvider>
  )
  return user
}

afterEach(() => {
  window.history.replaceState(null, '', '/')
  vi.restoreAllMocks()
  localStorage.clear()
  toast.mockReset()
})

test('shows one example, copies its exact source, and keeps the language across tools', async () => {
  const user = renderExamples()
  const copy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
  for (const language of ['Python', 'TypeScript'] as const) {
    await user.click(screen.getByRole('radio', { name: language }))
    for (const tool of tools) {
      await user.click(screen.getByRole('tab', { name: tool.name }))
      const panel = screen.getByRole('tabpanel', { name: tool.name })
      const install =
        language === 'Python'
          ? `python -m pip install ${tool.name} google-genai`
          : `npm install @vibe-engineers/${tool.name} @google/genai`
      expect(screen.getByText(install)).toBeVisible()
      expect(screen.getAllByRole('tabpanel')).toHaveLength(1)
      expect(panel.querySelector('code')?.textContent).toBe(
        codeExamples[tool.name][language]
      )
      const registry = language === 'Python' ? 'PyPI' : 'npm'
      const url =
        language === 'Python'
          ? `https://pypi.org/project/${tool.name}/`
          : `https://www.npmjs.com/package/@vibe-engineers/${tool.name}`
      expect(
        within(panel).getByRole('link', { name: new RegExp(registry) })
      ).toHaveAttribute('href', url)
      await user.click(screen.getByRole('button', { name: 'Copy code' }))
      expect(copy).toHaveBeenLastCalledWith(codeExamples[tool.name][language])
      expect(screen.getByRole('button', { name: 'Copied' })).toBeVisible()
    }
  }
  expect(screen.getByRole('status')).toHaveTextContent(
    'Copied viberetry (TypeScript).'
  )
  expect(toast).not.toHaveBeenCalled()
})

test.each(['en', 'zh'] as const)(
  'labels the VibeGen sample beside both code snippets in %s',
  async (locale) => {
    window.history.replaceState(null, '', '#example-vibegen')
    const user = renderExamples(locale)
    for (const language of ['Python', 'TypeScript']) {
      await user.click(screen.getByRole('radio', { name: language }))
      const panel = screen.getByRole('tabpanel', { name: 'vibegen' })
      expect(panel.querySelector('pre')).toHaveTextContent('antonym("hot")')
      const sample = within(panel).getByText('hot → cold')
      expect(sample.closest('p')).toHaveTextContent(
        locale === 'en' ? /Example output/ : /示例输出/
      )
      expect(sample.closest('pre, output')).toBeNull()
    }
  }
)

test('opens a linked tool, follows hash navigation, and supports keyboard tab changes', async () => {
  window.history.replaceState(null, '', '#example-vibegen')
  const user = renderExamples('zh')
  expect(screen.getByRole('tabpanel', { name: 'vibegen' })).toBeVisible()
  act(() => screen.getByRole('tab', { selected: true }).focus())
  await user.keyboard('{ArrowRight}')
  expect(screen.getByRole('tabpanel', { name: 'viberetry' })).toBeVisible()
  expect(window.location.hash).toBe('#example-viberetry')
  await user.click(screen.getByRole('radio', { name: 'TypeScript' }))
  act(() => {
    window.history.replaceState(null, '', '#example-vibechecks')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
  expect(screen.getByRole('tabpanel', { name: 'vibechecks' })).toBeVisible()
  expect(screen.getByRole('radio', { name: 'TypeScript' })).toBeChecked()
  expect(screen.getByText(zh.codeExamples.vibechecks.description)).toBeVisible()
  expect(screen.getByRole('button', { name: '复制代码' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: '复制代码' }))
  expect(screen.getByRole('button', { name: '已复制' })).toBeVisible()
})

test('records a tab selected on the unlinked homepage without losing its query', async () => {
  window.history.replaceState(null, '', '/en?source=docs')
  const user = renderExamples()
  await user.click(screen.getByRole('tab', { name: 'vibegen' }))
  expect(window.location.search).toBe('?source=docs')
  expect(window.location.hash).toBe('#example-vibegen')
})

test('gives a manual fallback when clipboard access is denied', async () => {
  const user = renderExamples()
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
    new Error('denied')
  )
  await user.click(screen.getByRole('button', { name: 'Copy code' }))
  expect(toast).toHaveBeenCalledWith({
    title: en.codeExamples.copyError.title,
    description: en.codeExamples.copyError.description,
    variant: 'destructive',
  })
})

test('remembers a chosen programming language when the site locale changes', async () => {
  const user = renderExamples()
  await user.click(screen.getByRole('radio', { name: 'TypeScript' }))
  cleanup()
  renderExamples('zh')
  expect(screen.getByRole('radio', { name: 'TypeScript' })).toBeChecked()
})

test('the language switch works when browser storage is unavailable', async () => {
  const denied = new DOMException('Storage unavailable', 'SecurityError')
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw denied
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw denied
  })
  const user = renderExamples()
  await user.click(screen.getByRole('radio', { name: 'TypeScript' }))
  expect(screen.getByRole('radio', { name: 'TypeScript' })).toBeChecked()
})
