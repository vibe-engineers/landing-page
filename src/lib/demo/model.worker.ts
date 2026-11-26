import { CreateMLCEngine, type MLCEngine } from '@mlc-ai/web-llm'
import { runDemo } from './inference'
import {
  modelId,
  modelReadyChannel,
  usesCachedModelOnly,
  type DemoRequest,
  type WorkerReply,
} from './protocol'

let engine: MLCEngine | undefined
let pending = Promise.resolve()

/** Sends the same reply contract for initial and warm requests. */
function reply(message: WorkerReply) {
  self.postMessage(message)
}

/** All four uses share the same quantized model and GPU allocations. */
function loadModel() {
  return CreateMLCEngine(
    modelId,
    {
      // WebLLM restarts its counter when transferring cached weights to the GPU.
      // Only the file-fetch phase represents download progress.
      initProgressCallback: ({ progress, text }) =>
        reply({
          type: 'progress',
          progress:
            text.startsWith('Fetching param cache') && Number.isFinite(progress)
              ? Math.max(0, Math.min(1, progress))
              : 0,
        }),
    },
    { context_window_size: 1024, temperature: 0 }
  )
}

/** Background rewrites are read-only. An explicit run may fetch missing files. */
async function handleRequest(request: DemoRequest) {
  if (!engine) {
    try {
      if (!navigator.gpu || typeof globalThis.caches?.open !== 'function') {
        reply({ type: 'error', stage: 'load' })
        return
      }
      if (usesCachedModelOnly(request)) {
        // WebLLM 0.2.89 fills Cache Storage misses (including tokenizer and WASM)
        // with Cache.add. Enforce read-only loading here even if the cache was
        // evicted after the page's probe. This worker handles one request at a time.
        const add = Cache.prototype.add
        Cache.prototype.add = async () => {
          throw new Error('Model asset is not cached')
        }
        try {
          engine = await loadModel()
        } finally {
          Cache.prototype.add = add
        }
      } else {
        engine = await loadModel()
        // A visible homepage in another tab can now use the same cached files.
        try {
          const channel = new BroadcastChannel(modelReadyChannel)
          channel.postMessage(modelId)
          channel.close()
        } catch {
          // Restricted contexts can still discover the cache on tab focus.
        }
      }
    } catch {
      reply({ type: 'error', stage: 'load' })
      return
    }
  }
  reply({ type: 'ready' })
  try {
    reply({ type: 'result', result: await runDemo(engine, request) })
  } catch {
    reply({ type: 'error', stage: 'run' })
  }
}

self.addEventListener('message', ({ data }: MessageEvent<DemoRequest>) => {
  pending = pending.then(() => handleRequest(data))
})
