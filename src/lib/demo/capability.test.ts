// @vitest-environment node
import { afterEach, expect, test, vi } from 'vitest'
import { prebuiltAppConfig } from '@mlc-ai/web-llm'
import { canRunLocalDemo } from './capability'
import { modelId } from './protocol'

const limits = {
  maxBufferSize: 268435456,
  maxStorageBufferBindingSize: 134217728,
  maxComputeWorkgroupStorageSize: 32768,
  maxStorageBuffersPerShaderStage: 10,
  maxComputeInvocationsPerWorkgroup: 256,
  maxComputeWorkgroupSizeX: 256,
}
const adapter = { features: new Set(['shader-f16']), limits }

/** Installs the browser interfaces that are absent in the server test environment. */
function stubBrowser({
  gpuAdapter = adapter,
  navigatorOverrides = {},
}: {
  gpuAdapter?: unknown
  navigatorOverrides?: Record<string, unknown>
} = {}) {
  const requestAdapter = vi.fn().mockResolvedValue(gpuAdapter)
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('Worker', vi.fn())
  vi.stubGlobal('caches', {
    has: vi.fn().mockResolvedValue(false),
    open: vi.fn(),
  })
  vi.stubGlobal('fetch', vi.fn())
  vi.stubGlobal('navigator', { gpu: { requestAdapter }, ...navigatorOverrides })
  return requestAdapter
}

afterEach(() => vi.unstubAllGlobals())

test('recognizes a capable GPU without allocating a device, starting a worker, or fetching assets', async () => {
  const requestDevice = vi.fn()
  const requestAdapter = stubBrowser({
    gpuAdapter: { ...adapter, requestDevice },
    navigatorOverrides: { deviceMemory: 8, hardwareConcurrency: 4 },
  })
  await expect(canRunLocalDemo()).resolves.toBe(true)
  expect(requestAdapter).toHaveBeenCalledWith({
    powerPreference: 'high-performance',
  })
  expect(requestDevice).not.toHaveBeenCalled()
  expect(Worker).not.toHaveBeenCalled()
  expect(caches.open).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
})

test('accepts capable devices whose browser omits CPU, RAM, storage, and adapter information', async () => {
  stubBrowser()
  await expect(canRunLocalDemo()).resolves.toBe(true)
})

test.each([
  ['window', undefined],
  ['isSecureContext', false],
  ['Worker', undefined],
  ['caches', undefined],
  ['caches', {}],
  ['WebAssembly', undefined],
] as const)('skips probing when %s is unavailable', async (key, value) => {
  const requestAdapter = stubBrowser()
  vi.stubGlobal(key, value)
  await expect(canRunLocalDemo()).resolves.toBe(false)
  expect(requestAdapter).not.toHaveBeenCalled()
})

test.each([{ deviceMemory: 4 }, { hardwareConcurrency: 2 }])(
  'skips probing on a constrained device reporting %o',
  async (navigatorOverrides) => {
    const requestAdapter = stubBrowser({ navigatorOverrides })
    await expect(canRunLocalDemo()).resolves.toBe(false)
    expect(requestAdapter).not.toHaveBeenCalled()
  }
)

test('rejects browsers with no WebGPU API or no available adapter', async () => {
  stubBrowser({ navigatorOverrides: { gpu: undefined } })
  await expect(canRunLocalDemo()).resolves.toBe(false)
  stubBrowser({ gpuAdapter: null })
  await expect(canRunLocalDemo()).resolves.toBe(false)
})

test('hides the controls when the browser denies access to an adapter', async () => {
  stubBrowser().mockRejectedValue(new Error('WebGPU access denied'))
  await expect(canRunLocalDemo()).resolves.toBe(false)
})

test('keeps the page static when Cache Storage exists but the browser denies access', async () => {
  stubBrowser()
  vi.mocked(caches.has).mockRejectedValue(
    new DOMException('Access denied', 'SecurityError')
  )
  await expect(canRunLocalDemo()).resolves.toBe(false)
  expect(caches.open).not.toHaveBeenCalled()
  expect(Worker).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
})

