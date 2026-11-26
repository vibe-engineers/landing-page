'use client'

import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react'
import type { DemoLocale } from '@/lib/demo/protocol'
import { Sparkle } from 'lucide-react'

/** Measure the typeset words once, ignoring anything outside the two displayed lines. */
function visibleWords(ink: HTMLElement, locale: DemoLocale) {
  const node = ink.firstChild
  const range = document.createRange()
  if (node?.nodeType !== Node.TEXT_NODE || !range.getClientRects) return []
  const text = node.textContent ?? ''
  const bounds = ink.getBoundingClientRect()
  const font = getComputedStyle(ink)
  const lastLine = bounds.bottom - (parseFloat(font.lineHeight) || 24)
  const ellipsisWidth =
    ink.scrollHeight > ink.clientHeight + 1
      ? parseFloat(font.fontSize) || 16
      : 0
  const segments =
    typeof Intl.Segmenter === 'function'
      ? Array.from(
          new Intl.Segmenter(locale, { granularity: 'word' }).segment(text)
        ).filter((part) => part.isWordLike)
      : Array.from(
          text.matchAll(/\p{Script=Han}|[\p{Script=Latin}\p{N}]+/gu),
          (match) => ({ index: match.index, segment: match[0] })
        )
  const words = segments.flatMap(({ index, segment }) => {
    if (locale === 'en' && segment.length < 3 && segment !== 'AI') return []
    range.setStart(node, index)
    range.setEnd(node, index + segment.length)
    const rects = range.getClientRects()
    const rect = rects[0]
    if (
      rects.length !== 1 ||
      !rect.width ||
      rect.width > bounds.width * 0.25 ||
      rect.top < bounds.top - 1 ||
      rect.bottom > bounds.bottom + 1 ||
      rect.left < bounds.left ||
      rect.right >
        bounds.right - (rect.bottom > lastLine ? ellipsisWidth : 0) + 0.5
    )
      return []
    const position = (rect.left + rect.width / 2 - bounds.left) / bounds.width
    return [{ word: segment, rect, position }]
  })
  // Favour a word like “conditions” over “could” when both would land nearby.
  const substantial = words.filter(
    ({ word }) =>
      word === 'AI' ||
      (word.length >= (locale === 'en' ? 5 : 2) &&
        !/^(?:could|should|would|whether)$/i.test(word))
  )
  let remaining = substantial.length >= 2 ? substantial : words
  const selected = []
  for (const slot of bounds.width < 480
    ? [0.27, 0.73]
    : [0.18, 0.4, 0.62, 0.84]) {
    if (!remaining.length) break
    const target = remaining.reduce((best, item) =>
      Math.abs(item.position - slot) < Math.abs(best.position - slot)
        ? item
        : best
    )
    selected.push(target)
    remaining = remaining.filter(
      (item) =>
        item.word !== target.word &&
        Math.abs(item.position - target.position) >= 0.12
    )
  }
  return selected
}

type FlyingWord = { word: string; style: CSSProperties }

/** A curved path through the side gutter keeps the heading and touch targets clear. */
function trajectory(
  stage: DOMRect,
  logo: DOMRect,
  target: DOMRect,
  guide: boolean
): CSSProperties {
  const x = target.left + target.width / 2 - stage.left
  const y = target.top + target.height / 2 - stage.top
  const position = x / stage.width
  const side = position < 0.5 ? -1 : 1
  const startX = logo.left + logo.width * (0.5 + side * 0.09) - stage.left
  const startY = logo.top + logo.height * 0.46 - stage.top
  // On desktop the invitation sits to the right of the box. Leave below its edge.
  const lift =
    side > 0 && window.matchMedia('(min-width: 40rem)').matches ? 32 : -28
  const margin = target.width / 2 + 6
  const gutter = Math.max(
    margin - stage.left,
    Math.min(
      document.documentElement.clientWidth - stage.left - margin,
      side < 0 ? -24 : stage.width + 24
    )
  )
  const path = `M ${startX} ${startY}
    C ${startX + (gutter - startX) * 0.48} ${startY + lift}, ${gutter} ${startY + lift * 0.45}, ${gutter} ${startY + (y - startY) * 0.46}
    C ${gutter} ${y - 25}, ${gutter} ${y - 12}, ${x} ${y}`.replace(/\s+/g, ' ')
  // The 210%-wide reveal mask moves its leading edge across 110% of the paragraph.
  const landing = guide ? 0.32 : (position + 0.065) / 1.1
  const travel = Math.min(landing, 0.39)
  return {
    offsetPath: `path("${path}")`,
    '--launch': landing - travel,
    '--travel': travel,
    '--bank': `${side * 12}deg`,
  } as CSSProperties
}

type FlightTarget =
  | { to: 'pen' }
  | { to: 'words'; ink: RefObject<HTMLSpanElement>; locale: DemoLocale }

/** Guide the click to the writing pen, or deliver a few words from the returned sentence. */
export function HeroInkFlight(props: FlightTarget) {
  const guide = props.to === 'pen'
  const ink = !guide ? props.ink : undefined
  const locale = !guide ? props.locale : undefined
  const layer = useRef<HTMLSpanElement>(null)
  const [words, setWords] = useState<FlyingWord[]>([])
  useLayoutEffect(() => {
    const stage = layer.current?.getBoundingClientRect()
    const logo = document
      .getElementById('hero-vibe-logo')
      ?.getBoundingClientRect()
    if (
      !stage?.width ||
      !logo?.width ||
      logo.bottom < 0 ||
      logo.top > window.innerHeight ||
      stage.top <= logo.top
    )
      return
    if (guide) {
      const pen = layer.current
        ?.closest('.hero-intro-block')
        ?.querySelector('.hero-writing-cue svg')
      if (pen)
        setWords([
          {
            word: '',
            style: trajectory(stage, logo, pen.getBoundingClientRect(), true),
          },
        ])
    } else if (ink?.current && locale) {
      setWords(
        visibleWords(ink.current, locale).map(({ word, rect }) => ({
          word,
          style: trajectory(stage, logo, rect, false),
        }))
      )
    }
    // Reflow invalidates the measured destinations. The ordinary text reveal keeps going.
    const clear = () => setWords([])
    window.addEventListener('resize', clear, { once: true })
    document.fonts?.addEventListener('loadingdone', clear, { once: true })
    return () => {
      window.removeEventListener('resize', clear)
      document.fonts?.removeEventListener('loadingdone', clear)
    }
  }, [guide, ink, locale])

  return (
    <span
      ref={layer}
      aria-hidden="true"
      className={guide ? 'hero-writing-flight' : 'hero-word-flight'}
    >
      {words.map(({ word, style }) => (
        <span className="hero-flying-word" key={word} style={style}>
          {guide ? <Sparkle size={20} fill="currentColor" /> : word}
        </span>
      ))}
    </span>
  )
}
