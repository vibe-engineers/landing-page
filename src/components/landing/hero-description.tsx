'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { PenLine, Sparkles } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useVisibleMotion } from '@/hooks/use-visible-motion'
import { DemoFailure } from '@/lib/demo/session'
import type { DescriptionRequest } from '@/lib/demo/protocol'
import { useLocalDemos } from './local-demo-provider'
import { HeroRewriteText } from './hero-rewrite-text'

const readingTime = 30_000

/** The exported description also serves first visits, reduced motion, and failed model runs. */
export function HeroDescription({
  request,
  fromLogo,
  onLineChange,
}: {
  request: DescriptionRequest
  fromLogo: boolean
  onLineChange: (text: string, fromLogo: boolean) => void
}) {
  const { locale, input: original } = request
  const line = request.recent?.[0] ?? ''
  const t = useTranslations('hero')
  const demos = useLocalDemos()
  const eligible = Boolean(demos)
  const session = demos?.descriptionSession
  const suspend = demos?.suspendDescription
  const region = useRef<HTMLParagraphElement>(null)
  const visible = useVisibleMotion(region, eligible)
  const [heldIntro, setHeldIntro] = useState<string | null>(null)
  const paused = heldIntro !== null
  const resumeRequested = useRef(false)
  const creditId = useId()
  const [creditState, setCreditState] = useState<
    'closed' | 'preview' | 'pinned'
  >('closed')
  const run = demos?.runs.description
  const last = run?.request.locale === locale ? run : undefined
  const state = demos?.state
  const activeKind = state && 'kind' in state ? state.kind : undefined
  const requested = activeKind === 'hero' && Boolean(last)
  const working = requested || activeKind === 'description'
  const result = last?.result
  const manualStopped = Boolean(
    last?.error || (result?.kind === 'description' && result.value === null)
  )
  const canRotate = Boolean(session && visible && !manualStopped)
  const credit = t('descriptionCredit')
  const controlClass =
    'inline-flex min-h-[var(--credit-target)] items-center justify-center gap-1.5 rounded px-2 font-medium hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring [@media(pointer:coarse)]:text-sm'

  /** Hover and keyboard focus can preview the credit without closing a tapped disclosure. */
  function previewCredit() {
    setCreditState((current) => (current === 'closed' ? 'preview' : current))
  }

  /** Hold the visible result, or ask for the next one as soon as the visitor switches back on. */
  function toggleAutoRewrite() {
    resumeRequested.current = paused
    setHeldIntro(paused ? null : line)
  }

  const showCredit = creditState !== 'closed'
  useEffect(() => {
    if (!showCredit) return
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setCreditState('closed')
    }
    document.addEventListener('keydown', dismiss)
    return () => document.removeEventListener('keydown', dismiss)
  }, [showCredit])

  useEffect(() => {
    if (result?.kind === 'description' && result.value)
      onLineChange(result.value, true)
  }, [result, onLineChange])

  useEffect(() => {
    const resume = resumeRequested.current
    resumeRequested.current = false
    if (!session || !suspend || !visible || paused || manualStopped) return
    let retired = false
    let pending = false
    let declined = false
    let timer: number | undefined
    const generate = async () => {
      pending = true
      try {
        const result = await session.run(request)
        if (retired || result.kind !== 'description') return
        if (result.value !== null) {
          onLineChange(result.value, false)
        } else if (declined) {
          suspend()
        } else {
          declined = true
          timer = window.setTimeout(generate, readingTime)
        }
      } catch (error) {
        if (retired) return
        if (
          error instanceof DemoFailure &&
          (error.reason === 'busy' || error.reason === 'cancelled')
        ) {
          timer = window.setTimeout(generate, readingTime)
        } else {
          suspend(error instanceof DemoFailure ? error.reason : 'run')
        }
      } finally {
        pending = false
      }
    }
    if (resume) void generate()
    else timer = window.setTimeout(generate, line ? readingTime : 1_200)
    return () => {
      retired = true
      window.clearTimeout(timer)
      if (pending) session.cancelDescription()
    }
  }, [
    session,
    suspend,
    visible,
    paused,
    request,
    line,
    manualStopped,
    onLineChange,
  ])

  return (
    <div className="hero-intro-block grid content-center text-base leading-6 text-foreground/80 sm:text-lg md:text-xl">
      <p
        ref={region}
        id="hero-intro"
        aria-busy={working}
        className="text-balance"
      >
        <HeroRewriteText
          original={original}
          line={line}
          locale={locale}
          animate={visible && (requested || line !== heldIntro)}
          working={working}
          requested={requested}
          fromLogo={fromLogo}
        />
      </p>
      <div
        className="text-xs leading-4 text-muted-foreground"
        onPointerLeave={(event) => {
          if (!event.currentTarget.contains(document.activeElement))
            setCreditState((current) =>
              current === 'preview' ? 'closed' : current
            )
        }}
      >
        <div className="flex min-h-[var(--credit-target)] items-center justify-center">
          {requested ? (
            <span aria-hidden="true" className="hero-writing-cue">
              <PenLine size={16} />
              {t(
                state?.phase === 'running' ? 'logo.writing' : 'logo.preparing'
              )}
            </span>
          ) : (
            line && (
              <>
                <button
                  type="button"
                  className={controlClass}
                  aria-label={credit}
                  aria-controls={creditId}
                  aria-expanded={showCredit}
                  onPointerEnter={(event) => {
                    if (event.pointerType === 'mouse') previewCredit()
                  }}
                  onFocus={previewCredit}
                  onBlur={() => setCreditState('closed')}
                  onClick={() =>
                    setCreditState((current) =>
                      current === 'pinned' ? 'closed' : 'pinned'
                    )
                  }
                >
                  <Sparkles size={13} aria-hidden="true" /> VibeGen
                </button>
                {canRotate && (
                  <>
                    <span
                      aria-hidden="true"
                      className="h-3 w-px bg-muted-foreground/40"
                    />
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!paused}
                      className={`group ${controlClass}`}
                      aria-controls="hero-intro"
                      onClick={toggleAutoRewrite}
                    >
                      {t('autoRewrite')}
                      <span
                        aria-hidden="true"
                        className="min-w-7 rounded-full border border-current px-1 text-center text-xs leading-4 group-aria-checked:bg-primary/10 group-aria-checked:text-primary"
                      >
                        {t(paused ? 'autoRewriteOff' : 'autoRewriteOn')}
                      </span>
                    </button>
                  </>
                )}
              </>
            )
          )}
        </div>
        <div className="min-h-4">
          {line && !requested && (
            <p
              id={creditId}
              role="tooltip"
              hidden={!showCredit}
              className="text-balance"
            >
              {credit}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
