import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { modelId, type DemoRequest, type WorkerReply } from './protocol'

const { loadModel } = vi.hoisted(() => ({ loadModel: vi.fn() }))
vi.mock('@mlc-ai/web-llm', () => ({ CreateMLCEngine: loadModel }))

const request: DemoRequest = {
  kind: 'vibechecks',
  locale: 'en',
  input: 'Is water wet?',
}
let scope: EventTarget & { postMessage: (reply: WorkerReply) => void }
let replies: WorkerReply[]

beforeEach(async () => {
  vi.resetModules()
  loadModel.mockReset()
  replies = []
  scope = Object.assign(new EventTarget(), {
    postMessage: (reply: WorkerReply) => {
      replies.push(reply)
    },
  })
  vi.stubGlobal('self', scope)
  vi.stubGlobal('navigator', { gpu: {} })
  vi.stubGlobal('caches', { open: vi.fn() })
  await import('./model.worker')
})

afterEach(() => vi.unstubAllGlobals())

it.each(['gpu', 'cache'])(
  'rejects a worker missing %s before a model download',
  async (unavailable) => {
    if (unavailable === 'gpu') vi.stubGlobal('navigator', {})
    else vi.stubGlobal('caches', undefined)
    scope.dispatchEvent(new MessageEvent('message', { data: request }))
    await vi.waitFor(() =>
      expect(replies).toEqual([{ type: 'error', stage: 'load' }])
    )
    expect(loadModel).not.toHaveBeenCalled()
  }
)

it('loads on demand, reports progress and reuses the prepared engine for queued requests', async () => {
  const announcements = { postMessage: vi.fn(), close: vi.fn() }
  vi.stubGlobal('BroadcastChannel', function () {
    return announcements
  })
  const engine = {
    getGPUVendor: async () => 'test',
    chat: {
      completions: {
        create: async () => ({
          choices: [{ finish_reason: 'stop', message: { content: 'True' } }],
        }),
      },
    },
  }
  loadModel.mockImplementation(async (_id, config) => {
    config.initProgressCallback({
      progress: 0.36,
      text: 'Fetching param cache[4/11]',
    })
    config.initProgressCallback({
      progress: 1,
      text: 'Fetching param cache[11/11]',
    })
    config.initProgressCallback({
      progress: 0.13,
      text: 'Loading model from cache[1/11]',
    })
    return engine
  })
  expect(loadModel).not.toHaveBeenCalled()
  scope.dispatchEvent(new MessageEvent('message', { data: request }))
  scope.dispatchEvent(new MessageEvent('message', { data: request }))
  await vi.waitFor(() =>
    expect(replies).toEqual([
      { type: 'progress', progress: 0.36 },
      { type: 'progress', progress: 1 },
      { type: 'progress', progress: 0 },
      { type: 'ready' },
      { type: 'result', result: { kind: 'vibechecks', value: true } },
      { type: 'ready' },
      { type: 'result', result: { kind: 'vibechecks', value: true } },
    ])
  )
  expect(loadModel).toHaveBeenCalledTimes(1)
  expect(loadModel.mock.calls[0][0]).toBe(modelId)
  expect(announcements.postMessage).toHaveBeenCalledExactlyOnceWith(modelId)
  expect(announcements.close).toHaveBeenCalledOnce()
})

it('retries initialization after a load failure and distinguishes inference errors', async () => {
  vi.stubGlobal('BroadcastChannel', function () {
    throw new Error('Messaging blocked')
  })
  loadModel
    .mockRejectedValueOnce(new Error('download interrupted'))
    .mockResolvedValueOnce({
      getGPUVendor: async () => 'test',
      chat: {
        completions: {
          create: async () => {
            throw new Error('device lost')
          },
        },
      },
    })
  scope.dispatchEvent(new MessageEvent('message', { data: request }))
  scope.dispatchEvent(new MessageEvent('message', { data: request }))
  await vi.waitFor(() =>
    expect(replies).toEqual([
      { type: 'error', stage: 'load' },
      { type: 'ready' },
      { type: 'error', stage: 'run' },
    ])
  )
})

it('cannot fill an evicted model cache during passive startup, but manual loading can', async () => {
  const download = vi.fn(async () => {})
  const cachePrototype = { add: download }
  vi.stubGlobal('Cache', { prototype: cachePrototype })
  loadModel.mockImplementation(async () => {
    await cachePrototype.add()
    throw new Error('Simulated cache miss')
  })
  scope.dispatchEvent(
    new MessageEvent('message', {
      data: {
        kind: 'description',
        locale: 'en',
        input:
          'Let AI check conditions, fill in functions, and decide when to retry in Python or TypeScript.',
      },
    })
  )
  await vi.waitFor(() =>
    expect(replies).toContainEqual({ type: 'error', stage: 'load' })
  )
  expect(download).not.toHaveBeenCalled()
  const rewrite = { kind: 'description', locale: 'en', input: 'Rewrite this.' }
  scope.dispatchEvent(
    new MessageEvent('message', {
      data: { ...rewrite, modelAccess: 'cache-only' },
    })
  )
  await vi.waitFor(() => expect(replies).toHaveLength(2))
  expect(download).not.toHaveBeenCalled()
  scope.dispatchEvent(
    new MessageEvent('message', {
      data: { ...request, modelAccess: 'cache-only' },
    })
  )
  await vi.waitFor(() => expect(replies).toHaveLength(3))
  expect(download).not.toHaveBeenCalled()
  scope.dispatchEvent(
    new MessageEvent('message', {
      data: { ...rewrite, modelAccess: 'allow-download' },
    })
  )
  await vi.waitFor(() => expect(download).toHaveBeenCalledOnce())
})
