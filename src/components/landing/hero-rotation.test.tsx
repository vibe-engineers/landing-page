import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import en from '../../../messages/en.json'
import zh from '../../../messages/zh.json'
import Hero from './hero'
import { BrowserExample } from './browser-example'
import { LocalDemoProvider } from './local-demo-provider'
import { modelId, type WorkerReply } from '@/lib/demo/protocol'

const { capable, cached } = vi.hoisted(() => ({
  capable: vi.fn(),
  cached: vi.fn(),
}))
vi.mock('@/lib/demo/capability', () => ({
  canRunLocalDemo: capable,
  hasCachedModel: cached,
}))
vi.mock('@/navigation', () => ({ Link: 'a' }))
vi.mock('./confetti', () => ({ ConfettiBackground: () => null }))

const intersections = new Set<(visible: boolean) => void>()
const intersect = (visible: boolean) =>
  intersections.forEach((update) => update(visible))
let preferences: EventTarget
let reduceMotion: boolean
let visibility: DocumentVisibilityState
const worker = {
  postMessage: vi.fn(),
  terminate: vi.fn(),
  onmessage: null as ((event: MessageEvent) => void) | null,
}
const create = vi.fn(function () {
  return worker
})

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  intersections.clear()
  capable.mockResolvedValue(true)
  cached.mockResolvedValue(true)
  reduceMotion = false
  preferences = new EventTarget()
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(
    () => visibility
  )
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query.includes(': reduce') && reduceMotion
    },
    addEventListener: preferences.addEventListener.bind(preferences),
    removeEventListener: preferences.removeEventListener.bind(preferences),
  }))
  vi.stubGlobal('Worker', create)
  vi.stubGlobal(
    'IntersectionObserver',
    function (callback: (entries: { isIntersecting: boolean }[]) => void) {
      const update = (visible: boolean) =>
        callback([{ isIntersecting: visible }])
      return {
        observe: () => {
          intersections.add(update)
          update(true)
        },
        disconnect: () => intersections.delete(update),
      }
    }
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** Renders the real localized hero with the shared session and an optional foreground demo. */
function hero(locale: 'en' | 'zh' = 'en', withDemo = false) {
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={locale === 'en' ? en : zh}
    >
      <LocalDemoProvider>
        <Hero />
        {withDemo && <BrowserExample tool="vibechecks" />}
      </LocalDemoProvider>
    </NextIntlClientProvider>
  )
}
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
const emit = (data: WorkerReply) =>
  act(async () => {
    worker.onmessage?.(new MessageEvent('message', { data }))
  })
const workingName = /^(?:Stirring the pot|Sprinkling a touch of magic)\.\.\.$/
const workingNameZh = /^(?:正在搅拌魔法药水|正在撒一点魔法)……$/
const firstRewrite =
  'Use AI in Python or TypeScript to test conditions, generate function results, and choose when to retry.'
const nextRewrite =
  'What if AI handled your condition checks, function results, and retry decisions in Python and TypeScript?'
const generated = (value: string) =>
  emit({ type: 'result', result: { kind: 'description', value } })

/** Preview the action without starting a cached rewrite. */
function previewRewrite(locale: 'en' | 'zh' = 'en') {
  const copy = locale === 'en' ? en : zh
  fireEvent.focus(screen.getByRole('button', { name: copy.hero.logo.options }))
  return screen.getByRole('button', { name: copy.hero.logo.invite })
}

