import type { NextConfig } from 'next'
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants'
import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin()

/** Keep the running dev worker chunks separate from the deployable static export. */
export default function nextConfig(phase: string): NextConfig {
  return withNextIntl({
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : 'build',
    output: 'export',
    images: { unoptimized: true },
  })
}
