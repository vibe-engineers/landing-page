// @vitest-environment node
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { expect, test, vi } from 'vitest'

import MotionSection from '@/components/common/motion-section'
import Hero from '@/components/landing/hero'
import TeamPage from '@/components/team/team-page'
import en from '../../../messages/en.json'

vi.mock('@/navigation', async () => ({
  Link: (await import('next/link')).default,
}))

test('exports readable home and team content before browser scripts run', () => {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <MotionSection>
        <Hero />
      </MotionSection>
      <TeamPage title="The Vibe Crew" subtitle="Team members" role="Engineer" />
    </NextIntlClientProvider>
  )
  expect(html).toContain(en.hero.tagline)
  expect(html).toContain(en.hero.subcopy)
  expect(html).toContain('The Vibe Crew')
  expect(html).not.toMatch(/style="[^"]*\bopacity:\s*0(?:;|")/)
})
