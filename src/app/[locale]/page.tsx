import Header from '@/components/common/header'
import Hero from '@/components/landing/hero'
import ToolsGrid from '@/components/landing/tools-grid'
import CodeExamples from '@/components/landing/code-examples'
import Philosophy from '@/components/landing/philosophy'
import CallToAction from '@/components/landing/call-to-action'
import FAQ from '@/components/landing/faq'
import Footer from '@/components/common/footer'
import MotionSection from '@/components/common/motion-section'
import { LocalDemoProvider } from '@/components/landing/local-demo-provider'
import { metadataFor } from '@/lib/page-metadata'

export const generateMetadata = metadataFor('')

/**
 * Generates the static parameters for all supported locales.
 *
 * @returns A list of locale parameter objects for Next.js static generation.
 */
export function generateStaticParams() {
  return [{ locale: 'en' }, { locale: 'zh' }]
}

/**
 * Renders the localized home page composed of the hero, product sections, and footer.
 *
 * @returns The complete landing page layout for a locale.
 */
export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center">
      <Header />
      <LocalDemoProvider>
        <main className="flex w-full flex-1 flex-col items-center">
          <MotionSection>
            <Hero />
          </MotionSection>
          <MotionSection>
            <ToolsGrid />
          </MotionSection>
          <MotionSection className="w-full min-w-0">
            <CodeExamples />
          </MotionSection>
          <MotionSection>
            <Philosophy />
          </MotionSection>
          <MotionSection className="w-full min-w-0">
            <FAQ />
          </MotionSection>
          <MotionSection>
            <CallToAction />
          </MotionSection>
        </main>
      </LocalDemoProvider>
      <Footer />
    </div>
  )
}
