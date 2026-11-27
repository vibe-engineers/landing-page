import { afterEach, expect, test, vi } from 'vitest'
import { LocalDemoSession } from './session'
import type { DemoRequest, WorkerReply } from './protocol'

const check: DemoRequest = {
  kind: 'vibechecks',
  input: 'Snow is cold.',
  locale: 'en',
}
const reply: WorkerReply = {
  type: 'result',
  result: { kind: 'vibechecks', value: true },
}

/** A controllable worker lets tests exercise delayed callbacks even after cancellation. */
function setup() {
  const worker = {
    postMessage: vi.fn(),
    terminate: vi.fn(),
    onmessage: null as Worker['onmessage'],
    onerror: null as Worker['onerror'],
  }
  const create = vi.fn(() => worker as unknown as Worker)
  const change = vi.fn()
  const session = new LocalDemoSession(change, create)
  const emit = (data: WorkerReply) =>
    worker.onmessage?.call(
      worker as unknown as Worker,
      new MessageEvent('message', { data })
    )
  return { session, worker, create, change, emit }
}

afterEach(() => vi.useRealTimers())

test('loads only on request, shares one warm worker, and serializes actions', async () => {
  const { session, worker, create, change, emit } = setup()
  expect(create).not.toHaveBeenCalled()
  const first = session.run(check)
  expect(worker.postMessage).toHaveBeenCalledWith(check)
  emit({ type: 'progress', progress: 0.4 })
  expect(change).toHaveBeenLastCalledWith({
    phase: 'loading',
    kind: 'vibechecks',
    progress: 0.4,
  })
  await expect(session.run(check)).rejects.toMatchObject({ reason: 'busy' })
  emit({ type: 'ready' })
  emit(reply)
  await expect(first).resolves.toEqual(reply.result)
  expect(change).toHaveBeenLastCalledWith({ phase: 'ready' })
  const next = session.run(check)
  expect(change).toHaveBeenLastCalledWith({
    phase: 'running',
    kind: 'vibechecks',
  })
  emit(reply)
  await next
  expect(create).toHaveBeenCalledTimes(1)
  session.close()
})

test('stop rejects an outstanding load and late replies cannot complete its replacement', async () => {
  const { session, worker, create, emit } = setup()
  const pending = session.run(check)
  const stale = worker.onmessage
  session.close()
  await expect(pending).rejects.toMatchObject({ reason: 'cancelled' })
  const next = session.run(check)
  stale?.call(
    worker as unknown as Worker,
    new MessageEvent('message', { data: reply })
  )
  emit({ type: 'error', stage: 'load' })
  await expect(next).rejects.toMatchObject({ reason: 'load' })
  expect(create).toHaveBeenCalledTimes(2)
  expect(worker.terminate).toHaveBeenCalledTimes(2)
})

test('times out an unresponsive model and releases the GPU after five idle minutes', async () => {
  vi.useFakeTimers()
  const { session, emit, worker } = setup()
  const stuck = session.run(check)
  emit({ type: 'ready' })
  const rejected = expect(stuck).rejects.toMatchObject({ reason: 'timeout' })
  await vi.advanceTimersByTimeAsync(90_000)
  await rejected
  const next = session.run(check)
  emit({ type: 'ready' })
  emit(reply)
  await next
  await vi.advanceTimersByTimeAsync(300_000)
  expect(worker.terminate).toHaveBeenCalledTimes(2)
})

test('allows a slow download to finish while timing out a stalled transfer', async () => {
  vi.useFakeTimers()
  const { session, emit, worker } = setup()
  const result = session.run(check).catch((error: Error) => error)
  await vi.advanceTimersByTimeAsync(599_000)
  emit({ type: 'progress', progress: 0.92 })
  await vi.advanceTimersByTimeAsync(2_000)
  expect(worker.terminate).not.toHaveBeenCalled()
  emit({ type: 'progress', progress: 0.92 })
  await vi.advanceTimersByTimeAsync(598_000)
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(await result).toMatchObject({ reason: 'timeout' })
})

test('a stalled cache-only startup releases the worker without waiting for a download', async () => {
  vi.useFakeTimers()
  const { session, emit, worker } = setup()
  const request = session.run({
    kind: 'description',
    locale: 'en',
    input:
      'Let AI check conditions, fill in functions, and decide when to retry in Python or TypeScript.',
  })
  const rejected = expect(request).rejects.toMatchObject({ reason: 'timeout' })
  await vi.advanceTimersByTimeAsync(80_000)
  emit({ type: 'progress', progress: 0.3 })
  await vi.advanceTimersByTimeAsync(90_000)
  expect(worker.terminate).toHaveBeenCalledOnce()
  await rejected
})

test('only the logo receives the outcome of a background rewrite it takes over', async () => {
  vi.useFakeTimers()
  const { session, emit, worker } = setup()
  const request = {
    kind: 'description',
    locale: 'en',
    input: 'Intro.',
  } as const
  const background = session.run(request)
  const retired = expect(background).rejects.toMatchObject({
    reason: 'cancelled',
  })
  expect(session.claimDescription({ ...request, locale: 'zh' })).toBeUndefined()
  const manual = session.claimDescription(request)
  session.cancelDescription()
  emit({ type: 'result', result: { kind: 'description', value: null } })
  await expect(manual).resolves.toEqual({ kind: 'description', value: null })
  await retired
  expect(worker.postMessage).toHaveBeenCalledTimes(1)
})

test('a requested hero download gets the foreground timeout and survives background cancellation', async () => {
  vi.useFakeTimers()
  const { session, worker, change, emit } = setup()
  const request = session.run({
    kind: 'description',
    input: 'Intro.',
    locale: 'en',
    modelAccess: 'allow-download',
  })
  expect(change).toHaveBeenLastCalledWith({
    phase: 'loading',
    kind: 'hero',
    progress: 0,
  })
  session.cancelDescription()
  await vi.advanceTimersByTimeAsync(91_000)
  expect(worker.terminate).not.toHaveBeenCalled()
  emit({ type: 'ready' })
  emit({
    type: 'result',
    result: { kind: 'description', value: 'Generated intro.' },
  })
  await expect(request).resolves.toEqual({
    kind: 'description',
    value: 'Generated intro.',
  })
  session.close()
})
