import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, expect, test, vi } from 'vitest'
import en from '../../../messages/en.json'
import zh from '../../../messages/zh.json'
import CodeExamples from './code-examples'
import Philosophy from './philosophy'
import { LocalDemoProvider } from './local-demo-provider'
import type { WorkerReply } from '@/lib/demo/protocol'

const canRun = vi.hoisted(() => vi.fn())
vi.mock('@/lib/demo/capability', () => ({ canRunLocalDemo: canRun }))

/** Exercises the real UI and session with a controllable worker boundary. */
function setup(eligible: boolean, locale: 'en' | 'zh' = 'en') {
  canRun.mockResolvedValue(eligible)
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
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

test('ineligible visitors get the original quote and both copyable examples without a worker', async () => {
  const { user, makeWorker } = setup(false)
  await user.click(screen.getByRole('radio', { name: 'TypeScript' }))
  expect(screen.getByRole('button', { name: 'Copy code' })).toBeVisible()
  expect(screen.queryByRole('radio', { name: 'Browser demo' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Remix this line' })).toBeNull()
  expect(screen.getByRole('blockquote')).toHaveTextContent(en.philosophy.quote)
  expect(makeWorker).not.toHaveBeenCalled()
})

test('runs an edited statement, reuses the model for the quote, and restores the original attribution', async () => {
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
  await user.click(screen.getByRole('button', { name: 'Remix this line' }))
  expect(worker.postMessage).toHaveBeenLastCalledWith({
    kind: 'remix',
    input: en.philosophy.quote,
    locale: 'en',
  })
  await emit({
    type: 'result',
    result: { kind: 'remix', value: 'Give your code room to play.' },
  })
  expect(screen.getByRole('blockquote')).toHaveTextContent(
    'Give your code room to play.'
  )
  expect(screen.queryByText(/The Vibe Crew/)).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Restore original' }))
  expect(screen.getByRole('blockquote')).toHaveTextContent(en.philosophy.quote)
  expect(screen.getByText(/The Vibe Crew/)).toBeVisible()
  expect(makeWorker).toHaveBeenCalledTimes(1)
})

test('a first remix discloses the download, supports stopping, and can retry after failure', async () => {
  const { user, worker, makeWorker, emit } = setup(true)
  await user.click(
    await screen.findByRole('button', { name: 'Remix this line' })
  )
  expect(screen.getByText(/900 MB/)).toBeVisible()
  expect(makeWorker).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Load model & remix' }))
  await user.click(screen.getByRole('button', { name: 'Stop' }))
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(screen.getByRole('blockquote')).toHaveTextContent(en.philosophy.quote)
  await user.click(screen.getByRole('button', { name: 'Load model & remix' }))
  await emit({ type: 'error', stage: 'load' })
  expect(screen.getByRole('alert')).toHaveTextContent(/connection/)
  expect(
    screen.getByRole('button', { name: 'Load model & remix' })
  ).toBeEnabled()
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
  })
  await emit({
    type: 'result',
    result: { kind: 'viberetry', attempts: 1, recovered: false },
  })
  expect(within(panel).getByText(/1 次/)).toBeVisible()
})
