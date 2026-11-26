import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'

import Header from '@/components/common/header'

vi.mock('next/image', () => ({
  default: ({ alt = '', ...rest }: any) => {
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt={alt} {...rest} />
  },
}))

vi.mock('next-themes', () => ({
  useTheme: () => ({
    resolvedTheme: 'light',
    setTheme: vi.fn(),
  }),
}))

vi.mock('next-intl', () => ({
  useTranslations: (namespace?: string) => (key: string) =>
    namespace ? `${namespace}.${key}` : key,
  useLocale: () => 'en',
}))

vi.mock('@/navigation', async () => ({
  Link: (await import('next/link')).default,
  usePathname: () => '/',
}))

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
}))

afterEach(() => window.history.replaceState(null, '', '/'))

/**
 * Ensures the header renders navigation links and social actions.
 */
function rendersHeaderWithNavigationAndThemeToggle() {
  render(<Header />)

  expect(screen.getByRole('link', { name: 'siteConfig.name' })).toHaveAttribute(
    'href',
    '/'
  )
  const nav = screen.getByRole('navigation', { name: 'controls.menu' })
  expect(
    within(nav)
      .getAllByRole('link')
      .map((link) => link.textContent)
  ).toEqual([
    'navLinks.tools',
    'navLinks.examples',
    'navLinks.philosophy',
    'navLinks.faq',
  ])
  expect(screen.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/vibe-engineers'
  )
  expect(screen.getByRole('link', { name: 'Discord' })).toHaveAttribute(
    'href',
    'https://discord.gg/dBW35GBCPZ'
  )
  expect(
    screen.getByRole('link', { name: 'navLinks.examples' })
  ).toHaveAttribute('href', '/en#examples')
}

test(
  'renders header with navigation and theme toggle',
  rendersHeaderWithNavigationAndThemeToggle
)

test('names the mobile menu and returns focus to its trigger on Escape', async () => {
  const user = userEvent.setup()
  render(<Header />)
  const trigger = screen.getByRole('button', { name: 'controls.menu' })
  await user.click(trigger)
  const menu = await screen.findByRole('dialog', { name: 'controls.menu' })
  expect(
    within(menu).getByRole('link', { name: 'navLinks.examples' })
  ).toHaveAttribute('href', '/en#examples')
  expect(
    within(menu).getByRole('button', { name: 'controls.close' })
  ).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(trigger).toHaveFocus()
})

test('keeps repeated query parameters and the linked example in language menu destinations', async () => {
  const user = userEvent.setup()
  render(<Header />)
  window.history.replaceState(null, '', '/?tag=a&tag=b#example-vibegen')
  await user.click(screen.getByRole('button', { name: 'language.choose' }))
  const link = screen.getByRole('menuitem', { name: /language.zh/ })
  const destination = new URL(link.getAttribute('href')!, window.location.href)
  expect(destination.search).toBe('?tag=a&tag=b')
  expect(destination.hash).toBe('#example-vibegen')
})
