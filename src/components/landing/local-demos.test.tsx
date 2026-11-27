import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, expect, test, vi } from 'vitest'
import en from '../../../messages/en.json'
import zh from '../../../messages/zh.json'
import CodeExamples from './code-examples'
import Philosophy from './philosophy'
import { LocalDemoProvider } from './local-demo-provider'
import type { WorkerReply } from '@/lib/demo/protocol'

const { canRun, cached } = vi.hoisted(() => ({
  canRun: vi.fn(),
  cached: vi.fn(),
}))
vi.mock('@/lib/demo/capability', () => ({
  canRunLocalDemo: canRun,
  hasCachedModel: cached,
}))

/** Exercises the real UI and session with a controllable worker boundary. */
function setup(eligible: boolean, locale: 'en' | 'zh' = 'en', warm = false) {
  canRun.mockResolvedValue(eligible)
  cached.mockResolvedValue(warm)
  const worker = {
    postMessage: vi.fn(),
    terminate: vi.fn(),
    onmessage: null as ((event: MessageEvent) => void) | null,
  }
  const makeWorker = vi.fn(function () {
    return worker
  })
  vi.stubGlobal('Worker', makeWorker)
  const user = userEvent.setup()
  const view = render(
    <NextIntlClientProvider
      messages={locale === 'en' ? en : zh}
      locale={locale}
    >
      <LocalDemoProvider>
        <Philosophy />
        <CodeExamples />
      </LocalDemoProvider>
    </NextIntlClientProvider>
  )
  const emit = (data: WorkerReply) =>
    act(async () => {
      worker.onmessage?.(new MessageEvent('message', { data }))
    })
  return { user, view, worker, makeWorker, emit }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

test('ineligible visitors get the original quote and both copyable examples without a worker', async () => {
  const { user, makeWorker } = setup(false)
  await user.click(screen.getByRole('radio', { name: 'TypeScript' }))
  expect(screen.getByRole('button', { name: 'Copy code' })).toBeVisible()
  expect(screen.queryByRole('radio', { name: 'Browser demo' })).toBeNull()
  expect(screen.getByRole('blockquote')).toHaveTextContent(en.philosophy.quote)
  expect(makeWorker).not.toHaveBeenCalled()
})

test('runs an edited statement and reuses the warm model for another example', async () => {
  const { user, makeWorker, emit, worker } = setup(true)
  await user.click(await screen.findByRole('radio', { name: 'Browser demo' }))
  const field = screen.getByRole('textbox', { name: 'Statement' })
  await user.clear(field)
  await user.type(field, 'A square has four sides.')
  expect(screen.getByText(/900 MB/)).toBeVisible()
  expect(makeWorker).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Load model & run' }))
  expect(worker.postMessage).toHaveBeenLastCalledWith({
    kind: 'vibechecks',
    input: 'A square has four sides.',
    locale: 'en',
  })
  await emit({ type: 'progress', progress: 0.42 })
  expect(screen.getByRole('progressbar')).toHaveAttribute('value', '42')
  await emit({ type: 'ready' })
  await emit({ type: 'result', result: { kind: 'vibechecks', value: true } })
  expect(screen.getByText('true', { exact: true })).toBeVisible()
  await user.click(screen.getByRole('tab', { name: 'vibegen' }))
  await user.click(screen.getByRole('button', { name: 'Run example' }))
  expect(worker.postMessage).toHaveBeenLastCalledWith({
    kind: 'vibegen',
    input: 'hot',
    locale: 'en',
    modelAccess: 'cache-only',
  })
  await emit({ type: 'result', result: { kind: 'vibegen', value: 'cold' } })
  expect(screen.getByText('cold', { exact: true })).toBeVisible()
  expect(makeWorker).toHaveBeenCalledTimes(1)
})

test('an explicit download failure leaves the manual example ready to retry', async () => {
  const { user, emit } = setup(true)
  await user.click(await screen.findByRole('radio', { name: 'Browser demo' }))
  await user.click(screen.getByRole('button', { name: 'Load model & run' }))
  await emit({ type: 'error', stage: 'load' })
  expect(screen.getByRole('alert')).toHaveTextContent(/connection/)
  expect(screen.getByRole('button', { name: 'Load model & run' })).toBeEnabled()
})

test('keyboard Stop keeps focus and cannot resubmit an example form', async () => {
  const { user, makeWorker, worker } = setup(true)
  await user.click(await screen.findByRole('radio', { name: 'Browser demo' }))
  const action = screen.getByRole('button', { name: 'Load model & run' })
  action.focus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('button', { name: 'Stop' })).toHaveFocus()
  let stopClick: MouseEvent | undefined
  document.addEventListener(
    'click',
    (event) => {
      stopClick = event
    },
    { once: true }
  )
  await user.keyboard('{Enter}')
  expect(stopClick?.defaultPrevented).toBe(true)
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(makeWorker).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button', { name: 'Load model & run' })).toHaveFocus()
})

