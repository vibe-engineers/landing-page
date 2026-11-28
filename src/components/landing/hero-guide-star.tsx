'use client'

import { useLayoutEffect, useRef } from 'react'
import { flightPath } from './hero-ink-flight'

export type GuidePhase =
  'approaching' | 'weaving' | 'returning' | 'cancelled' | 'finished'
type Motion = 'travel' | 'return' | 'fade'
type Point = { x: number; y: number }
type Sample = Point & { time: number }

const approachMs = 1200
const loopMs = 4400
const fadeMs = 640
const sparkle =
  'M0 -1 Q.15 -.15 1 0 Q.15 .15 0 1 Q-.15 .15 -1 0 Q-.15 -.15 0 -1Z'
// Stable offsets keep the dust scattered even on the straight part of the flight.
const trailMs = 620
const dustCount = 44
const dust = Array.from({ length: dustCount }, (_, i) => {
  const age = i / (dustCount - 1)
  return {
    delay: 10 + age * (trailMs - 10),
    dx: Math.sin(i * 4.1) * (1.5 + age * 6),
    dy: Math.cos(i * 2.6) * (2 + age * 6),
    size: (1 - age * 0.56) * (i % 4 === 0 ? 3.4 : 2.2),
    opacity: 0.94 - age * 0.58,
  }
})

/** Ease travel to and from a stationary endpoint. */
function ease(t: number) {
  return t * t * (3 - 2 * t)
}

/** Follow the printed lines even when a short rewrite occupies only part of the paragraph. */
function textOrbit(layer: HTMLElement, bounds: DOMRect) {
  const ink = layer.parentElement?.querySelector(
    '.hero-cooking, .hero-rewrite-in .hero-generated'
  )
  const range = document.createRange()
  if (ink) range.selectNodeContents(ink)
  const lines = Array.from(range.getClientRects?.() ?? []).filter(
    (rect) =>
      rect.width > 0 &&
      rect.height > 0 &&
      rect.top >= bounds.top - 2 &&
      rect.bottom <= bounds.bottom + 2
  )
  const first = lines[0]
  const left = first
    ? first.left - bounds.left + Math.min(12, first.width / 2)
    : bounds.width * 0.1
  const right = lines.length
    ? Math.max(...lines.map((rect) => rect.right)) - bounds.left - 4
    : bounds.width * 0.9
  return {
    left,
    span: Math.max(0, right - left),
    y: first ? first.top + first.height / 2 - bounds.top : bounds.height / 2,
  }
}