test('the branded logo invites visitors with a cached model to interact', async () => {
  render(hero())
  await advance(0)
  const logo = screen.getByRole('button', { name: /^Let's Vibe/ })
  expect(logo).toHaveTextContent("Let's Vibe")
  await advance(650)
  expect(logo).toHaveAttribute('data-nudge', 'true')
  fireEvent.focus(logo)
  expect(logo).toHaveAttribute('aria-expanded', 'true')
  expect(logo).toHaveAttribute('data-nudge', 'false')
  expect(
    screen.getByRole('button', { name: 'Click for some VibeGen Magic!' })
  ).toBeVisible()
  expect(create).not.toHaveBeenCalled()
  fireEvent.click(logo)
  expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith({
    kind: 'description',
    locale: 'en',
    input: en.hero.subcopy,
    modelAccess: 'cache-only',
  })
  const intro = document.getElementById('hero-intro')!
  expect(intro).toHaveAttribute('aria-busy', 'true')
  expect(intro.querySelector('.hero-magic-word')).toHaveTextContent('AI')
  expect(intro).toHaveTextContent(en.hero.subcopy)
  await emit({ type: 'ready' })
  expect(intro).toHaveAttribute('aria-busy', 'true')
  await emit({ type: 'error', stage: 'run' })
  expect(intro).toHaveAttribute('aria-busy', 'false')
  expect(intro.querySelector('.hero-magic-word')).toBeNull()
  expect(screen.getByText(en.hero.subcopy)).toBeVisible()
})

test.each([
  ['en', 'Click me', 'Tap me'],
  ['zh', '点我', '轻点我'],
] as const)(
  'the %s wiggle hints at the logo action without opening it',
  async (locale, click, tap) => {
    cached.mockResolvedValue(false)
    render(hero(locale))
    await advance(0)
    await advance(650)
    const copy = (locale === 'en' ? en : zh).hero.logo
    const logo = screen.getByRole('button', { name: copy.options })
    expect(logo).toHaveAttribute('data-nudge', 'true')
    expect(logo).toHaveAttribute('aria-expanded', 'false')
    for (const text of [click, tap]) {
      expect(
        within(logo).getByText(text).closest('[aria-hidden="true"]')
      ).not.toBeNull()
    }
    expect(create).not.toHaveBeenCalled()
    fireEvent.focus(logo)
    expect(within(logo).queryByText(click)).toBeNull()
    expect(screen.getByRole('button', { name: copy.invite })).toBeVisible()
    expect(create).not.toHaveBeenCalled()
  }
)

test('the idle logo picks a new 4–7 second interval for each wiggle and resumes after the invitation closes', async () => {
  cached.mockResolvedValue(false)
  const { unmount } = render(hero())
  await advance(0)
  const random = vi.spyOn(Math, 'random').mockReturnValue(0)
  const logo = screen.getByRole('button', { name: en.hero.logo.options })
  const finishWiggle = () =>
    fireEvent(
      logo,
      Object.assign(new Event('animationend', { bubbles: true }), {
        animationName: 'hero-logo-wiggle',
      })
    )
  await advance(650)
  expect(logo).toHaveAttribute('data-nudge', 'true')
  finishWiggle()
  await advance(3_999)
  expect(logo).toHaveAttribute('data-nudge', 'false')
  random.mockReturnValue(0.99999)
  await advance(1)
  expect(logo).toHaveAttribute('data-nudge', 'true')
  finishWiggle()
  await advance(6_999)
  expect(logo).toHaveAttribute('data-nudge', 'false')
  random.mockReturnValue(0.5)
  await advance(1)
  expect(logo).toHaveAttribute('data-nudge', 'true')
  finishWiggle()
  await advance(2_000)
  fireEvent.pointerEnter(logo, { pointerType: 'mouse' })
  await advance(14_000)
  expect(logo).toHaveAttribute('data-nudge', 'false')
  fireEvent.pointerLeave(logo, { pointerType: 'mouse' })
  await advance(5_499)
  expect(logo).toHaveAttribute('data-nudge', 'false')
  await advance(1)
  expect(logo).toHaveAttribute('data-nudge', 'true')
  expect(create).not.toHaveBeenCalled()
  unmount()
  random.mockClear()
  await advance(14_000)
  expect(random).not.toHaveBeenCalled()
})

test('idle logo reminders respect visibility and a change in motion preference', async () => {
  cached.mockResolvedValue(false)
  render(hero())
  await advance(0)
  const logo = screen.getByRole('button', { name: en.hero.logo.options })
  await advance(650)
  expect(logo).toHaveAttribute('data-nudge', 'true')
  act(() => intersect(false))
  await advance(30_000)
  expect(logo).toHaveAttribute('data-nudge', 'false')
  expect(within(logo).queryByText('Click me')).toBeNull()
  visibility = 'hidden'
  act(() => {
    intersect(true)
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await advance(30_000)
  expect(logo).toHaveAttribute('data-nudge', 'false')
  visibility = 'visible'
  reduceMotion = true
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
    preferences.dispatchEvent(new Event('change'))
  })
  await advance(30_000)
  expect(logo).toHaveAttribute('data-nudge', 'false')
  expect(within(logo).queryByText('Click me')).toBeNull()
  reduceMotion = false
  act(() => preferences.dispatchEvent(new Event('change')))
  await advance(3_999)
  expect(logo).toHaveAttribute('data-nudge', 'false')
  await advance(3_001)
  expect(logo).toHaveAttribute('data-nudge', 'true')
  expect(create).not.toHaveBeenCalled()
})

test('a successful rewrite sweeps from the last visible sentence and retires the old text', async () => {
  render(hero())
  await advance(0)
  const paragraph = document.getElementById('hero-intro')!
  await advance(2_000)
  await generated(firstRewrite)
  const outgoing = paragraph.querySelector('.hero-rewrite-from')
  expect(outgoing).toHaveTextContent(en.hero.subcopy)
  expect(outgoing).toHaveAttribute('aria-hidden', 'true')
  expect(
    screen.getByText(firstRewrite).closest('[aria-hidden="true"]')
  ).toBeNull()
  fireEvent.animationEnd(
    screen.getByText(firstRewrite).closest('.hero-rewrite-in')!
  )
  expect(paragraph).toHaveTextContent(firstRewrite)
  expect(screen.queryByText(en.hero.subcopy)).toBeNull()
  await advance(30_000)
  await generated(nextRewrite)
  expect(paragraph.querySelector('.hero-rewrite-from')).toHaveTextContent(
    firstRewrite
  )
  expect(screen.getByText(nextRewrite)).toBeVisible()
})

test.each(['logo', 'automatic'])(
  'the %s result keeps the moving words under the sweep until it passes',
  async (source) => {
    render(hero())
    await advance(0)
    if (source === 'logo') fireEvent.click(previewRewrite())
    else await advance(1_200)
    const intro = document.getElementById('hero-intro')!
    const ink = intro.querySelector<HTMLSpanElement>('.hero-cooking')!
    const word = ink.querySelector<HTMLSpanElement>('.hero-magic-word')!
    let land!: () => void
    const finished = new Promise<void>((resolve) => {
      land = resolve
    })
    const updateTiming = vi.fn()
    Object.defineProperty(ink, 'getAnimations', {
      value: () => [
        {
          finished,
          effect: {
            getTiming: () => ({ iterations: Infinity }),
            getComputedTiming: () => ({ currentIteration: 2, progress: 0.35 }),
            updateTiming,
          },
        },
      ],
    })
    await generated(firstRewrite)
    const outgoing = intro.querySelector('.hero-rewrite-from')!
    const incoming = intro.querySelector('.hero-rewrite-in')!
    expect(outgoing).toContainElement(ink)
    expect(outgoing).toContainElement(word)
    expect(outgoing).toHaveAttribute('aria-hidden', 'true')
    expect(updateTiming).toHaveBeenCalledWith({ iterations: 3 })
    expect(incoming).toHaveTextContent(firstRewrite)
    expect(incoming.querySelector('.hero-magic-word')).toBeNull()
    fireEvent.animationEnd(word)
    await act(async () => land())
    expect(outgoing).toContainElement(word)
    expect(incoming).toBeInTheDocument()
    fireEvent.animationEnd(incoming)
    expect(word).not.toBeInTheDocument()
    expect(intro).toHaveTextContent(firstRewrite)
  }
)

test('a click puts the writing cue at the paragraph and flies words only for its own result', async () => {
  render(hero())
  await advance(0)
  const intro = document.getElementById('hero-intro')!
  const cue = () => intro.parentElement!.querySelector('.hero-writing-cue')
  const flight = () => intro.querySelector('.hero-word-flight')
  fireEvent.click(previewRewrite())
  expect(cue()).toBeNull()
  expect(intro.querySelector('.hero-writing-flight')).toHaveAttribute(
    'aria-hidden',
    'true'
  )
  await emit({ type: 'ready' })
  expect(cue()).toHaveTextContent(en.hero.logo.writing)
  expect(intro.querySelector('.hero-cooking')).toHaveAttribute('data-requested')
  expect(flight()).toBeNull()
  await generated(firstRewrite)
  expect(cue()).toBeNull()
  expect(intro.querySelector('.hero-writing-flight')).toBeNull()
  expect(flight()).toHaveAttribute('aria-hidden', 'true')
  fireEvent.animationEnd(intro.querySelector('.hero-rewrite-in')!)
  expect(flight()).toBeNull()

  await advance(30_000)
  expect(intro).toHaveAttribute('aria-busy', 'true')
  expect(cue()).toBeNull()
  expect(intro.querySelector('.hero-cooking')).not.toHaveAttribute(
    'data-requested'
  )
  await generated(nextRewrite)
  expect(intro.querySelector('.hero-rewrite-in')).toBeInTheDocument()
  expect(flight()).toBeNull()
})

test('the writing cue works in Chinese with reduced motion and clears when stopped', async () => {
  reduceMotion = true
  render(hero('zh'))
  await advance(0)
  const intro = document.getElementById('hero-intro')!
  const action = previewRewrite('zh')
  fireEvent.click(action)
  await emit({ type: 'ready' })
  const cue = intro.parentElement!.querySelector('.hero-writing-cue')
  expect(cue).toHaveTextContent(zh.hero.logo.writing)
  expect(action).toHaveAccessibleName(workingNameZh)
  fireEvent.click(cue!)
  expect(intro).toHaveAttribute('aria-busy', 'true')
  expect(intro.querySelector('.hero-magic-word')).toBeNull()
  expect(intro.querySelector('.hero-writing-flight')).toBeNull()
  fireEvent.click(action)
  expect(cue).not.toBeInTheDocument()
  expect(intro).toHaveTextContent(zh.hero.subcopy)
  fireEvent.click(action)
  await generated(
    'AI 可用 Python 或 TypeScript 判断条件、生成结果并决定何时重试。'
  )
  expect(intro.querySelector('.hero-word-flight')).toBeNull()
  expect(intro.querySelector('.hero-rewrite-in, .hero-rewrite-from')).toBeNull()
})

test('a phone flies only words visible inside the clamp and dismisses their paths on resize', async () => {
  const bounds = new DOMRect(20, 300, 280, 48)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      if (this.id === 'hero-vibe-logo') return new DOMRect(96, 30, 128, 128)
      return bounds
    }
  )
  const createRange = document.createRange.bind(document)
  vi.spyOn(document, 'createRange').mockImplementation(() => {
    const range = createRange()
    range.getClientRects = () => {
      const word = range.toString()
      const rect =
        word === 'AI'
          ? new DOMRect(60, 302, 18, 18)
          : word === 'functions'
            ? new DOMRect(202, 326, 60, 18)
            : new DOMRect(72, 350, 46, 18)
      return [rect] as unknown as DOMRectList
    }
    return range
  })
  render(hero())
  await advance(0)
  fireEvent.click(previewRewrite())
  await generated('AI functions retry.')
  const layer = document.querySelector('.hero-word-flight')!
  expect(Array.from(layer.children, (word) => word.textContent)).toEqual([
    'AI',
    'functions',
  ])
  fireEvent.resize(window)
  expect(layer).toBeEmptyDOMElement()
  expect(document.getElementById('hero-intro')).toHaveTextContent(
    'AI functions retry.'
  )
})

