'use client'

import { Sparkles } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState } from 'react'
import { ThemedLogo } from '@/components/common/themed-logo'
import { useVisibleMotion } from '@/hooks/use-visible-motion'
import type { DescriptionRequest } from '@/lib/demo/protocol'
import { useLocalDemos } from './local-demo-provider'
import type { GuidePhase } from './hero-guide-star'

/** Start each idle wiggle 4–7 seconds after the previous one began. */
function nextWiggleDelayMs() {
  return 4_000 + Math.round(Math.random() * 3_000)
}

type HeroLogoProps = {
  request: DescriptionRequest
  guidePhase: GuidePhase
  onGuidePhase: (phase: GuidePhase) => void
}

const artwork = (
  <ThemedLogo
    darkSrc="/images/dark-theme-logo.webp"
    lightSrc="/images/light-theme-logo.webp"
    alt=""
    width={150}
    height={150}
    className="hero-logo-art"
  />
)

/** Keep the original artwork until this device can offer a rewrite. */
export function HeroLogo(props: HeroLogoProps) {
  const demo = useLocalDemos()
  const run = demo?.runs.description
  const waitingForStar =
    run?.request.locale === props.request.locale &&
    props.guidePhase === 'approaching' &&
    run.error !== 'cancelled'
  const active =
    waitingForStar ||
    (demo && 'kind' in demo.state && demo.state.kind === 'hero')
  return (
    <div className="hero-logo-stage">
      {demo &&
      demo.modelCache !== 'checking' &&
      (demo.online || demo.modelCache === 'ready' || active) ? (
        <RewriteLogo {...props} demo={demo} active={Boolean(active)} />
      ) : (
        artwork
      )}
    </div>
  )
}