/** One moving head and a short position history keep the dust continuous through turns. */
export function HeroGuideStar({
  motion,
  onPhase,
}: {
  motion: Motion
  onPhase: (phase: GuidePhase) => void
}) {
  const field = useRef<SVGSVGElement>(null)
  const mode = useRef(motion)
  const canFly = useRef(false)
  useLayoutEffect(() => {
    mode.current = motion
  }, [motion])

  useLayoutEffect(() => {
    const svg = field.current!
    const layer = svg.parentElement!
    const logo = document.getElementById('hero-vibe-logo')
    const [curve, weave] = svg.querySelectorAll<SVGPathElement>('defs path')
    const head = svg.querySelector<SVGPathElement>('.hero-guide-star')!
    const grains = Array.from(
      svg.querySelectorAll<SVGPathElement>('.hero-star-dust')
    )
    let width = 0,
      height = 0,
      length = 0
    let weaveLength = 0
    let weaveSpeed = 0
    let approachEndSlope = 1
    let point: Point = { x: 0, y: 0 }
    let previous = point
    let arrival = false
    let returnedAt: number | undefined
    let returnMs = 0
    let fadeAt: number | undefined
    let frame: number
    let history: Sample[] = []
    let start: number | undefined
    let elapsed = 0
    let turnProgress = 0
    let lastDustAt = -Infinity

    // Store the turn in paragraph-relative coordinates so a resize can redraw its route.
    let turn: { x: number; y: number; dx: number; dy: number } | undefined
    /** Measure the box and visible ink only when the route changes. */
    function measure() {
      const bounds = layer.getBoundingClientRect()
      const box = logo?.getBoundingClientRect()
      if (
        !box?.width ||
        !bounds.width ||
        !bounds.height ||
        bounds.top <= box.top ||
        box.bottom < 0 ||
        box.top > innerHeight ||
        !curve.getTotalLength
      )
        return false
      width = bounds.width
      height = bounds.height
      const orbit = textOrbit(layer, bounds)
      const entry = orbit.left + orbit.span * 0.2
      const edge = turn ? (turn.x < 0.5 ? 0.06 : 0.94) * width : entry
      const y = turn ? turn.y * height : orbit.y
      const target = new DOMRect(bounds.left + edge - 10, bounds.top + y, 20, 0)
      let path = flightPath(bounds, box, target, !turn)
      if (turn) {
        // Travel this path backwards: first keep the current heading, then follow the gutter home.
        const x = turn.x * width
        path += ` C ${edge + (x - edge) * 0.4} ${y}, ${x + turn.dx} ${y + turn.dy}, ${x} ${y}`
      }
      curve.setAttribute('d', path)
      length = curve.getTotalLength()
      if (!(length > 0)) return false
      if (!turn) {
        // Enter and leave the closed loop heading right, level with the first line.
        const { left, span } = orbit
        const right = left + span
        const wave = Math.min(33, height * 0.64)
        weave.setAttribute(
          'd',
          `M ${entry} ${y}
          C ${entry + span * 0.24} ${y}, ${right} ${y + wave * 1.55}, ${right} ${y}
          C ${right} ${y - wave * 1.55}, ${left} ${y + wave * 1.55}, ${left} ${y}
          C ${left} ${y - wave}, ${entry - span * 0.12} ${y}, ${entry} ${y}`
        )
        weaveLength = weave.getTotalLength()
        weaveSpeed = Math.min(weaveLength / loopMs, (2 * length) / approachMs)
        approachEndSlope = (weaveSpeed * approachMs) / length
      }
      return true
    }

    /** Start at cruising speed and meet the loop with its exact speed at the join. */
    function approachFraction(t: number) {
      return t + (1 - approachEndSlope) * t * t * (1 - t)
    }

    /** Release the reveal or retire a cancelled flight. */
    function finish() {
      canFly.current = false
      onPhase(mode.current === 'return' ? 'cancelled' : 'finished')
    }
    svg.style.opacity = '0'
    if (!measure()) {
      // No visible path (including forced colors): release a buffered result immediately.
      onPhase('weaving')
      return
    }
    canFly.current = true

    /** Sample the active curve and leave grains at the head’s recent positions. */
    function draw(now: number) {
      if (start === undefined) {
        start = now
        // Seed a short plume inside the box, pointing along the launch tangent.
        const origin = curve.getPointAtLength(0)
        const ahead = curve.getPointAtLength(1)
        const dx = ahead.x - origin.x,
          dy = ahead.y - origin.y
        const scale = 24 / (Math.hypot(dx, dy) || 1)
        history.push(
          {
            x: origin.x - dx * scale,
            y: origin.y - dy * scale,
            time: now - trailMs,
          },
          { x: origin.x, y: origin.y, time: now }
        )
      }
      const lastElapsed = elapsed
      elapsed = now - start
      let opacity = 0.8 + 0.2 * Math.min(1, elapsed / 100)
      const lastPoint = point
      if (mode.current === 'return') {
        if (returnedAt === undefined) {
          returnedAt = now
          turnProgress = Math.min(1, lastElapsed / approachMs)
          returnMs = arrival ? 940 : Math.max(90, turnProgress * approachMs)
          if (arrival) {
            // Leave the weave along its current tangent, then curl back into the box.
            const dx = point.x - previous.x,
              dy = point.y - previous.y
            const scale = 42 / (Math.hypot(dx, dy) || 1)
            turn = {
              x: point.x / width,
              y: point.y / height,
              dx: dx * scale,
              dy: dy * scale,
            }
            if (!measure()) return finish()
          }
        }
        const progress = Math.min(1, (now - returnedAt) / returnMs)
        const distance = arrival
          ? 1 -
            (ease(progress) +
              Math.min(2, (weaveSpeed * returnMs) / length) *
                progress *
                (1 - progress) ** 2)
          : approachFraction(turnProgress * (1 - progress))
        point = curve.getPointAtLength(length * distance)
        opacity *= Math.min(1, (1 - progress) * 5)
        if (progress === 1) return finish()
      } else if (elapsed < approachMs) {
        point = curve.getPointAtLength(
          length * approachFraction(elapsed / approachMs)
        )
      } else {
        if (!arrival) {
          arrival = true
          onPhase('weaving')
        }
        point = weave.getPointAtLength(
          weaveLength ? ((elapsed - approachMs) * weaveSpeed) % weaveLength : 0
        )
        if (mode.current === 'fade') {
          fadeAt ??= now
          opacity = 1 - Math.min(1, (now - fadeAt) / fadeMs)
          if (!opacity) return finish()
        }
      }
      previous = lastPoint
      svg.style.opacity = String(opacity)
      head.setAttribute(
        'transform',
        `translate(${point.x} ${point.y}) rotate(${Math.sin(elapsed / 440) * 18}) scale(9)`
      )
      // SVG points expose their coordinates through getters, not enumerable fields.
      history.push({ x: point.x, y: point.y, time: now })
      while (history.length > 1 && history[1].time < now - trailMs)
        history.shift()
      // Let the head follow the display refresh rate; the much smaller grains need fewer paints.
      if (now - lastDustAt >= 30) {
        paintDust(now)
        lastDustAt = now
      }
      frame = requestAnimationFrame(draw)
    }

    /** Sample the same short history for every grain, newest first. */
    function paintDust(now: number) {
      let index = history.length - 1
      grains.forEach((grain, i) => {
        const { delay, dx, dy, size } = dust[i]
        const t = now - delay
        while (index > 0 && history[index].time > t) index--
        const a = history[index],
          b = history[index + 1] ?? a
        const mix = Math.max(
          0,
          Math.min(1, (t - a.time) / (b.time - a.time || 1))
        )
        const x = a.x + (b.x - a.x) * mix + dx,
          y = a.y + (b.y - a.y) * mix + dy
        grain.setAttribute('transform', `translate(${x} ${y}) scale(${size})`)
        grain.style.opacity =
          t < a.time
            ? '0'
            : String(dust[i].opacity * (0.84 + 0.16 * Math.sin(t / 125 + i)))
      })
    }

    /** Discard dust measured in the previous layout after a resize or font load. */
    function reposition() {
      if (!measure()) {
        cancelAnimationFrame(frame)
        return finish()
      }
      history = []
    }
    frame = requestAnimationFrame(draw)
    window.addEventListener('resize', reposition)
    document.fonts?.addEventListener('loadingdone', reposition)
    return () => {
      canFly.current = false
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', reposition)
      document.fonts?.removeEventListener('loadingdone', reposition)
    }
  }, [onPhase])

  useLayoutEffect(() => {
    if (!canFly.current && motion !== 'travel')
      onPhase(motion === 'return' ? 'cancelled' : 'finished')
  }, [motion, onPhase])

  return (
    <span
      className="hero-writing-flight"
      aria-hidden="true"
      data-motion={motion}
    >
      <svg ref={field} className="hero-star-field" focusable="false">
        <defs>
          <path />
          <path />
        </defs>
        {dust.map((_, i) => (
          <path key={i} className="hero-star-dust" d={sparkle} />
        ))}
        <path className="hero-guide-star" d={sparkle} />
      </svg>
    </span>
  )
}
