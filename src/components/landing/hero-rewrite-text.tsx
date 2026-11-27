'use client'

import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { DemoLocale } from '@/lib/demo/protocol'
import { introSentences } from '@/lib/demo/intro-sentences'
import { HeroInkFlight } from './hero-ink-flight'

/** Keep whole sentences in both languages and leave visual line wrapping to the browser. */
function twoSentenceExcerpt(text: string, locale: DemoLocale) {
  const sentences = introSentences(text, locale)
  if (sentences.length <= 2) return text
  return (
    sentences
      .slice(0, 2)
      .join('')
      .trimEnd()
      .replace(/[.!?。！？]+$/u, '') + '…'
  )
}

type WordMotion = 'manual' | 'automatic'

const layerClasses = {
  current: undefined,
  outgoing: 'hero-rewrite-from',
  incoming: 'hero-rewrite-in',
} as const

/** A sentence owns its word animations even when the reveal starts masking it. */
function HeroSentence({
  text,
  generated,
  locale,
  animate,
  activity,
  layer,
  fromLogo,
  onRevealed,
}: {
  text: string
  generated: boolean
  locale: DemoLocale
  animate: boolean
  activity?: WordMotion
  layer: keyof typeof layerClasses
  fromLogo: boolean
  onRevealed: (text: string) => void
}) {
  const ink = useRef<HTMLSpanElement>(null)
  const excerpt = useMemo(
    () => (generated ? twoSentenceExcerpt(text, locale) : text),
    [generated, text, locale]
  )
  const outgoing = layer === 'outgoing'
  const incoming = layer === 'incoming'
  const [motion, setMotion] = useState(activity)
  if (activity && motion !== activity) setMotion(activity)
  else if (!animate && motion) setMotion(undefined)
  const settling = Boolean(motion && !activity && animate)

  useLayoutEffect(() => {
    if (!settling) return
    const animations = ink.current?.getAnimations?.({ subtree: true }) ?? []
    if (!animations.length) {
      if (!outgoing) setMotion(undefined)
      return
    }
    // Keep the phase and stagger of each CSS animation. A delayed word needn't start a hop.
    const loops = animations.flatMap(({ effect }) =>
      effect?.getTiming().iterations === Infinity ? [effect] : []
    )
    for (const effect of loops) {
      const { currentIteration, progress } = effect.getComputedTiming()
      effect.updateTiming({
        iterations: (currentIteration ?? 0) + (progress ? 1 : 0),
      })
    }
    let retired = false
    // Keep the outgoing line's word boundaries (and wrapping) until the wipe is over.
    if (!outgoing) {
      void Promise.allSettled(
        animations.map((animation) => animation.finished)
      ).then(() => {
        if (!retired) setMotion(undefined)
      })
    }
    return () => {
      retired = true
      // A second click can restart the same words before their landing finishes.
      for (const effect of loops) effect.updateTiming({ iterations: Infinity })
    }
  }, [settling, outgoing])

  const manual = motion === 'manual'
  const separateReadingCopy = Boolean(motion) || excerpt !== text
  return (
    <>
      <span
        className={layerClasses[layer]}
        aria-hidden={outgoing || undefined}
        onAnimationEnd={
          incoming
            ? (event) => {
                if (event.target === event.currentTarget) onRevealed(text)
              }
            : undefined
        }
      >
        {!outgoing && separateReadingCopy && (
          <span className="sr-only">{text}</span>
        )}
        <span
          ref={ink}
          data-requested={manual ? '' : undefined}
          data-settling={settling || undefined}
          className={[generated && 'hero-generated', motion && 'hero-cooking']
            .filter(Boolean)
            .join(' ')}
          aria-hidden={separateReadingCopy || undefined}
        >
          {motion
            ? excerpt
                .split(
                  manual
                    ? /(\b(?:AI|Python|TypeScript|conditions?|functions?|retry|retries|results?)\b|人工智能|模型|条件|函数|重试|结果)/iu
                    : /(\bAI\b|\bPython\b|\bTypeScript\b|人工智能|模型)/iu
                )
                .map((part, index) =>
                  index % 2 ? (
                    <span key={index} className="hero-magic-word">
                      {part}
                    </span>
                  ) : (
                    part
                  )
                )
            : excerpt}
        </span>
      </span>
      {incoming && (
        <span aria-hidden="true" className="hero-rewrite-glint">
          <span className="hero-generated" data-ink={excerpt} />
        </span>
      )}
      {incoming && fromLogo && <HeroInkFlight ink={ink} locale={locale} />}
    </>
  )
}

/** Keep the previous sentence in place while the new sentence sweeps across it. */
export function HeroRewriteText({
  original,
  line,
  locale,
  animate,
  held,
  working,
  requested,
  fromLogo,
}: {
  original: string
  line: string
  locale: DemoLocale
  animate: boolean
  held: boolean
  working: boolean
  requested: boolean
  fromLogo: boolean
}) {
  const text = line || original
  const [frame, setFrame] = useState<{ text: string; outgoing?: string }>({
    text,
  })
  const revealing = animate && !working && !held
  if (frame.text !== text) {
    setFrame(revealing ? { text, outgoing: frame.text } : { text })
  } else if (!revealing && frame.outgoing) {
    setFrame({ text })
  }
  const outgoing = revealing ? frame.outgoing : undefined
  const activity =
    animate && working && (requested || !held)
      ? requested
        ? 'manual'
        : 'automatic'
      : undefined

  /** Ignore an animation ending after a newer result has taken its place. */
  function finish(revealed: string) {
    setFrame((current) =>
      current.text === revealed ? { text: revealed } : current
    )
  }

  return (
    <span
      className="hero-rewrite"
      data-from-logo={(outgoing && fromLogo) || undefined}
    >
      {(outgoing ? [outgoing, text] : [text]).map((sentence) => (
        <HeroSentence
          key={sentence}
          text={sentence}
          generated={sentence === text ? Boolean(line) : sentence !== original}
          locale={locale}
          animate={animate}
          activity={sentence === text ? activity : undefined}
          layer={
            sentence === outgoing
              ? 'outgoing'
              : outgoing
                ? 'incoming'
                : 'current'
          }
          fromLogo={fromLogo}
          onRevealed={finish}
        />
      ))}
    </span>
  )
}