test('a single click on the focused invitation starts a first-time rewrite and preserves focus', async () => {
  cached.mockResolvedValue(false)
  render(hero())
  await advance(0)
  const logo = screen.getByRole('button', { name: en.hero.logo.options })
  act(() => logo.focus())
  const action = screen.getByRole('button', { name: en.hero.logo.invite })
  fireEvent.mouseDown(action, { button: 0 })
  expect(action).toHaveFocus()
  fireEvent.click(action)
  expect(action).toHaveAccessibleName(workingName)
  expect(action).toHaveFocus()
  expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ modelAccess: 'allow-download' })
  )
  expect(screen.queryByText(/900 MB|download model/i)).toBeNull()
})

test.each([
  [
    'en',
    'AI checks conditions. Python returns values. TypeScript can retry.',
    'AI checks conditions. Python returns values…',
  ],
  [
    'zh',
    'AI 判断条件。Python 生成返回值。TypeScript 决定何时重试。',
    'AI 判断条件。Python 生成返回值…',
  ],
] as const)(
  'long %s results keep the full accessible text and preview only two sentences',
  async (locale, full, excerpt) => {
    reduceMotion = true
    render(hero(locale))
    await advance(0)
    const action = previewRewrite(locale)
    fireEvent.click(action)
    const intro = document.getElementById('hero-intro')!
    expect(intro.querySelector('.hero-magic-word')).toBeNull()
    await generated(full)
    expect(screen.getByText(excerpt)).toHaveClass('hero-generated')
    expect(screen.getByText(excerpt)).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText(full)).toHaveClass('sr-only')
    expect(intro.querySelector('.hero-rewrite-in')).toBeNull()
    fireEvent.click(action)
    expect(worker.postMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ recent: [full], modelAccess: 'cache-only' })
    )
  }
)

test('a second result can replace a rewrite mid-animation without restoring stale words', async () => {
  cached.mockResolvedValue(false)
  render(hero())
  await advance(0)
  const action = previewRewrite()
  fireEvent.click(action)
  await generated(firstRewrite)
  const firstIncoming = screen
    .getByText(firstRewrite)
    .closest('.hero-rewrite-in')!
  fireEvent.click(action)
  await generated(nextRewrite)
  fireEvent.animationEnd(firstIncoming)
  expect(screen.queryByText(en.hero.subcopy)).toBeNull()
  expect(document.querySelector('.hero-rewrite-from')).toHaveTextContent(
    firstRewrite
  )
  fireEvent.animationEnd(
    screen.getByText(nextRewrite).closest('.hero-rewrite-in')!
  )
  expect(screen.queryByText(firstRewrite)).toBeNull()
  expect(screen.getByText(nextRewrite)).toBeVisible()
})

test('the logo previews on hover or focus, and Escape dismisses without starting a download', async () => {
  cached.mockResolvedValue(false)
  render(hero())
  await advance(0)
  const logo = screen.getByRole('button', { name: en.hero.logo.options })
  const action = { name: en.hero.logo.invite }
  expect(logo).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('button', action)).toBeNull()
  fireEvent.pointerEnter(logo, { pointerType: 'mouse' })
  expect(screen.getByRole('button', action)).toHaveTextContent(
    'Click for some VibeGen Magic!'
  )
  expect(screen.queryByText(/900 MB/)).toBeNull()
  fireEvent.pointerLeave(logo, { pointerType: 'mouse' })
  expect(screen.queryByRole('button', action)).toBeNull()
  fireEvent.pointerEnter(logo, { pointerType: 'mouse' })
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(logo).toHaveAttribute('aria-expanded', 'false')
  act(() => logo.focus())
  const rewrite = screen.getByRole('button', action)
  act(() => rewrite.focus())
  fireEvent.keyDown(rewrite, { key: 'Escape' })
  expect(logo).toHaveFocus()
  expect(screen.queryByRole('button', action)).toBeNull()
  act(() => logo.blur())
  expect(screen.queryByRole('button', action)).toBeNull()
  fireEvent.pointerEnter(logo, { pointerType: 'mouse' })
  fireEvent.pointerDown(document.body, { pointerType: 'touch' })
  expect(screen.queryByRole('button', action)).toBeNull()
  expect(create).not.toHaveBeenCalled()
})

