'use client'

import { useMemo, useRef, useState } from 'react'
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

/** Show one accessible copy throughout preparation, the wipe, and the finished line. */
export function HeroRewriteText({
  original,
  line,
  locale,
  animate,
  working,
  requested,
  fromLogo,
}: {
  original: string
  line: string
  locale: DemoLocale
  animate: boolean
  working: boolean
  requested: boolean
  fromLogo: boolean
}) {
  const ink = useRef<HTMLSpanElement>(null)
  const text = line || original
  const excerpt = useMemo(
    () => (line ? twoSentenceExcerpt(line, locale) : original),
    [line, locale, original]
  )
  const [frame, setFrame] = useState<{ text: string; outgoing?: string }>({
    text,
  })
  const revealing = animate && !working
  if (frame.text !== text) {
    setFrame(revealing ? { text, outgoing: frame.text } : { text })
  } else if (!revealing && frame.outgoing) {
    setFrame({ text })
  }

  const cooking = animate && working
  const separateReadingCopy = cooking || excerpt !== text
  const copy =
    line || cooking ? (
      <>
        {separateReadingCopy && <span className="sr-only">{text}</span>}
        <span
          ref={ink}
          data-requested={requested && cooking ? '' : undefined}
          className={[line && 'hero-generated', cooking && 'hero-cooking']
            .filter(Boolean)
            .join(' ')}
          aria-hidden={separateReadingCopy || undefined}
        >
          {cooking
            ? excerpt
                .split(
                  requested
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
      </>
    ) : (
      text
    )

  const outgoing = frame.outgoing
  if (!outgoing || !revealing)
    return (
      <>
        {copy}
        {cooking && requested && <HeroInkFlight to="pen" />}
      </>
    )
  return (
    <span
      className="hero-rewrite"
      data-from-logo={fromLogo || undefined}
      key={text}
    >
      <span aria-hidden="true" className="hero-rewrite-from">
        {outgoing === original ? (
          original
        ) : (
          <span className="hero-generated">
            {twoSentenceExcerpt(outgoing, locale)}
          </span>
        )}
      </span>
      <span
        className="hero-rewrite-in"
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget)
            setFrame((current) => (current.text === text ? { text } : current))
        }}
      >
        {copy}
      </span>
      <span aria-hidden="true" className="hero-rewrite-glint">
        <span className="hero-generated" data-ink={excerpt} />
      </span>
      {fromLogo && <HeroInkFlight to="words" ink={ink} locale={locale} />}
    </span>
  )
}
