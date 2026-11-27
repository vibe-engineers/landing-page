'use client'

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react'
import type { DemoLocale, DemoRequest } from '@/lib/demo/protocol'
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
function flightPath(stage: DOMRect, logo: DOMRect, target: DOMRect) {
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
  return path
}

/** Reversing the same animation also works while the outbound spark is still in flight. */
export function HeroGuideStar({
  request,
  returning,
  onReturned,
}: {
  request: DemoRequest
  returning: boolean
  onReturned: (request: DemoRequest) => void
}) {
  const layer = useRef<HTMLSpanElement>(null)
  const star = useRef<HTMLSpanElement>(null)
  const trail = useRef<SVGGElement>(null)
  const trace = useRef<SVGPathElement>(null)
  const pathId = useId()
  const flight = useRef<Animation[]>([])
  useLayoutEffect(() => {
    const element = star.current
    const stage = layer.current
    const logo = document.getElementById('hero-vibe-logo')
    if (!element?.animate || !stage || !logo) return

    let landing: { x: number; y: number } | undefined
    const position = () => {
      const bounds = stage.getBoundingClientRect()
      const origin = logo.getBoundingClientRect()
      const ink = stage.parentElement?.querySelector(
        '.hero-cooking[data-requested]'
      )
      if (
        !bounds.width ||
        !bounds.height ||
        !origin.width ||
        origin.bottom < 0 ||
        origin.top > innerHeight ||
        bounds.top <= origin.top
      )
        return false
      // The word spans may finish settling before the star returns. Retain their
      // relative landing point so a resize or font load can still remeasure the curve.
      if (ink) {
        const word = ink
          .querySelector('.hero-magic-word')
          ?.getBoundingClientRect()
        landing =
          word && word.top >= bounds.top - 2 && word.bottom <= bounds.bottom + 2
            ? {
                x: (word.left + word.width / 2 - bounds.left) / bounds.width,
                y: (word.top + word.height / 2 - bounds.top) / bounds.height,
              }
            : { x: 0.5, y: 0.5 }
      }
      if (!landing) return false
      const target = new DOMRect(
        bounds.left + landing.x * bounds.width - 10,
        bounds.top + landing.y * bounds.height,
        20,
        0
      )
      const path = flightPath(bounds, origin, target)
      element.style.offsetPath = `path("${path}")`
      trace.current?.setAttribute('d', path)
      return true
    }

    if (!position()) return
    const timing = {
      duration: 1200,
      easing: 'ease-in-out',
      fill: 'both',
    } as const
    const fadeIn = { offset: 0.1, opacity: 1 }
    const fadeOut = { offset: 0.9, opacity: 1 }
    const animations = [
      element.animate(
        [
          { offsetDistance: '0%', opacity: 0 },
          fadeIn,
          fadeOut,
          { offsetDistance: '100%', opacity: 0 },
        ],
        timing
      ),
    ]
    // One normalized dash moves along the exact path the star follows, in either direction.
    if (trail.current?.animate) {
      animations.push(
        trail.current.animate(
          [
            { strokeDashoffset: '0', opacity: 0 },
            fadeIn,
            fadeOut,
            { strokeDashoffset: '-100', opacity: 0 },
          ],
          timing
        )
      )
    }
    flight.current = animations
    const reposition = () => {
      if (!position()) animations.forEach((animation) => animation.cancel())
    }
    window.addEventListener('resize', reposition)
    document.fonts?.addEventListener('loadingdone', reposition)
    return () => {
      animations.forEach((animation) => animation.cancel())
      flight.current = []
      window.removeEventListener('resize', reposition)
      document.fonts?.removeEventListener('loadingdone', reposition)
    }
  }, [request])

  useLayoutEffect(() => {
    if (!returning) return
    const returningAnimations = flight.current.filter(
      (animation) => animation.playState !== 'idle'
    )
    for (const animation of returningAnimations) animation.reverse()
    let retired = false
    void Promise.allSettled(
      returningAnimations.map((animation) => animation.finished)
    ).then(() => {
      if (!retired) onReturned(request)
    })
    return () => {
      retired = true
    }
  }, [returning, request, onReturned])

  return (
    <span
      ref={layer}
      aria-hidden="true"
      className="hero-writing-flight"
      data-returning={returning || undefined}
    >
      <svg className="hero-star-trail" aria-hidden="true" focusable="false">
        <defs>
          <path id={pathId} ref={trace} pathLength="100" />
        </defs>
        <g ref={trail}>
          <use href={`#${pathId}`} />
          <use href={`#${pathId}`} />
          <use href={`#${pathId}`} />
        </g>
      </svg>
      <span ref={star} className="hero-guide-star">
        <Sparkle size={20} fill="currentColor" />
      </span>
    </span>
  )
}

/** Deliver a few words from the returned sentence to their final typeset positions. */
export function HeroInkFlight({
  ink,
  locale,
}: {
  ink: RefObject<HTMLSpanElement>
  locale: DemoLocale
}) {
  const layer = useRef<HTMLSpanElement>(null)
  const [words, setWords] = useState<FlyingWord[]>([])
  useLayoutEffect(() => {
    const stage = layer.current?.getBoundingClientRect()
    const logo = document
      .getElementById('hero-vibe-logo')
      ?.getBoundingClientRect()
    if (
      !ink.current ||
      !stage?.width ||
      !logo?.width ||
      logo.bottom < 0 ||
      logo.top > window.innerHeight ||
      stage.top <= logo.top
    )
      return

    setWords(
      visibleWords(ink.current, locale).map(({ word, rect, position }) => {
        // The 210%-wide reveal mask moves its leading edge across 110% of the paragraph.
        const landing = (position + 0.065) / 1.1
        const travel = Math.min(landing, 0.39)
        return {
          word,
          style: {
            offsetPath: `path("${flightPath(stage, logo, rect)}")`,
            '--launch': landing - travel,
            '--travel': travel,
            '--bank': position < 0.5 ? '-12deg' : '12deg',
          } as CSSProperties,
        }
      })
    )
    // Reflow invalidates the measured destinations. The ordinary text reveal keeps going.
    const clear = () => setWords([])
    window.addEventListener('resize', clear, { once: true })
    document.fonts?.addEventListener('loadingdone', clear, { once: true })
    return () => {
      window.removeEventListener('resize', clear)
      document.fonts?.removeEventListener('loadingdone', clear)
    }
  }, [ink, locale])

  return (
    <span ref={layer} aria-hidden="true" className="hero-word-flight">
      {words.map(({ word, style }) => (
        <span className="hero-flying-word" key={word} style={style}>
          {word}
        </span>
      ))}
    </span>
  )
}