test('a visitor can dismiss and reopen the working message without interrupting the transfer', async () => {
  cached.mockResolvedValue(false)
  render(hero())
  await advance(0)
  const action = previewRewrite()
  fireEvent.click(action)
  await emit({ type: 'progress', progress: 0.13 })
  fireEvent.pointerDown(document.body, { pointerType: 'touch' })
  expect(action).toBeVisible()
  const workingText = action.textContent!.trim()
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('button', { name: workingText })).toBeNull()
  const logo = screen.getByRole('button', { name: /^Let's Vibe/ })
  await advance(7_000)
  expect(logo).toHaveAttribute('data-nudge', 'false')
  fireEvent.pointerEnter(logo, { pointerType: 'mouse' })
  expect(screen.getByRole('button', { name: workingText })).toBe(action)
  expect(screen.queryByRole('progressbar')).toBeNull()
  expect(worker.postMessage).toHaveBeenCalledTimes(1)
  expect(worker.terminate).not.toHaveBeenCalled()
  fireEvent.keyDown(document, { key: 'Escape' })
  await emit({ type: 'ready' })
  await generated(firstRewrite)
  await advance(7_000)
  expect(logo).toHaveAttribute('data-nudge', 'true')
})

test.each(['en', 'zh'] as const)(
  'shows the first download immediately, then the writing cue in %s',
  async (locale) => {
    cached.mockResolvedValue(false)
    render(hero(locale))
    await advance(0)
    const copy = locale === 'en' ? en : zh
    const message =
      locale === 'en'
        ? 'Downloading the model to vibe…'
        : '正在下载模型，准备开玩…'
    const action = previewRewrite(locale)
    fireEvent.click(action)
    const cue = document.querySelector('.hero-writing-cue')!
    expect(cue).toHaveTextContent(message)
    expect(screen.getByRole('status')).toHaveTextContent(message)
    const dots = action.querySelector('.hero-cooking-ellipsis')
    expect(dots).toHaveTextContent(locale === 'en' ? '...' : '……')
    await emit({ type: 'progress', progress: 0.5 })
    expect(cue).toHaveTextContent(message)
    await emit({ type: 'ready' })
    expect(document.querySelector('.hero-writing-cue')).toHaveTextContent(
      copy.hero.logo.writing
    )
    expect(screen.getByRole('status')).toHaveTextContent(copy.hero.logo.writing)
    expect(action.querySelector('.hero-cooking-ellipsis')).toBe(dots)
    fireEvent.click(action)
    expect(document.querySelector('.hero-writing-cue')).toBeNull()
    expect(action.querySelector('.hero-cooking-ellipsis')).toBeNull()
  }
)

test('the focused popup keeps one working phrase through loading and writing', async () => {
  cached.mockResolvedValue(false)
  render(hero())
  await advance(0)
  const action = previewRewrite()
  act(() => action.focus())
  fireEvent.click(action)
  const intro = document.getElementById('hero-intro')!
  const phrase = action.textContent!.trim()
  expect(phrase).toMatch(workingName)
  expect(action).toHaveAccessibleName(phrase)
  expect(action.parentElement!.querySelectorAll('button')).toHaveLength(1)
  expect(action).toHaveFocus()
  await emit({ type: 'progress', progress: 0.37 })
  expect(action).toHaveAccessibleName(phrase)
  expect(intro).toHaveAttribute('aria-busy', 'true')
  expect(screen.queryByRole('progressbar')).toBeNull()
  await emit({ type: 'ready' })
  expect(screen.queryByRole('progressbar')).toBeNull()
  const cue = intro.parentElement!.querySelector('.hero-writing-cue')!
  expect(cue).toHaveTextContent(en.hero.logo.writing)
  fireEvent.click(cue)
  expect(intro).toHaveAttribute('aria-busy', 'true')
  expect(worker.terminate).not.toHaveBeenCalled()
  const halt = screen.getByRole('button', { name: workingName })
  expect(halt).toBe(action)
  expect(halt).toHaveAccessibleName(phrase)
  expect(halt).toHaveFocus()
  expect(halt).toHaveAccessibleDescription(en.hero.logo.stopHint)
  await act(async () => {
    fireEvent.click(halt)
  })
  expect(intro).toHaveAttribute('aria-busy', 'false')
  expect(intro).toHaveTextContent(en.hero.subcopy)
  expect(screen.queryByRole('button', { name: workingName })).toBeNull()
  expect(worker.terminate).toHaveBeenCalledOnce()
})

test('one tap on the logo starts a first-time rewrite and the same popup returns to its invitation when done', async () => {
  cached.mockResolvedValue(false)
  render(hero())
  await advance(0)
  const trigger = screen.getByRole('button', { name: en.hero.logo.options })
  expect(trigger.querySelector('img')).not.toBeNull()
  fireEvent.pointerEnter(trigger, { pointerType: 'touch' })
  expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await advance(12_000)
  expect(create).not.toHaveBeenCalled()
  fireEvent.click(trigger)
  const rewrite = screen.getByRole('button', { name: workingName })
  expect(trigger).toHaveAccessibleName(
    `Let's Vibe · ${rewrite.textContent!.trim()}`
  )
  expect(rewrite).toHaveAccessibleName(workingName)
  expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith({
    kind: 'description',
    input: en.hero.subcopy,
    locale: 'en',
    modelAccess: 'allow-download',
  })
  await emit({ type: 'progress', progress: 0.42 })
  expect(screen.queryByRole('progressbar')).toBeNull()
  expect(screen.getByText(en.hero.subcopy)).toBeVisible()
  await emit({ type: 'ready' })
  await generated(firstRewrite)
  expect(screen.getByText(firstRewrite)).toBeVisible()
  expect(screen.getByText(en.hero.tagline)).toBeVisible()
  const again = screen.getByRole('button', { name: en.hero.logo.invite })
  expect(again).toBe(rewrite)
  expect(again).not.toHaveAccessibleName(/download/i)
  await advance(30_000)
  expect(worker.postMessage).toHaveBeenLastCalledWith({
    kind: 'description',
    input: en.hero.subcopy,
    recent: [firstRewrite],
    locale: 'en',
  })
  fireEvent.click(again)
  expect(worker.postMessage).toHaveBeenCalledTimes(2)
  expect(worker.terminate).not.toHaveBeenCalled()
  expect(again).toHaveAccessibleName(workingName)
})

test('manual and automatic rewrites share the last five displayed lines and start fresh in another language', async () => {
  const { rerender } = render(hero())
  await advance(0)
  const lines = Array.from(
    { length: 7 },
    (_, index) => `Generated line ${index}.`
  )
  for (let index = 0; index < lines.length; index++) {
    if (index % 2 === 0) fireEvent.click(previewRewrite())
    else await advance(30_000)
    const [request] = worker.postMessage.mock.lastCall!
    expect(request.recent ?? []).toEqual(
      lines.slice(Math.max(0, index - 5), index).reverse()
    )
    await generated(lines[index])
  }
  rerender(hero('zh'))
  await advance(0)
  fireEvent.click(previewRewrite('zh'))
  expect(worker.postMessage.mock.lastCall![0]).not.toHaveProperty('recent')
})

test.each(['en', 'zh'] as const)(
  'the logo itself can halt a first-time rewrite in %s',
  async (locale) => {
    cached.mockResolvedValue(false)
    const copy = locale === 'en' ? en : zh
    render(hero(locale))
    await advance(0)
    const logo = screen.getByRole('button', { name: copy.hero.logo.options })
    fireEvent.click(logo)
    expect(
      screen.getByRole('button', {
        name: locale === 'en' ? workingName : workingNameZh,
      })
    ).toBeVisible()
    expect(
      screen.queryByRole('button', { name: /download model|下载模型/i })
    ).toBeNull()
    expect(screen.queryByText(/900/)).toBeNull()
    fireEvent.click(logo)
    await advance(0)
    expect(worker.postMessage).toHaveBeenCalledTimes(1)
    expect(worker.terminate).toHaveBeenCalledOnce()
    expect(
      screen.getByRole('button', { name: copy.hero.logo.again })
    ).toBeVisible()
  }
)

test.each([
  'instant',
  'stop before landing',
  'stop during weave',
  'slow',
] as const)(
  'keeps the same guide and respects the visible reveal for %s',
  async (scenario) => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: HTMLElement) {
        return this.id === 'hero-vibe-logo'
          ? new DOMRect(120, 40, 150, 150)
          : new DOMRect(20, 350, 360, 48)
      }
    )
    // jsdom has no SVG geometry. The browser check exercises the actual curves.
    Object.defineProperties(SVGElement.prototype, {
      getTotalLength: { configurable: true, value: () => 400 },
      getPointAtLength: {
        configurable: true,
        // Real SVG points inherit x and y. Spreading one silently loses its coordinates.
        value: (n: number) => Object.create({ x: n, y: n - 250 }),
      },
    })
    try {
      render(hero())
      await advance(0)
      const action = previewRewrite()
      fireEvent.click(action)
      await emit({ type: 'ready' })
      const layer = document.querySelector('.hero-writing-flight')!
      const star = layer.querySelector('.hero-guide-star')!
      const position = () => star.getAttribute('transform')
      expect(layer.querySelectorAll('.hero-star-dust').length).toBeGreaterThan(
        15
      )
      if (scenario === 'instant' || scenario === 'stop before landing')
        await generated(firstRewrite)
      const grains = Array.from(
        layer.querySelectorAll<SVGPathElement>('.hero-star-dust')
      )
      const checkDust = () => {
        expect(grains.every((grain) => Number(grain.style.opacity) > 0)).toBe(
          true
        )
        for (const grain of grains)
          expect(grain.getAttribute('transform')).toMatch(
            /^translate\(-?[\d.]+ -?[\d.]+\)/
          )
      }
      await advance(40)
      checkDust()
      await advance(560)
      checkDust()
      expect(document.querySelector('.hero-rewrite-in')).toBeNull()
      expect(action).toHaveAccessibleName(workingName)
      const outbound = position()
      await advance(scenario === 'stop before landing' ? 100 : 850)
      expect(position()).not.toBe(outbound)
      if (scenario.startsWith('stop')) {
        fireEvent.click(action)
        expect(layer).toHaveAttribute('data-motion', 'return')
        expect(action).toHaveAccessibleName('Click me to see magic again!')
        await advance(200)
        checkDust()
        expect(star).toBeInTheDocument()
        await advance(1000)
        expect(layer).not.toBeInTheDocument()
        expect(document.getElementById('hero-intro')).toHaveTextContent(
          en.hero.subcopy
        )
        fireEvent.click(action)
        expect(document.querySelector('.hero-guide-star')).not.toBe(star)
      } else {
        if (scenario === 'slow') {
          const landing = position()
          await advance(600)
          expect(position()).not.toBe(landing)
          expect(document.querySelector('.hero-rewrite-in')).toBeNull()
          await generated(firstRewrite)
        }
        expect(layer).toHaveAttribute('data-motion', 'fade')
        expect(document.querySelector('.hero-rewrite-in')).toHaveTextContent(
          firstRewrite
        )
        await advance(220)
        const opacity = Number(layer.querySelector('svg')!.style.opacity)
        expect(opacity).toBeGreaterThan(0)
        expect(opacity).toBeLessThan(1)
        await advance(650)
        expect(layer).not.toBeInTheDocument()
      }
    } finally {
      Reflect.deleteProperty(SVGElement.prototype, 'getTotalLength')
      Reflect.deleteProperty(SVGElement.prototype, 'getPointAtLength')
    }
  }
)