/** Opening the invitation never authorizes a model download. */
function RewriteLogo({
  request,
  guidePhase,
  onGuidePhase,
  demo,
  active,
}: HeroLogoProps & {
  demo: NonNullable<ReturnType<typeof useLocalDemos>>
  active: boolean
}) {
  const t = useTranslations('hero.logo')
  const panelId = useId()
  const statusId = `${panelId}-status`
  const controls = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const pointerInside = useRef(false)
  const hasWiggled = useRef(false)
  const [invitation, setInvitation] = useState<'closed' | 'preview' | 'pinned'>(
    'closed'
  )
  const [workingPhrase, setWorkingPhrase] = useState<'stirring' | 'sprinkling'>(
    'stirring'
  )
  const [nudging, setNudging] = useState(false)
  const visible = useVisibleMotion(trigger)
  const open = invitation !== 'closed'
  const { state } = demo
  const occupied =
    'kind' in state && state.kind !== 'hero' && state.kind !== 'description'
  const idle = visible && !open && !active && !occupied
  const run = demo.runs.description
  const last = run?.request.locale === request.locale ? run : undefined
  const result = last?.result

  /** Hover and focus can reveal the action without unpinning a tapped invitation. */
  function preview() {
    setInvitation((current) => (current === 'closed' ? 'preview' : current))
  }

  /** The logo and its callout are the same action for mouse, touch and keyboard. */
  function toggleRewrite() {
    setInvitation('pinned')
    if (active) {
      onGuidePhase(guidePhase === 'finished' ? 'cancelled' : 'returning')
      if ('kind' in state && state.kind === 'hero') demo.stop()
      return
    }
    if (occupied) return
    setWorkingPhrase(Math.random() < 0.5 ? 'stirring' : 'sprinkling')
    demo.run({
      ...request,
      modelAccess:
        demo.modelCache === 'ready' ? 'cache-only' : 'allow-download',
    })
  }

  useEffect(() => {
    if (!idle) {
      if (open) hasWiggled.current = true
      setNudging(false)
      return
    }
    let timer: number
    /** Measure the next interval from the start of this shake. */
    function wiggle() {
      hasWiggled.current = true
      setNudging(true)
      timer = window.setTimeout(wiggle, nextWiggleDelayMs())
    }
    // Let the hero finish its entrance before the first shake.
    timer = window.setTimeout(
      wiggle,
      hasWiggled.current ? nextWiggleDelayMs() : 650
    )
    return () => window.clearTimeout(timer)
  }, [idle, open])

  useEffect(() => {
    if (!open) return
    const dismissWithEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (controls.current?.contains(document.activeElement))
        trigger.current?.focus({ preventScroll: true })
      setInvitation('closed')
    }
    const dismissOutside = (event: PointerEvent) => {
      if (!active && !controls.current?.contains(event.target as Node))
        setInvitation('closed')
    }
    document.addEventListener('keydown', dismissWithEscape)
    document.addEventListener('pointerdown', dismissOutside)
    return () => {
      document.removeEventListener('keydown', dismissWithEscape)
      document.removeEventListener('pointerdown', dismissOutside)
    }
  }, [open, active])

  let label = t('invite')
  let announcement = ''
  if (active) {
    label = t(workingPhrase)
    announcement = label
    if (state.phase === 'running' || result || last?.error)
      announcement = t('writing')
    else if (last?.request.modelAccess === 'allow-download')
      announcement = t('downloading')
  } else if (occupied) {
    label = t('occupied')
  } else if (
    last?.error === 'cancelled' ||
    guidePhase === 'returning' ||
    guidePhase === 'cancelled'
  ) {
    label = t('again')
    announcement = t('stopped')
  } else if (result?.kind === 'description' && result.value) {
    announcement = t('updated', { line: result.value })
  }

  const ellipsis = active ? label.match(/[.…]+$/u)?.[0] : undefined

  return (
    <div
      ref={controls}
      className="hero-vibe-controls"
      onPointerEnter={(event) => {
        if (event.pointerType === 'touch') return
        pointerInside.current = true
        preview()
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'touch') return
        pointerInside.current = false
        if (!event.currentTarget.contains(document.activeElement))
          setInvitation((current) =>
            current === 'preview' ? 'closed' : current
          )
      }}
      onBlur={(event) => {
        if (!active && !event.currentTarget.contains(event.relatedTarget))
          setInvitation((current) =>
            current !== 'closed' && pointerInside.current ? 'preview' : 'closed'
          )
      }}
    >
      <button
        type="button"
        ref={trigger}
        id="hero-vibe-logo"
        className="hero-vibe-trigger"
        aria-label={active ? `${t('hint')} · ${label}` : t('options')}
        aria-describedby={active ? statusId : undefined}
        aria-controls={panelId}
        aria-expanded={open}
        data-nudge={idle && nudging}
        onAnimationEnd={(event) => {
          if (event.animationName === 'hero-logo-wiggle') setNudging(false)
        }}
        onFocus={preview}
        onClick={toggleRewrite}
      >
        {artwork}
        {idle && (
          <span className="hero-vibe-prompt" aria-hidden="true">
            <span className="[@media(pointer:coarse)]:hidden">
              {t('clickMe')}
            </span>
            <span className="hidden [@media(pointer:coarse)]:inline">
              {t('tapMe')}
            </span>
          </span>
        )}
        <span className="hero-vibe-hint">
          <Sparkles size={12} aria-hidden="true" />
          {t('hint')}
        </span>
      </button>
      <div className="hero-vibe-panel" id={panelId} hidden={!open}>
        <div className="hero-vibe-note">
          <button
            type="button"
            className="block min-h-11 w-full rounded-[inherit] px-3 py-0.5"
            aria-controls="hero-intro"
            aria-describedby={active ? statusId : undefined}
            aria-label={active ? label : undefined}
            disabled={occupied}
            onMouseDown={(event) => {
              if (
                event.button !== 0 ||
                !controls.current?.contains(document.activeElement)
              )
                return
              // Safari can blur the logo before delivering a tap to this disclosure.
              event.preventDefault()
              event.currentTarget.focus({ preventScroll: true })
            }}
            onClick={toggleRewrite}
          >
            <span className="block text-[0.8125rem] font-semibold leading-5 text-primary">
              {ellipsis ? (
                <>
                  {label.slice(0, -ellipsis.length)}
                  <span className="hero-cooking-ellipsis">{ellipsis}</span>
                </>
              ) : (
                label
              )}
            </span>{' '}
            {occupied && (
              <span className="block text-xs leading-4 text-muted-foreground">
                {t('wait')}
              </span>
            )}
          </button>
        </div>
      </div>
      <span id={statusId} className="sr-only">
        {t('stopHint')}
      </span>
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  )
}