test.each([
  ['missing shader-f16', { features: new Set() }],
  ['a fallback adapter', { info: { isFallbackAdapter: true } }],
  ['a legacy fallback adapter', { isFallbackAdapter: true }],
  ['a software architecture', { info: { architecture: 'swiftshader' } }],
  ['a software renderer', { info: { description: 'llvmpipe (LLVM)' } }],
  ['unreported GPU limits', { limits: {} }],
] as const)('rejects %s', async (_reason, change) => {
  stubBrowser({ gpuAdapter: { ...adapter, ...change } })
  await expect(canRunLocalDemo()).resolves.toBe(false)
})

test.each([
  ['maxBufferSize', 268435452],
  ['maxStorageBufferBindingSize', 134217724],
  ['maxComputeWorkgroupStorageSize', 16384],
  ['maxStorageBuffersPerShaderStage', 8],
  ['maxComputeInvocationsPerWorkgroup', 128],
  ['maxComputeWorkgroupSizeX', 128],
] as const)('rejects an insufficient %s', async (limit, value) => {
  stubBrowser({
    gpuAdapter: { ...adapter, limits: { ...limits, [limit]: value } },
  })
  await expect(canRunLocalDemo()).resolves.toBe(false)
})

test.each([
  ['a nearly full origin', { quota: 2147483648, usage: 1073741825 }, false],
  ['one GiB free', { quota: 2147483648, usage: 1073741824 }, true],
  ['a missing quota', {}, true],
] as const)(
  'handles a storage estimate reporting %s',
  async (_case, estimate, expected) => {
    stubBrowser({
      navigatorOverrides: { storage: { estimate: async () => estimate } },
    })
    await expect(canRunLocalDemo()).resolves.toBe(expected)
  }
)

test('accepts an otherwise eligible browser that blocks storage estimates', async () => {
  const estimate = vi
    .fn()
    .mockRejectedValue(new Error('Storage estimate unavailable'))
  stubBrowser({ navigatorOverrides: { storage: { estimate } } })
  await expect(canRunLocalDemo()).resolves.toBe(true)
})

test.each(['none', 'shard', 'tokenizer', 'config', 'wasm'])(
  'can reuse the complete cached model on a nearly full device (missing: %s)',
  async (missing) => {
    stubBrowser({
      navigatorOverrides: {
        storage: {
          estimate: async () => ({
            quota: 1.5 * 1024 ** 3,
            usage: 880 * 1024 ** 2,
          }),
        },
      },
    })
    const base = `https://huggingface.co/mlc-ai/${modelId}/resolve/main/`
    const shards = ['first.bin', 'second.bin']
    const model = prebuiltAppConfig.model_list.find(
      (entry) => entry.model_id === modelId
    )!
    const files = [
      ...shards.slice(0, missing === 'shard' ? 1 : 2),
      ...(missing === 'tokenizer' ? [] : ['tokenizer.json']),
    ]
    const cache = {
      match: vi
        .fn()
        .mockResolvedValue(
          Response.json({ records: shards.map((dataPath) => ({ dataPath })) })
        ),
      keys: vi
        .fn()
        .mockResolvedValue(files.map((name) => new Request(base + name))),
    }
    vi.stubGlobal('caches', {
      has: vi.fn().mockResolvedValue(true),
      open: vi.fn().mockResolvedValue(cache),
      match: vi.fn(async (url, options) => {
        if (
          options.cacheName === 'webllm/config' &&
          url === base + 'mlc-chat-config.json' &&
          missing !== 'config'
        )
          return new Response('{}')
        if (
          options.cacheName === 'webllm/wasm' &&
          url === model.model_lib &&
          missing !== 'wasm'
        )
          return new Response()
      }),
    })
    await expect(canRunLocalDemo()).resolves.toBe(missing === 'none')
    expect(cache.match).toHaveBeenCalledWith(base + 'tensor-cache.json')
    expect(fetch).not.toHaveBeenCalled()
    expect(Worker).not.toHaveBeenCalled()
  }
)