test('stopping releases the worker now and lets each moving word finish its current cycle', async () => {
  render(hero())
  await advance(0)
  const action = previewRewrite()
  fireEvent.click(action)
  const ink = document.querySelector('.hero-cooking')!
  const word = ink.querySelector('.hero-magic-word')
  let land!: () => void
  const finished = new Promise<void>((resolve) => {
    land = resolve
  })
  const updateTiming = vi.fn()
  Object.defineProperty(ink, 'getAnimations', {
    value: () => [
      {
        finished,
        effect: {
          getTiming: () => ({ iterations: Infinity }),
          getComputedTiming: () => ({ currentIteration: 8, progress: 0.3 }),
          updateTiming,
        },
      },
    ],
  })
  await act(async () => fireEvent.click(action))
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(document.getElementById('hero-intro')).toHaveAttribute(
    'aria-busy',
    'false'
  )
  expect(document.querySelector('.hero-magic-word')).toBe(word)
  expect(updateTiming).toHaveBeenCalledWith({ iterations: 9 })
  await act(async () => land())
  expect(document.querySelector('.hero-magic-word')).toBeNull()
  expect(screen.getByText(en.hero.subcopy)).toBeVisible()
})

test('stopping a rewrite retires its result, preserves the text, and allows an explicit retry', async () => {
  cached.mockResolvedValue(false)
  render(hero())
  await advance(0)
  const rewrite = previewRewrite()
  act(() => rewrite.focus())
  fireEvent.click(rewrite)
  const stale = worker.onmessage
  fireEvent.click(screen.getByRole('button', { name: workingName }))
  await act(async () =>
    stale?.(
      new MessageEvent('message', {
        data: {
          type: 'result',
          result: { kind: 'description', value: 'Too late.' },
        },
      })
    )
  )
  await advance(60_000)
  expect(rewrite).toHaveFocus()
  expect(screen.getByText(en.hero.subcopy)).toBeVisible()
  expect(screen.queryByText('Too late.')).toBeNull()
  expect(create).toHaveBeenCalledOnce()
  expect(rewrite).toHaveAccessibleName(en.hero.logo.again)
  fireEvent.click(rewrite)
  await emit({ type: 'error', stage: 'load' })
  expect(rewrite).toHaveAccessibleName(en.hero.logo.invite)
  fireEvent.click(rewrite)
  await generated(firstRewrite)
  expect(screen.getByText(firstRewrite)).toBeVisible()
})

test('reduced motion permits a single requested Chinese rewrite without starting rotation', async () => {
  reduceMotion = true
  render(hero('zh'))
  await advance(2_000)
  const logo = previewRewrite('zh')
  expect(logo).not.toHaveAccessibleName(/下载/)
  expect(create).not.toHaveBeenCalled()
  fireEvent.click(logo)
  expect(worker.postMessage).toHaveBeenLastCalledWith(
    expect.objectContaining({
      locale: 'zh',
      input: zh.hero.subcopy,
      modelAccess: 'cache-only',
    })
  )
  const text =
    '在 Python 或 TypeScript 中，AI 能检查条件、生成函数返回值，并判断何时重试吗？'
  await generated(text)
  expect(screen.getByText(text)).toBeVisible()
  expect(logo).toHaveAccessibleName(zh.hero.logo.invite)
  expect(screen.queryByText(zh.hero.subcopy)).toBeNull()
  await advance(120_000)
  expect(worker.postMessage).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('switch')).toBeNull()
})

