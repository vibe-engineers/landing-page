'use client'

import { Link } from '@/navigation'
import { Button } from '@/components/common/ui/button'
import { heroContent } from '@/lib/content'
import { useCallback, useMemo, useState } from 'react'
import {
  descriptionHistoryLimit,
  type DemoLocale,
  type DemoRequest,
  type DescriptionRequest,
} from '@/lib/demo/protocol'
import { ConfettiBackground } from '@/components/landing/confetti'
import { HeroDescription } from './hero-description'
import { HeroLogo } from './hero-logo'
import { useLocalDemos } from './local-demo-provider'
import type { GuidePhase } from './hero-guide-star'
import { useLocale, useTranslations } from 'next-intl'
import { motion } from 'framer-motion'
import { useEntranceMotion } from '@/hooks/use-entrance-motion'

/**
 * Renders the animated hero section with branding, messaging, and CTAs.
 *
 * @returns The hero section occupying the top of the landing page.
 */
export default function Hero() {
  const locale = useLocale() === 'zh' ? 'zh' : 'en'
  return <LocalizedHero key={locale} locale={locale} />
}

/** The logo and the passive rotation both rewrite the paragraph currently on screen. */
function LocalizedHero({ locale }: { locale: DemoLocale }) {
  const [intro, setIntro] = useState({
    recent: [] as string[],
    fromLogo: false,
    generated: false,
  })
  const lastRun = useLocalDemos()?.runs.description
  const manualRequest =
    lastRun?.request.locale === locale ? lastRun.request : undefined
  const [guide, setGuide] = useState<{
    request: DemoRequest
    phase: GuidePhase
  }>()
  const guidePhase =
    guide && guide.request === manualRequest ? guide.phase : 'approaching'
  const onGuidePhase = useCallback(
    (phase: GuidePhase) => {
      if (manualRequest) setGuide({ request: manualRequest, phase })
    },
    [manualRequest]
  )

  const t = useTranslations('hero')
  const tSite = useTranslations('siteConfig')
  const entranceMotion = useEntranceMotion()
  const original = t('subcopy')
  const request = useMemo<DescriptionRequest>(
    () => ({
      kind: 'description',
      locale,
      input: original,
      ...(intro.recent.length > 0 && { recent: intro.recent }),
    }),
    [locale, original, intro.recent]
  )
  const rememberLine = useCallback(
    (value: string | null, fromLogo: boolean) => {
      setIntro((current) => {
        const text =
          value ??
          (t.raw('fallbacks') as string[]).find(
            (line) => !current.recent.includes(line)
          )
        if (!text || current.recent[0] === text) return current
        return {
          recent: [text, ...current.recent].slice(0, descriptionHistoryLimit),
          fromLogo,
          generated: value !== null,
        }
      })
    },
    [t]
  )

  const containerVariants = {
    still: { opacity: 1, transition: { duration: 0 } },
    visible: {
      opacity: [0, 1],
      transition: {
        staggerChildren: 0.1,
      },
    },
  }

  const itemVariants = {
    still: { y: 0, opacity: 1, transition: { duration: 0 } },
    visible: {
      y: [20, 0],
      opacity: [0, 1],
      transition: {
        duration: 0.5,
      },
    },
  }

  return (
    <section
      id="hero"
      className="
        relative flex scroll-mt-16
        min-h-[calc(100vh-56px)]
        supports-[height:100dvh]:min-h-[calc(100dvh-56px)]
        flex-col items-center justify-center
        pt-2 sm:pt-10 md:pt-24
        supports-[padding:max(0px)]:pt-[max(2rem,env(safe-area-inset-top))]
        pb-16 md:pb-32
      "
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 top-0 -z-10 h-full w-full bg-background"
      >
        <div className="absolute bottom-auto left-auto right-0 top-0 h-[500px] w-[500px] -translate-x-[30%] translate-y-[20%] rounded-full bg-[rgba(128,0,128,0.2)] opacity-50 blur-[80px]"></div>
        <ConfettiBackground />
      </div>
      <div className="container px-4 text-center">
        <motion.div
          className="mx-auto flex max-w-4xl flex-col items-center"
          variants={containerVariants}
          initial={false}
          animate={entranceMotion ? 'visible' : 'still'}
        >
          <motion.div className="relative z-10" variants={itemVariants}>
            <HeroLogo
              request={request}
              guidePhase={guidePhase}
              onGuidePhase={onGuidePhase}
            />
          </motion.div>
          <motion.h1
            className="font-headline text-4xl font-black tracking-tighter sm:text-6xl md:text-8xl"
            variants={itemVariants}
          >
            {tSite('name')}
          </motion.h1>
          <motion.p
            className="mt-4 font-headline text-xl font-bold tracking-tight sm:text-2xl md:text-4xl"
            variants={itemVariants}
          >
            {t('tagline')}
          </motion.p>
          <motion.div className="mt-6 w-full max-w-2xl" variants={itemVariants}>
            <HeroDescription
              guidePhase={guidePhase}
              onGuidePhase={onGuidePhase}
              request={request}
              fromLogo={intro.fromLogo}
              generated={intro.generated}
              onLineChange={rememberLine}
            />
          </motion.div>
          <motion.div
            className="mt-2 flex w-full flex-wrap justify-center gap-2.5 sm:mt-3 sm:gap-4"
            variants={itemVariants}
          >
            <Button
              asChild
              size="lg"
              className="w-full max-w-56 px-4 transition-transform motion-safe:hover:scale-105 min-[375px]:w-auto sm:px-8"
            >
              <Link href={heroContent.primaryCta.href}>{t('primaryCta')}</Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="w-full max-w-56 px-4 transition-transform motion-safe:hover:scale-105 min-[375px]:w-auto sm:px-8"
            >
              <Link href={heroContent.secondaryCta.href}>
                {t('secondaryCta')}
              </Link>
            </Button>
          </motion.div>
          <motion.div variants={itemVariants}>
            <Link
              href={heroContent.primaryCta.href}
              aria-label={t('primaryCta')}
              className="group mt-10 hidden h-10 w-6 items-start justify-center rounded-full border-2 border-foreground/50 transition-colors hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:flex"
            >
              <span
                aria-hidden="true"
                className="mt-2 h-2 w-1 rounded-full bg-foreground/50 motion-safe:animate-scroll-down transition-colors group-hover:bg-foreground"
              />
            </Link>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}