test('Chinese demos send the selected input and show actual retry attempts', async () => {
  const { user, worker, emit } = setup(true, 'zh')
  await user.click(await screen.findByRole('radio', { name: '浏览器演示' }))
  await user.click(screen.getByRole('tab', { name: 'vibegen' }))
  await user.click(screen.getByRole('button', { name: '加载模型并运行' }))
  expect(worker.postMessage).toHaveBeenLastCalledWith({
    kind: 'vibegen',
    input: '热',
    locale: 'zh',
  })
  await emit({ type: 'result', result: { kind: 'vibegen', value: '冷' } })
  expect(screen.getByText('冷')).toBeVisible()
  await user.click(screen.getByRole('tab', { name: 'viberetry' }))
  const panel = screen.getByRole('tabpanel', { name: 'viberetry' })
  await user.selectOptions(within(panel).getByRole('combobox'), 'permanent')
  await user.click(within(panel).getByRole('button', { name: '运行示例' }))
  expect(worker.postMessage).toHaveBeenLastCalledWith({
    kind: 'viberetry',
    scenario: 'permanent',
    locale: 'zh',
    modelAccess: 'cache-only',
  })
  await emit({
    type: 'result',
    result: { kind: 'viberetry', attempts: 1, recovered: false },
  })
  expect(within(panel).getByText(/1 次/)).toBeVisible()
})

test('opening a VibeGen example link leaves the editable demo under visitor control', async () => {
  window.history.replaceState(null, '', '#example-vibegen')
  const { user, makeWorker, emit } = setup(true)
  expect(
    await screen.findByRole('tab', { name: 'vibegen', selected: true })
  ).toBeVisible()
  await user.click(await screen.findByRole('radio', { name: 'Browser demo' }))
  expect(screen.getByText(/900 MB/)).toBeVisible()
  expect(makeWorker).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Load model & run' }))
  await emit({ type: 'result', result: { kind: 'vibegen', value: 'cold' } })
  expect(screen.getByText('cold', { exact: true })).toBeVisible()
})

test('a cached example runs offline and requires a new download decision if a file disappeared', async () => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const { user, worker, emit } = setup(true, 'en', true)
  await user.click(
    await screen.findByRole('radio', { name: en.localDemo.mode })
  )
  expect(screen.queryByText(/900 MB/)).toBeNull()
  await user.click(screen.getByRole('button', { name: en.localDemo.run }))
  expect(worker.postMessage).toHaveBeenLastCalledWith(
    expect.objectContaining({ modelAccess: 'cache-only' })
  )
  cached.mockResolvedValue(false)
  await emit({ type: 'error', stage: 'load' })
  const load = screen.getByRole('button', { name: en.localDemo.loadRun })
  expect(load).toBeDisabled()
  expect(screen.getByText(/offline/i)).toBeVisible()
  fireEvent.submit(screen.getByRole('textbox').closest('form')!)
  expect(worker.postMessage).toHaveBeenCalledOnce()
  online.mockReturnValue(true)
  act(() => window.dispatchEvent(new Event('online')))
  expect(load).toBeEnabled()
  expect(screen.getByText(/900 MB/)).toBeVisible()
  expect(worker.postMessage).toHaveBeenCalledOnce()
})

test('one result area follows a check from preparation to a false verdict', async () => {
  const { user, emit } = setup(true)
  await user.click(
    await screen.findByRole('radio', { name: en.localDemo.mode })
  )
  const result = screen.getByRole('status', { name: en.localDemo.result })
  const action = screen.getByRole('button', { name: en.localDemo.loadRun })
  await user.click(action)
  expect(result).toHaveTextContent(en.localDemo.loading)
  expect(screen.getByRole('textbox')).toHaveAttribute('readonly')
  await emit({ type: 'progress', progress: 0.42 })
  expect(result).toHaveTextContent(en.localDemo.loadingFiles)
  expect(screen.getByRole('progressbar')).toHaveValue(42)
  await emit({ type: 'ready' })
  expect(result).toHaveTextContent('Checking the statement')
  expect(screen.queryByRole('progressbar')).toBeNull()
  await emit({ type: 'result', result: { kind: 'vibechecks', value: false } })
  expect(result).toHaveTextContent(/^false$/)
  expect(screen.getByRole('textbox')).not.toHaveAttribute('readonly')
  await user.clear(screen.getByRole('textbox'))
  expect(result).not.toHaveTextContent('false')
  expect(action).toBeDisabled()
})

test('switching tools identifies the running example and keeps cancellation explicit', async () => {
  const { user, emit, worker } = setup(true, 'en', true)
  await user.click(
    await screen.findByRole('radio', { name: en.localDemo.mode })
  )
  await user.click(screen.getByRole('tab', { name: 'vibegen' }))
  await user.click(screen.getByRole('button', { name: en.localDemo.run }))
  await emit({ type: 'ready' })
  await user.click(screen.getByRole('tab', { name: 'viberetry' }))
  expect(
    screen.getByRole('status', { name: en.localDemo.result })
  ).toHaveTextContent('VibeGen')
  await user.click(screen.getByRole('button', { name: 'Stop VibeGen' }))
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(screen.getByRole('button', { name: en.localDemo.run })).toBeEnabled()
})