test('unsupported devices keep a decorative logo', async () => {
  capable.mockResolvedValue(false)
  render(hero())
  await advance(5_000)
  expect(
    screen.queryByRole('button', { name: en.hero.logo.options })
  ).toBeNull()
  expect(screen.queryByText(/900 MB/i)).toBeNull()
  expect(screen.queryByText('Click me')).toBeNull()
  expect(create).not.toHaveBeenCalled()
})

test('an offline first visit offers the download on reconnect and can still stop an interrupted transfer', async () => {
  cached.mockResolvedValue(false)
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  render(hero())
  await advance(60_000)
  expect(screen.getByText(en.hero.subcopy)).toBeVisible()
  expect(
    screen.queryByRole('button', { name: en.hero.logo.options })
  ).toBeNull()
  online.mockReturnValue(true)
  act(() => window.dispatchEvent(new Event('online')))
  const logo = previewRewrite()
  expect(logo).toHaveAccessibleName(en.hero.logo.invite)
  expect(create).not.toHaveBeenCalled()
  fireEvent.click(logo)
  online.mockReturnValue(false)
  act(() => window.dispatchEvent(new Event('offline')))
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: workingName }))
  })
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(screen.getByText(en.hero.subcopy)).toBeVisible()
})

test('a warm offline visit still gets an automatic, cache-only rewrite', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  render(hero())
  await advance(0)
  await advance(2_000)
  expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith({
    kind: 'description',
    locale: 'en',
    input: en.hero.subcopy,
  })
  await generated(firstRewrite)
  expect(screen.getByText(firstRewrite)).toBeVisible()
})

test.each(['incompatible', 'cold cache', 'reduced motion'])(
  '%s keeps the readable default and starts no worker',
  async (mode) => {
    capable.mockResolvedValue(mode !== 'incompatible')
    cached.mockResolvedValue(mode !== 'cold cache')
    reduceMotion = mode === 'reduced motion'
    render(hero())
    await advance(120_000)
    expect(screen.getByText(en.hero.subcopy)).toBeVisible()
    expect(screen.queryByRole('switch')).toBeNull()
    expect(create).not.toHaveBeenCalled()
  }
)

test('auto-rewrite holds the current line when off and starts the next one immediately when switched on', async () => {
  render(hero())
  const paragraph = document.getElementById('hero-intro')!
  const tagline = screen.getByText(en.hero.tagline)
  expect(paragraph).toBeVisible()
  await advance(0)
  await advance(2_000)
  expect(worker.postMessage).toHaveBeenCalledWith({
    kind: 'description',
    locale: 'en',
    input: en.hero.subcopy,
  })
  await generated(firstRewrite)
  expect(paragraph).toHaveTextContent(firstRewrite)
  expect(tagline).toHaveTextContent(en.hero.tagline)
  const toggle = screen.getByRole('switch', {
    name: 'Auto-rewrite',
    checked: true,
  })
  const credit = screen.getByRole('button', { name: en.hero.descriptionCredit })
  fireEvent.focus(credit)
  expect(screen.getByRole('tooltip')).toHaveTextContent(
    en.hero.descriptionCredit
  )
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('tooltip')).toBeNull()
  fireEvent.click(credit)
  expect(credit).toHaveAttribute('aria-expanded', 'true')
  expect(toggle).toHaveTextContent('On')
  fireEvent.click(credit)
  expect(credit).toHaveAttribute('aria-expanded', 'false')
  fireEvent.click(toggle)
  expect(toggle).not.toBeChecked()
  expect(toggle).toHaveTextContent('Off')
  expect(paragraph.querySelector('.hero-rewrite-in')).toBeNull()
  expect(paragraph).toHaveTextContent(firstRewrite)
  await advance(65_000)
  expect(worker.postMessage).toHaveBeenCalledTimes(1)
  fireEvent.click(toggle)
  await advance(0)
  expect(toggle).toBeChecked()
  expect(paragraph).toHaveAttribute('aria-busy', 'true')
  expect(worker.postMessage).toHaveBeenLastCalledWith({
    kind: 'description',
    locale: 'en',
    input: en.hero.subcopy,
    recent: [firstRewrite],
  })
  await generated(nextRewrite)
  expect(paragraph).toHaveTextContent(nextRewrite)
  expect(tagline).toHaveTextContent(en.hero.tagline)
  await advance(29_999)
  expect(worker.postMessage).toHaveBeenCalledTimes(2)
  await advance(1)
  expect(worker.postMessage).toHaveBeenCalledTimes(3)
})

test('switching off during generation discards late results and still allows a one-off logo rewrite', async () => {
  render(hero('zh'))
  await advance(0)
  const logo = screen.getByRole('button', { name: zh.hero.logo.options })
  fireEvent.click(logo)
  const first =
    'AI 可在 Python 或 TypeScript 中检查条件、生成函数结果并决定何时重试。'
  const second =
    '用 Python 或 TypeScript，让 AI 判断条件、填写函数结果并选择何时重试。'
  await generated(first)
  const toggle = screen.getByRole('switch', { name: '自动改写', checked: true })
  const paragraph = document.getElementById('hero-intro')!
  expect(paragraph.querySelector('.hero-rewrite-in')).toHaveTextContent(first)
  fireEvent.click(toggle)
  expect(paragraph.querySelector('.hero-rewrite-in')).toBeNull()
  fireEvent.click(toggle)
  expect(paragraph).toHaveAttribute('aria-busy', 'true')
  const stale = worker.onmessage
  fireEvent.click(toggle)
  expect(toggle).toHaveTextContent('关')
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(paragraph).toHaveAttribute('aria-busy', 'false')
  await act(async () => {
    stale?.(
      new MessageEvent('message', {
        data: {
          type: 'result',
          result: { kind: 'description', value: 'Late reply' },
        },
      })
    )
  })
  expect(paragraph).toHaveTextContent(first)
  expect(paragraph).not.toHaveTextContent('Late reply')
  fireEvent.click(logo)
  expect(worker.postMessage).toHaveBeenLastCalledWith({
    kind: 'description',
    locale: 'zh',
    input: zh.hero.subcopy,
    recent: [first],
    modelAccess: 'cache-only',
  })
  await generated(second)
  expect(paragraph.querySelector('.hero-rewrite-in')).toHaveTextContent(second)
  expect(
    screen.getByRole('switch', { name: '自动改写', checked: false })
  ).toBeVisible()
  await advance(65_000)
  expect(worker.postMessage).toHaveBeenCalledTimes(3)
})

test('offscreen and hidden heroes do no work and a failed generation stays quiet', async () => {
  render(hero())
  await advance(0)
  act(() => intersect(false))
  await advance(60_000)
  expect(create).not.toHaveBeenCalled()
  visibility = 'hidden'
  act(() => {
    intersect(true)
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await advance(60_000)
  expect(create).not.toHaveBeenCalled()
  visibility = 'visible'
  act(() => document.dispatchEvent(new Event('visibilitychange')))
  await advance(2_000)
  await emit({ type: 'error', stage: 'load' })
  await advance(90_000)
  expect(create).toHaveBeenCalledTimes(1)
  expect(document.getElementById('hero-intro')).toHaveTextContent(
    en.hero.fallbacks[0]
  )
  expect(screen.queryByRole('alert')).toBeNull()
})

test.each(['en', 'zh'] as const)(
  'manual failures silently rotate authored %s lines, then genuine generation restores credit',
  async (locale) => {
    reduceMotion = true
    render(hero(locale))
    await advance(0)
    const copy = locale === 'en' ? en : zh
    const seen = new Set([copy.hero.subcopy])
    const logo = screen.getByRole('button', { name: copy.hero.logo.options })
    for (const outcome of ['declined', 'run', 'load'] as const) {
      fireEvent.click(logo)
      if (outcome === 'declined')
        await emit({
          type: 'result',
          result: { kind: 'description', value: null },
        })
      else await emit({ type: 'error', stage: outcome })
      const line = document.getElementById('hero-intro')!.textContent!.trim()
      expect(line.length).toBeGreaterThan(0)
      expect(seen.has(line)).toBe(false)
      seen.add(line)
      expect(screen.getByRole('status')).toHaveTextContent(/^$/)
      expect(
        screen.queryByRole('button', { name: copy.hero.descriptionCredit })
      ).toBeNull()
      expect(
        screen.getByRole('button', { name: copy.hero.logo.invite })
      ).toBeVisible()
    }
    fireEvent.click(logo)
    await generated(firstRewrite)
    expect(
      screen.getByRole('button', { name: copy.hero.descriptionCredit })
    ).toBeVisible()
  }
)

test('a declined rewrite shows an uncredited fallback and can recover on the next interval', async () => {
  render(hero())
  await advance(0)
  await advance(2_000)
  await emit({ type: 'result', result: { kind: 'description', value: null } })
  expect(document.getElementById('hero-intro')).toHaveTextContent(
    en.hero.fallbacks[0]
  )
  expect(
    screen.queryByRole('button', { name: en.hero.descriptionCredit })
  ).toBeNull()
  await advance(29_999)
  expect(worker.postMessage).toHaveBeenCalledTimes(1)
  await advance(1)
  expect(worker.postMessage).toHaveBeenCalledTimes(2)
  await generated(firstRewrite)
  expect(screen.getByText(firstRewrite)).toBeVisible()
  expect(screen.getByRole('switch', { checked: true })).toBeVisible()
})

test('two consecutive declined rounds stop repeated background work', async () => {
  render(hero())
  await advance(0)
  await advance(2_000)
  for (let round = 0; round < 2; round++) {
    await emit({ type: 'result', result: { kind: 'description', value: null } })
    await advance(30_000)
  }
  await advance(120_000)
  expect(worker.postMessage).toHaveBeenCalledTimes(2)
  expect(document.getElementById('hero-intro')).toHaveTextContent(
    en.hero.fallbacks[1]
  )
  expect(
    screen.queryByRole('button', { name: en.hero.descriptionCredit })
  ).toBeNull()
  expect(previewRewrite()).not.toHaveAccessibleName(/download/i)
})

test('an evicted file on a cached visit waits for an explicit retry before fetching the missing file', async () => {
  render(hero())
  await advance(0)
  const logo = previewRewrite()
  fireEvent.click(logo)
  expect(worker.postMessage).toHaveBeenLastCalledWith(
    expect.objectContaining({ modelAccess: 'cache-only' })
  )
  await emit({ type: 'error', stage: 'load' })
  expect(logo).toHaveAccessibleName(en.hero.logo.invite)
  act(() => window.dispatchEvent(new Event('focus')))
  await advance(60_000)
  expect(worker.postMessage).toHaveBeenCalledTimes(1)
  fireEvent.click(logo)
  expect(worker.postMessage).toHaveBeenLastCalledWith(
    expect.objectContaining({ modelAccess: 'allow-download' })
  )
})

test('a slow hero inference settles silently on a default after the model is ready', async () => {
  reduceMotion = true
  render(hero())
  await advance(0)
  fireEvent.click(previewRewrite())
  await advance(15_000)
  expect(worker.terminate).not.toHaveBeenCalled()
  await emit({ type: 'ready' })
  await advance(12_000)
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(document.getElementById('hero-intro')).toHaveTextContent(
    en.hero.fallbacks[0]
  )
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
})

test('clicking while the cached intro is warming up finishes the same worker request', async () => {
  render(hero())
  await advance(0)
  await advance(2_000)
  fireEvent.click(screen.getByRole('button', { name: en.hero.logo.options }))
  expect(worker.terminate).not.toHaveBeenCalled()
  expect(worker.postMessage).toHaveBeenCalledTimes(1)
  await emit({ type: 'ready' })
  expect(screen.getByRole('button', { name: workingName })).toBeVisible()
  await generated(firstRewrite)
  expect(screen.getByRole('status')).toHaveTextContent(firstRewrite)
  expect(
    screen.getByRole('button', { name: en.hero.descriptionCredit })
  ).toBeVisible()
})

test('a foreground example owns its worker while the hero is offered', async () => {
  cached.mockResolvedValue(false)
  render(hero('en', true))
  await advance(0)
  fireEvent.click(screen.getByRole('button', { name: en.localDemo.loadRun }))
  fireEvent.click(screen.getByRole('button', { name: en.hero.logo.options }))
  const logo = screen.getByRole('button', { name: /^Model in use/ })
  expect(logo).toBeDisabled()
  expect(document.getElementById('hero-intro')).toHaveAttribute(
    'aria-busy',
    'false'
  )
  fireEvent.click(logo)
  expect(worker.postMessage).toHaveBeenCalledTimes(1)
  await emit({ type: 'result', result: { kind: 'vibechecks', value: true } })
  expect(logo).toBeEnabled()
  expect(logo).not.toHaveAccessibleName(/download/i)
})

test.each(['automatic', 'requested'])(
  'a cache repaired in the slide tab recovers after a failed %s rewrite',
  async (mode) => {
    render(hero())
    await advance(0)
    if (mode === 'requested') fireEvent.click(previewRewrite())
    else await advance(2_000)
    cached.mockResolvedValue(false)
    await emit({ type: 'error', stage: 'load' })
    act(() => window.dispatchEvent(new Event('focus')))
    await advance(60_000)
    expect(create).toHaveBeenCalledOnce()
    cached.mockResolvedValue(true)
    act(() => window.dispatchEvent(new Event('focus')))
    await advance(0)
    await advance(30_000)
    expect(create).toHaveBeenCalledTimes(2)
    expect(worker.postMessage).toHaveBeenLastCalledWith({
      kind: 'description',
      locale: 'en',
      input: en.hero.subcopy,
      recent: [en.hero.fallbacks[0]],
    })
    await generated(firstRewrite)
    expect(screen.getByText(firstRewrite)).toBeVisible()
  }
)

test('a locale change retires the pending English result and starts from the Chinese default', async () => {
  const view = render(hero())
  await advance(0)
  await advance(2_000)
  const stale = worker.onmessage
  view.rerender(hero('zh'))
  await act(async () =>
    stale?.(
      new MessageEvent('message', {
        data: {
          type: 'result',
          result: { kind: 'description', value: 'Old English result.' },
        },
      })
    )
  )
  expect(screen.getByText(zh.hero.subcopy)).toBeVisible()
  expect(screen.queryByText('Old English result.')).toBeNull()
  await advance(2_000)
  expect(worker.postMessage).toHaveBeenLastCalledWith({
    kind: 'description',
    input: zh.hero.subcopy,
    locale: 'zh',
  })
})

test('a manual demo can refill a missing asset and enable the hero without a reload', async () => {
  render(hero('en', true))
  await advance(0)
  await advance(2_000)
  await emit({ type: 'error', stage: 'load' })
  fireEvent.click(screen.getByRole('button', { name: en.localDemo.loadRun }))
  await emit({ type: 'result', result: { kind: 'vibechecks', value: true } })
  await advance(30_000)
  expect(worker.postMessage).toHaveBeenLastCalledWith({
    kind: 'description',
    locale: 'en',
    input: en.hero.subcopy,
    recent: [en.hero.fallbacks[0]],
  })
  await generated(firstRewrite)
  expect(screen.getByText(firstRewrite)).toBeVisible()
})

test('an explicit run takes priority and a hidden hero cannot cancel the foreground demo', async () => {
  render(hero('en', true))
  await advance(0)
  await advance(2_000)
  const stale = worker.onmessage
  fireEvent.click(screen.getByRole('button', { name: en.localDemo.run }))
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(worker.postMessage).toHaveBeenLastCalledWith(
    expect.objectContaining({ kind: 'vibechecks' })
  )
  act(() => intersect(false))
  await act(async () =>
    stale?.(
      new MessageEvent('message', {
        data: {
          type: 'result',
          result: { kind: 'description', value: 'Stale line' },
        },
      })
    )
  )
  await emit({ type: 'result', result: { kind: 'vibechecks', value: true } })
  expect(screen.getByText('true', { exact: true })).toBeVisible()
  expect(screen.queryByText('Stale line')).toBeNull()
  expect(worker.terminate).toHaveBeenCalledOnce()
})

test('a later failure replaces the generated line with uncredited copy and stops background attempts', async () => {
  render(hero())
  await advance(0)
  await advance(2_000)
  await generated(firstRewrite)
  await advance(30_000)
  await emit({ type: 'error', stage: 'run' })
  await advance(120_000)
  expect(worker.postMessage).toHaveBeenCalledTimes(2)
  expect(document.getElementById('hero-intro')).toHaveTextContent(
    en.hero.fallbacks[0]
  )
  expect(screen.queryByRole('switch')).toBeNull()
  expect(
    screen.queryByRole('button', { name: en.hero.descriptionCredit })
  ).toBeNull()
})

test.each(['tab', 'motion'])(
  '%s changes cancel an active hero run and discard a late answer',
  async (change) => {
    render(hero())
    await advance(0)
    await advance(2_000)
    const stale = worker.onmessage
    act(() => {
      if (change === 'tab') {
        visibility = 'hidden'
        document.dispatchEvent(new Event('visibilitychange'))
      } else {
        reduceMotion = true
        preferences.dispatchEvent(new Event('change'))
      }
    })
    expect(worker.terminate).toHaveBeenCalledOnce()
    await act(async () =>
      stale?.(
        new MessageEvent('message', {
          data: {
            type: 'result',
            result: { kind: 'description', value: 'Late result.' },
          },
        })
      )
    )
    await advance(60_000)
    expect(screen.getByText(en.hero.subcopy)).toBeVisible()
    expect(screen.queryByText('Late result.')).toBeNull()
    expect(worker.postMessage).toHaveBeenCalledTimes(1)
  }
)

test('switching to reduced motion keeps a generated line and offers its attribution', async () => {
  render(hero())
  await advance(0)
  await advance(2_000)
  await generated(firstRewrite)
  act(() => {
    reduceMotion = true
    preferences.dispatchEvent(new Event('change'))
  })
  expect(screen.queryByText(en.hero.subcopy)).toBeNull()
  expect(screen.getByText(firstRewrite)).toBeVisible()
  expect(
    screen.getByRole('button', { name: en.hero.descriptionCredit })
  ).toBeEnabled()
  await advance(60_000)
  expect(worker.postMessage).toHaveBeenCalledTimes(1)
})

test('the hero never asks for a rewrite and notices a cache warmed in another tab', async () => {
  vi.stubGlobal('BroadcastChannel', undefined)
  cached.mockResolvedValue(false)
  render(hero())
  await advance(0)
  expect(
    screen.queryByRole('link', { name: 'Try a VibeGen rewrite' })
  ).toBeNull()
  await advance(60_000)
  expect(create).not.toHaveBeenCalled()
  visibility = 'hidden'
  act(() => document.dispatchEvent(new Event('visibilitychange')))
  cached.mockResolvedValue(true)
  visibility = 'visible'
  act(() => document.dispatchEvent(new Event('visibilitychange')))
  await advance(0)
  await advance(2_000)
  expect(create).toHaveBeenCalledOnce()
  expect(
    screen.queryByRole('link', { name: 'Try a VibeGen rewrite' })
  ).toBeNull()
  await generated(firstRewrite)
  expect(screen.getByText(firstRewrite)).toBeVisible()
})

test('a visible cold hero picks up a completed demo in another tab without a click or a refocus', async () => {
  const channel = new EventTarget()
  const close = vi.fn()
  vi.stubGlobal('BroadcastChannel', function () {
    return Object.assign(channel, { close })
  })
  cached.mockResolvedValue(false)
  render(hero())
  await advance(0)
  const announce = (data: string) =>
    act(async () => {
      channel.dispatchEvent(new MessageEvent('message', { data }))
    })
  // A notification only invites a local cache check.
  await announce(modelId)
  await advance(2_000)
  expect(create).not.toHaveBeenCalled()
  cached.mockResolvedValue(true)
  await announce('a different model')
  await advance(2_000)
  expect(create).not.toHaveBeenCalled()
  await announce(modelId)
  await advance(2_000)
  expect(worker.postMessage).toHaveBeenCalledWith({
    kind: 'description',
    input: en.hero.subcopy,
    locale: 'en',
  })
  await generated(firstRewrite)
  expect(screen.getByText(firstRewrite)).toBeVisible()
  expect(close).toHaveBeenCalledOnce()
})
